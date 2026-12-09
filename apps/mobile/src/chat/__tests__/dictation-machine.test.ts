import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDictation,
  DICTATION_EMPTY,
  DICTATION_MAX_MS,
  DICTATION_START_FAILED,
  DICTATION_TRANSCRIBE_FAILED,
  formatElapsed,
  type DictationDeps,
  type DictationSnapshot,
} from '../dictation-machine';

/** Um gravador de mentira: cada passo resolve, e o teste troca o que precisar falhar. */
function setup(over: Partial<DictationDeps> = {}) {
  const deps: DictationDeps = {
    requestPermission: vi.fn(async () => ({ granted: true })),
    setRecordingMode: vi.fn(async () => undefined),
    prepare: vi.fn(async () => undefined),
    record: vi.fn(),
    stopRecorder: vi.fn(async () => undefined),
    uri: vi.fn(() => 'file:///ditado.m4a'),
    transcribe: vi.fn(async () => ({ text: 'Almocei arroz e feijão', error: null })),
    discard: vi.fn(async () => undefined),
    now: vi.fn(() => 1_000),
    ...over,
  };
  const onText = vi.fn();
  const onConsentRequired = vi.fn();
  const states: DictationSnapshot[] = [];
  const dictation = createDictation(deps, {
    onText,
    onConsentRequired,
    onChange: (s) => states.push(s),
  });
  return { deps, onText, onConsentRequired, states, dictation };
}

describe('formatElapsed', () => {
  it('m:ss, como na barra da prancha', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(5_400)).toBe('0:05');
    expect(formatElapsed(65_000)).toBe('1:05');
    expect(formatElapsed(-10)).toBe('0:00');
  });
});

describe('createDictation (#519)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('gravando → transcrevendo → texto no campo, sem enviar, e o áudio apagado', async () => {
    const { deps, onText, states, dictation } = setup();
    await dictation.start();
    expect(dictation.snapshot()).toEqual({ state: 'recording', error: null, startedAt: 1_000 });
    expect(deps.record).toHaveBeenCalledOnce();

    await dictation.stop();
    expect(states.map((s) => s.state)).toEqual(['starting', 'recording', 'transcribing', 'idle']);
    expect(onText).toHaveBeenCalledWith('Almocei arroz e feijão');
    expect(deps.discard).toHaveBeenCalledWith('file:///ditado.m4a');
    expect(dictation.snapshot()).toEqual({ state: 'idle', error: null, startedAt: null });
  });

  it('o segundo toque durante o início não prepara o gravador de novo', async () => {
    const { deps, dictation } = setup();
    const primeiro = dictation.start();
    const segundo = dictation.start();
    await Promise.all([primeiro, segundo]);
    expect(deps.prepare).toHaveBeenCalledOnce();
    expect(dictation.snapshot().state).toBe('recording');
  });

  it('cancelar descarta o áudio sem transcrever', async () => {
    const { deps, onText, dictation } = setup();
    await dictation.start();
    await dictation.cancel();
    expect(deps.stopRecorder).toHaveBeenCalledOnce();
    expect(deps.transcribe).not.toHaveBeenCalled();
    expect(deps.discard).toHaveBeenCalledWith('file:///ditado.m4a');
    expect(onText).not.toHaveBeenCalled();
    expect(dictation.snapshot()).toEqual({ state: 'idle', error: null, startedAt: null });
  });

  it('erro ao começar a gravar vira mensagem visível e volta a idle', async () => {
    const { deps, dictation } = setup({
      prepare: vi.fn(async () => {
        throw new Error('AudioRecorder has already been prepared');
      }),
    });
    await expect(dictation.start()).resolves.toBeUndefined();
    expect(dictation.snapshot()).toEqual({
      state: 'idle',
      error: DICTATION_START_FAILED,
      startedAt: null,
    });
    // O modo de gravação não fica ligado depois da falha.
    expect(deps.setRecordingMode).toHaveBeenLastCalledWith(false);
  });

  it('sem permissão do microfone: avisa e não grava', async () => {
    const { deps, dictation } = setup({
      requestPermission: vi.fn(async () => ({ granted: false })),
    });
    await dictation.start();
    expect(deps.prepare).not.toHaveBeenCalled();
    expect(dictation.snapshot().state).toBe('idle');
    expect(dictation.snapshot().error).toMatch(/microfone/);
  });

  it('erro ao transcrever vira mensagem visível, volta a idle e apaga o áudio', async () => {
    const { deps, onText, dictation } = setup({
      transcribe: vi.fn(async () => {
        throw new Error('rede');
      }),
    });
    await dictation.start();
    await dictation.stop();
    expect(onText).not.toHaveBeenCalled();
    expect(deps.discard).toHaveBeenCalledOnce();
    expect(dictation.snapshot()).toEqual({
      state: 'idle',
      error: DICTATION_TRANSCRIBE_FAILED,
      startedAt: null,
    });
  });

  it('o erro nomeado do servidor chega como veio', async () => {
    const { dictation } = setup({
      transcribe: vi.fn(async () => ({ text: null, error: 'Sua cota de IA acabou.' })),
    });
    await dictation.start();
    await dictation.stop();
    expect(dictation.snapshot().error).toBe('Sua cota de IA acabou.');
  });

  it('o aceite caiu: chama quem traz o aceite de volta, sem erro', async () => {
    const { onConsentRequired, dictation } = setup({
      transcribe: vi.fn(async () => ({ text: null, error: 'x', consentRequired: true as const })),
    });
    await dictation.start();
    await dictation.stop();
    expect(onConsentRequired).toHaveBeenCalledOnce();
    expect(dictation.snapshot().error).toBeNull();
  });

  it('transcrição vazia (silêncio) avisa em vez de não fazer nada', async () => {
    const { onText, dictation } = setup({
      transcribe: vi.fn(async () => ({ text: null, error: null })),
    });
    await dictation.start();
    await dictation.stop();
    expect(onText).not.toHaveBeenCalled();
    expect(dictation.snapshot().error).toBe(DICTATION_EMPTY);
  });

  it('falha ao parar o gravador não deixa o campo travado em "gravando"', async () => {
    const { deps, dictation } = setup({
      stopRecorder: vi.fn(async () => {
        throw new Error('stop failed');
      }),
    });
    await dictation.start();
    await dictation.stop();
    expect(deps.transcribe).not.toHaveBeenCalled();
    expect(dictation.snapshot()).toEqual({
      state: 'idle',
      error: DICTATION_TRANSCRIBE_FAILED,
      startedAt: null,
    });
  });

  it('para sozinho no teto de duração e transcreve', async () => {
    const { deps, dictation } = setup();
    await dictation.start();
    await vi.advanceTimersByTimeAsync(DICTATION_MAX_MS);
    expect(deps.stopRecorder).toHaveBeenCalledOnce();
    expect(deps.transcribe).toHaveBeenCalledOnce();
  });

  it('começar de novo limpa o erro anterior', async () => {
    const { dictation } = setup({
      transcribe: vi.fn(async () => ({ text: null, error: null })),
    });
    await dictation.start();
    await dictation.stop();
    expect(dictation.snapshot().error).not.toBeNull();
    await dictation.start();
    expect(dictation.snapshot().error).toBeNull();
    dictation.dispose();
  });
});
