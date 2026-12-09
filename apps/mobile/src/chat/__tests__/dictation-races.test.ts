/**
 * Corridas e saídas do ditado (#519), da revisão adversarial do PR #521: Cancelar e Parar juntos,
 * o gravador que falha ao parar (o áudio ainda é apagado, ADR 020) e a tela que sai no meio da
 * gravação ou do começo. Cada caso falhava na primeira versão da máquina.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDictation, DICTATION_MAX_MS, type DictationDeps } from '../dictation-machine';

const URI = 'file:///ditado.m4a';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function setup(over: Partial<DictationDeps> = {}) {
  const deps: DictationDeps = {
    requestPermission: vi.fn(async () => ({ granted: true })),
    setRecordingMode: vi.fn(async () => undefined),
    prepare: vi.fn(async () => undefined),
    record: vi.fn(),
    stopRecorder: vi.fn(async () => undefined),
    uri: vi.fn(() => URI),
    transcribe: vi.fn(async () => ({ text: 'Almocei arroz e feijão', error: null })),
    discard: vi.fn(async () => undefined),
    now: vi.fn(() => 1_000),
    ...over,
  };
  const onText = vi.fn();
  const dictation = createDictation(deps, {
    onText,
    onConsentRequired: vi.fn(),
    onChange: () => {},
  });
  return { deps, onText, dictation };
}

describe('corridas entre Cancelar e Parar', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('D1a: Cancelar e logo Parar (o gravador ainda parando): nada é transcrito', async () => {
    const stops: Array<ReturnType<typeof deferred<void>>> = [];
    const { deps, onText, dictation } = setup({
      stopRecorder: vi.fn(() => {
        const d = deferred();
        stops.push(d);
        return d.promise;
      }),
    });
    await dictation.start();

    const cancel = dictation.cancel(); // fica esperando o gravador parar...
    const stop = dictation.stop(); // ...e o Parar, ao lado, ainda está habilitado
    stops.forEach((d) => d.resolve());
    await Promise.all([cancel, stop]);

    expect(deps.stopRecorder).toHaveBeenCalledOnce();
    expect(deps.transcribe).not.toHaveBeenCalled();
    expect(onText).not.toHaveBeenCalled();
    expect(dictation.snapshot()).toEqual({ state: 'idle', error: null, startedAt: null });
  });

  it('D1b: o Parar que sobrou do Cancelar derruba a gravação nova para "idle"', async () => {
    const stops: Array<ReturnType<typeof deferred<void>>> = [];
    const upload = deferred<{ text: string | null; error: string | null }>();
    const { dictation } = setup({
      stopRecorder: vi.fn(() => {
        const d = deferred();
        stops.push(d);
        return d.promise;
      }),
      transcribe: vi.fn(() => upload.promise),
    });
    await dictation.start();
    const cancel = dictation.cancel();
    const stop = dictation.stop();
    stops.forEach((d) => d.resolve());
    await cancel; // a barra some: o compositor volta a "idle" e o microfone aparece

    await dictation.start(); // a pessoa toca no microfone de novo
    expect(dictation.snapshot().state).toBe('recording');

    upload.resolve({ text: 'texto que a pessoa cancelou', error: null });
    await stop;
    // O gravador está gravando, mas a tela diz "idle": o próximo toque prepara de novo.
    expect(dictation.snapshot().state).toBe('recording');
    dictation.dispose();
  });
});

describe('o áudio fica no aparelho quando o gravador falha ao parar (ADR 020)', () => {
  it('D2a: Parar com falha no stop ainda apaga o arquivo gravado', async () => {
    const { deps, dictation } = setup({
      stopRecorder: vi.fn(async () => {
        throw new Error('stop failed');
      }),
    });
    await dictation.start();
    await dictation.stop();
    expect(deps.discard).toHaveBeenCalledWith(URI);
  });

  it('D2b: Cancelar com falha no stop ainda apaga o arquivo gravado', async () => {
    const { deps, dictation } = setup({
      stopRecorder: vi.fn(async () => {
        throw new Error('stop failed');
      }),
    });
    await dictation.start();
    await dictation.cancel();
    expect(deps.discard).toHaveBeenCalledWith(URI);
  });
});

describe('o compositor desmonta no meio do ditado (dispose)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('D3: desmontar gravando para o gravador, desliga o modo de gravação e apaga o áudio', async () => {
    const { deps, dictation } = setup();
    await dictation.start();
    dictation.dispose();
    await vi.runAllTimersAsync();
    expect(deps.stopRecorder).toHaveBeenCalled();
    expect(deps.setRecordingMode).toHaveBeenLastCalledWith(false);
    expect(deps.discard).toHaveBeenCalledWith(URI);
  });

  it('D4: desmontar durante "começando" não deixa o teto de 2 min armado nem transcreve depois', async () => {
    const prepare = deferred();
    const { deps, onText, dictation } = setup({ prepare: vi.fn(() => prepare.promise) });
    const start = dictation.start();
    await vi.advanceTimersByTimeAsync(0);
    dictation.dispose(); // a tela saiu enquanto o gravador preparava
    prepare.resolve();
    await start;
    await vi.advanceTimersByTimeAsync(DICTATION_MAX_MS);
    expect(deps.transcribe).not.toHaveBeenCalled();
    expect(onText).not.toHaveBeenCalled();
    expect(deps.setRecordingMode).toHaveBeenLastCalledWith(false);
  });
});
