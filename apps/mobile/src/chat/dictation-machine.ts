import type { DictationOutcome } from './dictation-response';

/**
 * Os estados do ditado (#519, prancha Al-M17), fora do React para dar teste: o `useDictation`
 * só entrega o gravador do `expo-audio` e o upload como `deps`.
 *
 * - `starting`: pedindo permissão e preparando o gravador. É assíncrono, e um segundo toque
 *   nesse meio-tempo preparava o gravador de novo, que rejeita ("already been prepared"); a
 *   falha sumia calada. Agora só o `idle` começa.
 * - Toda falha (começar, parar, transcrever, silêncio) vira `error` visível e volta a `idle`:
 *   o campo nunca fica travado.
 * - Cancelar para o gravador e apaga o arquivo sem transcrever. Em qualquer saída o áudio é
 *   apagado do aparelho (ADR 020).
 */

export type DictationState = 'idle' | 'starting' | 'recording' | 'transcribing';

export type DictationSnapshot = {
  state: DictationState;
  error: string | null;
  /** Quando a gravação começou (`deps.now()`), para o tempo correndo na barra. */
  startedAt: number | null;
};

export type DictationDeps = {
  requestPermission: () => Promise<{ granted: boolean }>;
  setRecordingMode: (on: boolean) => Promise<void>;
  prepare: () => Promise<void>;
  record: () => void;
  stopRecorder: () => Promise<void>;
  uri: () => string | null;
  transcribe: (uri: string) => Promise<DictationOutcome>;
  discard: (uri: string) => Promise<void>;
  now: () => number;
};

export type DictationCallbacks = {
  /** O texto vai para o campo; quem decide mandar é a pessoa (#141). */
  onText: (text: string) => void;
  /** 403 `AI_CONSENT_REQUIRED`: quem chama traz o aceite de volta em vez de mostrar erro. */
  onConsentRequired?: () => void;
  onChange: (snapshot: DictationSnapshot) => void;
};

/** Ditado é curto; dois minutos já passam do que se fala para um campo de mensagem. */
export const DICTATION_MAX_MS = 120_000;
export const DICTATION_NO_MIC =
  'O Fatia precisa do microfone para o ditado. Libere nas configurações do sistema.';
export const DICTATION_START_FAILED =
  'Não deu para começar a gravar. Confira o microfone e tente de novo, ou digite.';
export const DICTATION_TRANSCRIBE_FAILED =
  'Não deu para transcrever agora. Tente de novo ou digite.';
export const DICTATION_EMPTY = 'Não ouvi nada. Fale mais perto do microfone, ou digite.';

const IDLE: DictationSnapshot = { state: 'idle', error: null, startedAt: null };

/** O tempo da barra de gravação, `m:ss` (prancha Al-M17: "0:05"). */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createDictation(deps: DictationDeps, cb: DictationCallbacks) {
  let snap: DictationSnapshot = IDLE;
  let limit: ReturnType<typeof setTimeout> | null = null;
  // Cancelar espera o gravador parar; enquanto isso o Parar, ao lado, segue habilitado.
  // A trava impede que os dois corram juntos (o Parar transcreveria o áudio cancelado).
  let closing = false;
  // A tela saiu: nada mais chega a ela, e o que estiver aberto é encerrado.
  let disposed = false;

  const set = (next: Partial<DictationSnapshot>) => {
    snap = { ...snap, ...next };
    if (!disposed) cb.onChange(snap);
  };
  const clearLimit = () => {
    if (limit) clearTimeout(limit);
    limit = null;
  };
  const quiet = (p: Promise<unknown>) => p.catch(() => undefined);
  const currentUri = () => {
    try {
      return deps.uri();
    } catch {
      return null;
    }
  };

  /**
   * Para o gravador e devolve o arquivo. Mesmo se o `stop` falhar, o arquivo é lido para ser
   * apagado (ADR 020); `failed` diz que ele não serve para transcrever.
   */
  const release = async (): Promise<{ uri: string | null; failed: boolean }> => {
    clearLimit();
    let failed = false;
    try {
      await deps.stopRecorder();
    } catch {
      failed = true;
    } finally {
      await quiet(deps.setRecordingMode(false));
    }
    return { uri: currentUri(), failed };
  };

  /** Desfaz um começo que não vai virar gravação (falha, ou a tela saiu no meio). */
  const abortStart = async () => {
    await quiet(deps.stopRecorder());
    await quiet(deps.setRecordingMode(false));
    const uri = currentUri();
    if (uri) await quiet(deps.discard(uri));
  };

  const start = async () => {
    if (snap.state !== 'idle' || closing || disposed) return;
    set({ state: 'starting', error: null, startedAt: null });
    try {
      const permission = await deps.requestPermission();
      if (!permission.granted) {
        set({ ...IDLE, error: DICTATION_NO_MIC });
        return;
      }
      if (disposed) {
        set(IDLE);
        return;
      }
      await deps.setRecordingMode(true);
      await deps.prepare();
      if (disposed) {
        await abortStart();
        set(IDLE);
        return;
      }
      deps.record();
    } catch {
      // O gravador pode ter ficado preparado: solta, para o próximo toque começar do zero.
      await abortStart();
      set({ ...IDLE, error: DICTATION_START_FAILED });
      return;
    }
    set({ state: 'recording', startedAt: deps.now() });
    limit = setTimeout(() => void stop(), DICTATION_MAX_MS);
  };

  const stop = async () => {
    if (snap.state !== 'recording' || closing) return;
    set({ state: 'transcribing', startedAt: null });
    let uri: string | null = null;
    let error: string | null = null;
    try {
      const released = await release();
      uri = released.uri;
      if (released.failed) {
        error = DICTATION_TRANSCRIBE_FAILED;
      } else if (uri) {
        const outcome = await deps.transcribe(uri);
        if (disposed) {
          // A tela saiu durante o envio: o texto não tem mais campo para onde ir.
        } else if (outcome.consentRequired && cb.onConsentRequired) cb.onConsentRequired();
        else if (outcome.error) error = outcome.error;
        else if (outcome.text) cb.onText(outcome.text);
        else error = DICTATION_EMPTY;
      } else {
        error = DICTATION_EMPTY;
      }
    } catch {
      error = DICTATION_TRANSCRIBE_FAILED;
    } finally {
      if (uri) await quiet(deps.discard(uri));
      set({ ...IDLE, error });
    }
  };

  const cancel = async () => {
    if (snap.state !== 'recording' || closing) return;
    closing = true;
    try {
      // Cancelar não tem o que avisar: o áudio não ia ser usado mesmo. Só é apagado.
      const { uri } = await release();
      if (uri) await quiet(deps.discard(uri));
    } finally {
      closing = false;
      set(IDLE);
    }
  };

  return {
    start,
    stop,
    cancel,
    dismissError: () => set({ error: null }),
    snapshot: () => snap,
    /**
     * A tela saiu. Para o teto e encerra a gravação aberta como um Cancelar: o `expo-audio`
     * solta o gravador, mas não apaga o arquivo nem desliga o modo de gravação. Um começo em
     * andamento se desfaz sozinho (`start` confere `disposed`), e uma transcrição em andamento
     * termina sem entregar o texto.
     */
    dispose: () => {
      disposed = true;
      clearLimit();
      if (snap.state === 'recording') void cancel();
    },
  };
}
