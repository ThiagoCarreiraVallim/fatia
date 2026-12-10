'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, erroDoChat, textoDeErroDoChat, transcribeAudio } from '@fatia/api-client';
import {
  DICTATION_IDLE,
  DICTATION_TRANSCRIBE_FAILED,
  MicUnavailableError,
  createDictation,
  type DictationDeps,
  type DictationOutcome,
  type DictationSnapshot,
} from './dictation-machine';

export {
  DICTATION_EMPTY,
  DICTATION_MAX_MS,
  DICTATION_NO_MIC,
  DICTATION_START_FAILED,
  DICTATION_TRANSCRIBE_FAILED,
  formatElapsed,
  type DictationState,
} from './dictation-machine';

/**
 * O ditado do composer (#141): grava, transcreve e devolve o texto.
 *
 * O texto vai para o campo, e **não** é enviado: transcrição erra nome de alimento e número
 * ("duzentos" vira "dez"), e mandar sem a pessoa ler faria o erro virar registro. O áudio vive
 * na memória desta aba até a transcrição voltar (ADR 020). Os estados e as falhas ficam em
 * `dictation-machine.ts` (#544).
 */

/**
 * O primeiro formato que o navegador grava. O Safari não grava webm, e um Blob rotulado com o
 * tipo errado faz o servidor escolher o decodificador errado.
 */
const FORMATS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'] as const;

export function recordingFormat(
  supports: (type: string) => boolean = (type) => MediaRecorder.isTypeSupported(type),
): string | undefined {
  return FORMATS.find((type) => supports(type));
}

/** O `getUserMedia` e o `MediaRecorder` como `open`/`close` da máquina. */
function browserRecorder(): Pick<DictationDeps, 'open' | 'close'> {
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let type: string | undefined;

  const releaseMic = (s: MediaStream | null) => {
    for (const track of s?.getTracks() ?? []) track.stop();
  };
  const audio = (mimeType: string | undefined) =>
    chunks.length ? new Blob(chunks, { type: mimeType || type || 'audio/webm' }) : null;

  return {
    open: async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        throw new MicUnavailableError();
      }
      type = recordingFormat();
      chunks = [];
      recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.start();
    },
    close: () =>
      new Promise<Blob | null>((resolve) => {
        const r = recorder;
        const s = stream;
        recorder = null;
        stream = null;
        if (!r || r.state === 'inactive') {
          releaseMic(s);
          resolve(audio(r?.mimeType));
          return;
        }
        // O último pedaço chega no `dataavailable` logo antes do `stop`.
        r.onstop = () => {
          releaseMic(s);
          resolve(audio(r.mimeType));
        };
        try {
          r.stop();
        } catch {
          releaseMic(s);
          resolve(null);
        }
      }),
  };
}

/** A resposta do `/chat/transcribe` lida como o app lê (`readDictationResponse`). */
async function transcribe(audio: Blob): Promise<DictationOutcome> {
  try {
    const { text } = await transcribeAudio(audio);
    return { text: text.trim() || null, error: null };
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    const error = erroDoChat(err.body);
    if (err.isAiConsentRequired) {
      return { text: null, error: textoDeErroDoChat(error), consentRequired: true };
    }
    if (error.code !== 'AI_UNKNOWN_ERROR') return { text: null, error: textoDeErroDoChat(error) };
    if (err.status === 402) {
      return { text: null, error: textoDeErroDoChat({ code: 'AI_PLAN_REQUIRED' }) };
    }
    if (err.status === 429) {
      return { text: null, error: textoDeErroDoChat({ code: 'AI_QUOTA_EXCEEDED' }) };
    }
    return { text: null, error: DICTATION_TRANSCRIBE_FAILED };
  }
}

type Dictation = ReturnType<typeof createDictation>;

/**
 * `onConsentRequired`: o servidor recusou com 403 `AI_CONSENT_REQUIRED` (o aceite caiu); quem
 * chama traz o aceite de volta em vez de mostrar erro.
 */
export function useDictation(onText: (text: string) => void, onConsentRequired?: () => void) {
  const [snapshot, setSnapshot] = useState<DictationSnapshot>(DICTATION_IDLE);
  // Os callbacks mudam a cada render; a máquina os lê daqui na hora de usar.
  const latest = useRef({ onText, onConsentRequired });
  useEffect(() => {
    latest.current = { onText, onConsentRequired };
  });

  // A máquina nasce no primeiro toque (fora do render) e morre com a tela.
  const machineRef = useRef<Dictation | null>(null);
  useEffect(
    () => () => {
      machineRef.current?.dispose();
      machineRef.current = null;
    },
    [],
  );
  const machine = useCallback((): Dictation => {
    machineRef.current ??= createDictation(
      { ...browserRecorder(), transcribe, now: Date.now },
      {
        onText: (text) => latest.current.onText(text),
        // Sem quem traga o aceite de volta, o 403 aparece como erro.
        onConsentRequired: latest.current.onConsentRequired
          ? () => latest.current.onConsentRequired?.()
          : undefined,
        onChange: setSnapshot,
      },
    );
    return machineRef.current;
  }, []);

  const start = useCallback(() => machine().start(), [machine]);
  const stop = useCallback(() => machine().stop(), [machine]);
  const cancel = useCallback(() => machine().cancel(), [machine]);
  const dismissError = useCallback(() => machine().dismissError(), [machine]);

  return { ...snapshot, start, stop, cancel, dismissError };
}
