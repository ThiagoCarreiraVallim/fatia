import type { DictationOutcome } from './dictation-response';

// PASSO VERMELHO (#519): a lógica do `useDictation` da main copiada como está, sem guarda nem
// try, para os testes falharem pelo comportamento e não pela falta do módulo.

export type DictationState = 'idle' | 'starting' | 'recording' | 'transcribing';
export type DictationSnapshot = {
  state: DictationState;
  error: string | null;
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

export const DICTATION_MAX_MS = 120_000;
export const DICTATION_START_FAILED = 'x';
export const DICTATION_TRANSCRIBE_FAILED =
  'Não deu para transcrever agora. Tente de novo ou digite.';
export const DICTATION_EMPTY = 'y';

export function createDictation(
  deps: DictationDeps,
  cb: {
    onText: (text: string) => void;
    onConsentRequired?: () => void;
    onChange: (s: DictationSnapshot) => void;
  },
) {
  let snap: DictationSnapshot = { state: 'idle', error: null, startedAt: null };
  const set = (p: Partial<DictationSnapshot>) => {
    snap = { ...snap, ...p };
    cb.onChange(snap);
  };
  let limite: ReturnType<typeof setTimeout> | null = null;

  const stop = async () => {
    if (limite) clearTimeout(limite);
    await deps.stopRecorder();
    await deps.setRecordingMode(false);
    const uri = deps.uri();
    if (!uri) {
      set({ state: 'idle' });
      return;
    }
    set({ state: 'transcribing' });
    try {
      const { text, error, consentRequired } = await deps.transcribe(uri);
      if (consentRequired && cb.onConsentRequired) cb.onConsentRequired();
      else if (error) set({ error });
      else if (text) cb.onText(text);
    } catch {
      set({ error: DICTATION_TRANSCRIBE_FAILED });
    } finally {
      await deps.discard(uri).catch(() => undefined);
      set({ state: 'idle' });
    }
  };

  const start = async () => {
    set({ error: null });
    const p = await deps.requestPermission();
    if (!p.granted) {
      set({ error: 'O Fatia precisa do microfone para o ditado.' });
      return;
    }
    await deps.setRecordingMode(true);
    await deps.prepare();
    deps.record();
    set({ state: 'recording', startedAt: deps.now() });
    limite = setTimeout(() => void stop(), DICTATION_MAX_MS);
  };

  return {
    start,
    stop,
    cancel: async () => undefined,
    dismissError: () => set({ error: null }),
    snapshot: () => snap,
    dispose: () => undefined,
  };
}
