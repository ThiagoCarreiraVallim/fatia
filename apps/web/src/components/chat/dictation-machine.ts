/**
 * Os estados do ditado na web (#544, espelho de `apps/mobile/src/chat/dictation-machine.ts` da
 * #519, prancha Al-M17), fora do React para dar teste: o `useDictation` só entrega o gravador do
 * navegador e o upload como `deps`.
 *
 * - `starting`: o navegador pede o microfone. É assíncrono, e um segundo toque nesse meio-tempo
 *   abria outro `getUserMedia` e outro gravador; o primeiro ficava com o microfone aceso. Agora
 *   só o `idle` começa.
 * - Toda falha (microfone, gravador, transcrição, silêncio) vira `error` visível e volta a
 *   `idle`: o campo nunca fica travado.
 * - Cancelar solta o microfone sem transcrever. O áudio vive só na memória da aba até a
 *   transcrição voltar (ADR 020).
 */

export type DictationState = 'idle' | 'starting' | 'recording' | 'transcribing';

export type DictationSnapshot = {
  state: DictationState;
  error: string | null;
  /** Quando a gravação começou (`deps.now()`), para o tempo correndo na barra. */
  startedAt: number | null;
};

export type DictationOutcome = {
  text: string | null;
  error: string | null;
  /** 403 `AI_CONSENT_REQUIRED`: o aceite da IA caiu; quem chama traz o aceite. */
  consentRequired?: true;
};

/** O navegador recusou o microfone (a pessoa negou, ou não há microfone). */
export class MicUnavailableError extends Error {}

export type DictationDeps = {
  /** Pede o microfone e começa a gravar. `MicUnavailableError` se o navegador recusar. */
  open: () => Promise<void>;
  /** Para o gravador e solta o microfone, sempre. Devolve o áudio, ou `null` sem áudio. */
  close: () => Promise<Blob | null>;
  transcribe: (audio: Blob) => Promise<DictationOutcome>;
  now: () => number;
};

export type DictationCallbacks = {
  /** O texto vai para o campo; quem decide mandar é a pessoa (#141). */
  onText: (text: string) => void;
  onConsentRequired?: () => void;
  onChange: (snapshot: DictationSnapshot) => void;
};

/**
 * Ditado é curto; dois minutos já passam do que se fala para um campo de mensagem. O agente
 * recusa áudio acima de 150 s antes de transcrever (o preço é por duração, #488).
 */
export const DICTATION_MAX_MS = 120_000;
export const DICTATION_NO_MIC =
  'O Fatia precisa do microfone para o ditado. Libere nas permissões do navegador.';
export const DICTATION_START_FAILED =
  'Não deu para começar a gravar. Confira o microfone e tente de novo, ou digite.';
export const DICTATION_TRANSCRIBE_FAILED =
  'Não deu para transcrever agora. Tente de novo ou digite.';
export const DICTATION_EMPTY = 'Não ouvi nada. Fale mais perto do microfone, ou digite.';

export const DICTATION_IDLE: DictationSnapshot = { state: 'idle', error: null, startedAt: null };

/** O tempo da barra de gravação, `m:ss` (prancha Al-M17: "0:05"). */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createDictation(deps: DictationDeps, cb: DictationCallbacks) {
  let snap: DictationSnapshot = DICTATION_IDLE;
  let limit: ReturnType<typeof setTimeout> | null = null;
  // Cancelar espera o gravador parar; enquanto isso o Parar, ao lado, segue na tela. A trava
  // impede que os dois corram juntos (o Parar transcreveria o áudio cancelado).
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
  const release = () => deps.close().catch(() => null);

  const start = async () => {
    if (snap.state !== 'idle' || closing || disposed) return;
    set({ state: 'starting', error: null, startedAt: null });
    try {
      await deps.open();
    } catch (err) {
      // O microfone pode ter sido aberto antes de o gravador falhar: solta.
      await release();
      set({
        ...DICTATION_IDLE,
        error: err instanceof MicUnavailableError ? DICTATION_NO_MIC : DICTATION_START_FAILED,
      });
      return;
    }
    if (disposed) {
      await release();
      set(DICTATION_IDLE);
      return;
    }
    set({ state: 'recording', startedAt: deps.now() });
    limit = setTimeout(() => void stop(), DICTATION_MAX_MS);
  };

  const stop = async () => {
    if (snap.state !== 'recording' || closing) return;
    clearLimit();
    set({ state: 'transcribing', startedAt: null });
    let error: string | null = null;
    try {
      const audio = await deps.close();
      if (!audio) {
        error = DICTATION_EMPTY;
      } else {
        const outcome = await deps.transcribe(audio);
        if (disposed) {
          // A tela saiu durante o envio: o texto não tem mais campo para onde ir.
        } else if (outcome.consentRequired && cb.onConsentRequired) cb.onConsentRequired();
        else if (outcome.error) error = outcome.error;
        else if (outcome.text) cb.onText(outcome.text);
        else error = DICTATION_EMPTY;
      }
    } catch {
      error = DICTATION_TRANSCRIBE_FAILED;
    } finally {
      set({ ...DICTATION_IDLE, error });
    }
  };

  const cancel = async () => {
    if (snap.state !== 'recording' || closing) return;
    closing = true;
    clearLimit();
    try {
      // Cancelar não tem o que avisar: o áudio não ia ser usado mesmo.
      await release();
    } finally {
      closing = false;
      set(DICTATION_IDLE);
    }
  };

  return {
    start,
    stop,
    cancel,
    dismissError: () => set({ error: null }),
    snapshot: () => snap,
    /**
     * A tela saiu. Para o teto e encerra a gravação aberta como um Cancelar. Um começo em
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
