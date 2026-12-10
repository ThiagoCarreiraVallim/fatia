'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, transcribeAudio } from '@fatia/api-client';

/**
 * O ditado do composer (#141): grava, transcreve e devolve o texto.
 *
 * O texto vai para o campo, e **não** é enviado: transcrição erra nome de
 * alimento e número ("duzentos" vira "dez"), e mandar sem a pessoa ler faria o
 * erro virar registro. O áudio vive na memória desta aba até a transcrição
 * voltar (ADR 020).
 */

export type DictationState = 'idle' | 'starting' | 'recording' | 'transcribing';
export const DICTATION_NO_MIC =
  'O Fatia precisa do microfone para o ditado. Libere nas permissões do navegador.';
export const DICTATION_START_FAILED =
  'Não deu para começar a gravar. Confira o microfone e tente de novo, ou digite.';
export const DICTATION_TRANSCRIBE_FAILED =
  'Não deu para transcrever agora. Tente de novo ou digite.';
export const DICTATION_EMPTY = 'Não ouvi nada. Fale mais perto do microfone, ou digite.';
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * O primeiro formato que o navegador grava. O Safari não grava webm, e um Blob
 * rotulado com o tipo errado faz o servidor escolher o decodificador errado.
 */
const FORMATOS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'] as const;

/**
 * O ditado para sozinho aqui, como no app. O agente recusa áudio acima de 150 s antes de
 * transcrever, porque o preço é por duração (#488): sem o corte, quem fala três minutos perde tudo.
 */
export const DICTATION_MAX_MS = 120_000;

export function recordingFormat(
  suporta: (tipo: string) => boolean = (tipo) => MediaRecorder.isTypeSupported(tipo),
): string | undefined {
  return FORMATOS.find((tipo) => suporta(tipo));
}

export function useDictation(onTexto: (texto: string) => void, onSemAceite?: () => void) {
  const [estado, setEstado] = useState<DictationState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const onErro = setError;
  const gravador = useRef<MediaRecorder | null>(null);
  const limite = useRef<ReturnType<typeof setTimeout> | null>(null);
  const descartar = useRef(false);
  const callbacks = useRef({ onTexto, onErro, onSemAceite });
  useEffect(() => {
    callbacks.current = { onTexto, onErro, onSemAceite };
  }, [onTexto, onErro, onSemAceite]);

  useEffect(
    () => () => {
      descartar.current = true;
      gravador.current?.stop();
    },
    [],
  );

  const comecar = useCallback(async () => {
    if (gravador.current) return;
    let fluxo: MediaStream;
    try {
      fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      callbacks.current.onErro(DICTATION_NO_MIC);
      return;
    }
    const tipo = recordingFormat();
    const recorder = new MediaRecorder(fluxo, tipo ? { mimeType: tipo } : undefined);
    const pedacos: Blob[] = [];
    recorder.ondataavailable = (evento) => {
      if (evento.data.size > 0) pedacos.push(evento.data);
    };
    recorder.onstop = async () => {
      if (limite.current) clearTimeout(limite.current);
      limite.current = null;
      for (const trilha of fluxo.getTracks()) trilha.stop();
      gravador.current = null;
      if (descartar.current || pedacos.length === 0) {
        descartar.current = false;
        setEstado('idle');
        return;
      }
      setEstado('transcribing');
      try {
        const audio = new Blob(pedacos, { type: recorder.mimeType || tipo || 'audio/webm' });
        const { text } = await transcribeAudio(audio);
        if (text.trim()) callbacks.current.onTexto(text.trim());
        else callbacks.current.onErro(DICTATION_EMPTY);
      } catch (erro) {
        // O áudio não saiu: falta o aceite da IA (#384). Quem chama mostra o aceite.
        if (erro instanceof ApiError && erro.isAiConsentRequired && callbacks.current.onSemAceite) {
          callbacks.current.onSemAceite();
          return;
        }
        callbacks.current.onErro(DICTATION_TRANSCRIBE_FAILED);
      } finally {
        setEstado('idle');
      }
    };
    gravador.current = recorder;
    recorder.start();
    setEstado('recording');
    setStartedAt(Date.now());
    limite.current = setTimeout(() => {
      limite.current = null;
      if (recorder.state !== 'inactive') recorder.stop();
    }, DICTATION_MAX_MS);
  }, []);

  const parar = useCallback(() => {
    if (limite.current) clearTimeout(limite.current);
    limite.current = null;
    gravador.current?.stop();
  }, []);

  const cancelar = useCallback(() => {
    if (limite.current) clearTimeout(limite.current);
    limite.current = null;
    descartar.current = true;
    gravador.current?.stop();
  }, []);

  return {
    state: estado,
    error,
    startedAt,
    start: comecar,
    stop: async () => parar(),
    cancel: async () => cancelar(),
    dismissError: () => setError(null),
  };
}
