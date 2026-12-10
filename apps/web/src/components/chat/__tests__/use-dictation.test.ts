import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@fatia/api-client';
import {
  DICTATION_EMPTY,
  DICTATION_MAX_MS,
  DICTATION_NO_MIC,
  DICTATION_START_FAILED,
  DICTATION_TRANSCRIBE_FAILED,
  formatElapsed,
  useDictation,
} from '../use-dictation';

/**
 * O ditado do chat na web (#544, espelho do app na #519): os estados começando → gravando →
 * transcrevendo, toda falha visível com volta ao campo, Cancelar sem transcrever e a trava
 * contra o toque duplo. O gravador e o microfone são falsos; o upload é o `transcribeAudio`.
 */

const transcribeAudio = vi.hoisted(() => vi.fn());
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return { ...actual, transcribeAudio };
});

type Track = { stop: ReturnType<typeof vi.fn> };

class FakeRecorder {
  static all: FakeRecorder[] = [];
  static failOnCreate = false;
  /** Bytes que o gravador entrega ao parar; 0 é o silêncio que o navegador não grava. */
  static bytes = 4;
  mimeType = 'audio/webm;codecs=opus';
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start = vi.fn(() => {
    this.state = 'recording';
  });
  // Como no navegador: `stop` volta na hora e os eventos chegam depois.
  stop = vi.fn(() => {
    if (this.state === 'inactive') throw new Error('InvalidStateError');
    this.state = 'inactive';
    void Promise.resolve().then(() => {
      this.ondataavailable?.({ data: new Blob(['x'.repeat(FakeRecorder.bytes)]) });
      this.onstop?.();
    });
  });
  static isTypeSupported = () => true;
  constructor() {
    if (FakeRecorder.failOnCreate) throw new Error('NotSupportedError');
    FakeRecorder.all.push(this);
  }
}

let tracks: Track[] = [];
let getUserMedia: ReturnType<typeof vi.fn>;

function stream() {
  const track = { stop: vi.fn() };
  tracks.push(track);
  return { getTracks: () => [track] };
}

/** Um pedido que só responde quando o teste manda. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (err: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });

beforeEach(() => {
  FakeRecorder.all = [];
  FakeRecorder.failOnCreate = false;
  FakeRecorder.bytes = 4;
  tracks = [];
  getUserMedia = vi.fn(async () => stream());
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  transcribeAudio.mockReset();
  transcribeAudio.mockResolvedValue({ text: 'duzentos gramas de arroz' });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(onConsentRequired?: () => void) {
  const onText = vi.fn();
  const hook = renderHook(() => useDictation(onText, onConsentRequired));
  return { onText, hook, current: () => hook.result.current };
}

async function startRecording(current: () => ReturnType<typeof useDictation>) {
  await act(async () => {
    await current().start();
  });
  expect(current().state).toBe('recording');
}

describe('useDictation — começar', () => {
  it('mostra "starting" enquanto o navegador pede o microfone', async () => {
    const mic = deferred<ReturnType<typeof stream>>();
    getUserMedia.mockReturnValueOnce(mic.promise);
    const { current } = setup();

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = current().start();
    });
    expect(current().state).toBe('starting');

    await act(async () => {
      mic.resolve(stream());
      await pending;
    });
    expect(current().state).toBe('recording');
    expect(typeof current().startedAt).toBe('number');
  });

  it('toque duplo enquanto o microfone é pedido abre uma gravação só', async () => {
    const mic = deferred<ReturnType<typeof stream>>();
    getUserMedia.mockReturnValueOnce(mic.promise);
    const { current } = setup();

    let first: Promise<void> = Promise.resolve();
    let second: Promise<void> = Promise.resolve();
    act(() => {
      first = current().start();
    });
    act(() => {
      second = current().start();
    });
    await act(async () => {
      mic.resolve(stream());
      await Promise.all([first, second]);
    });

    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(FakeRecorder.all).toHaveLength(1);
  });

  it('microfone negado vira aviso visível e volta ao campo', async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException('negado', 'NotAllowedError'));
    const { current } = setup();

    await act(async () => {
      await current().start();
    });

    expect(current().state).toBe('idle');
    expect(current().error).toBe(DICTATION_NO_MIC);
  });

  it('gravador que não começa solta o microfone e avisa', async () => {
    FakeRecorder.failOnCreate = true;
    const { current } = setup();

    await act(async () => {
      await current().start();
    });

    expect(current().state).toBe('idle');
    expect(current().error).toBe(DICTATION_START_FAILED);
    expect(tracks[0]?.stop).toHaveBeenCalled();
  });
});

describe('useDictation — parar e transcrever', () => {
  it('fica em "transcribing" até a resposta e põe o texto no campo, sem enviar', async () => {
    const reply = deferred<{ text: string }>();
    transcribeAudio.mockReturnValueOnce(reply.promise);
    const { current, onText } = setup();
    await startRecording(current);

    await act(async () => {
      void current().stop();
    });
    await flush();
    expect(current().state).toBe('transcribing');
    expect(tracks[0]?.stop).toHaveBeenCalled();

    await act(async () => {
      reply.resolve({ text: '  duzentos gramas de arroz ' });
    });
    await flush();
    expect(onText).toHaveBeenCalledWith('duzentos gramas de arroz');
    expect(current().state).toBe('idle');
    expect(current().error).toBeNull();
  });

  it('transcrição vazia (silêncio) avisa em vez de sumir calada', async () => {
    transcribeAudio.mockResolvedValueOnce({ text: '   ' });
    const { current, onText } = setup();
    await startRecording(current);

    await act(async () => {
      await current().stop();
    });

    expect(onText).not.toHaveBeenCalled();
    expect(current().error).toBe(DICTATION_EMPTY);
    expect(current().state).toBe('idle');
  });

  it('falha na transcrição avisa e o campo volta', async () => {
    transcribeAudio.mockRejectedValueOnce(new Error('rede'));
    const { current } = setup();
    await startRecording(current);

    await act(async () => {
      await current().stop();
    });

    expect(current().error).toBe(DICTATION_TRANSCRIBE_FAILED);
    expect(current().state).toBe('idle');
  });

  it('erro nomeado da IA (cota) usa o texto do chat', async () => {
    transcribeAudio.mockRejectedValueOnce(new ApiError('cota', 429, { code: 'AI_QUOTA_EXCEEDED' }));
    const { current } = setup();
    await startRecording(current);

    await act(async () => {
      await current().stop();
    });

    expect(current().error).toMatch(/limite de uso do assistente/);
  });

  it('sem o aceite da IA chama quem traz o aceite, sem aviso de erro', async () => {
    transcribeAudio.mockRejectedValueOnce(
      new ApiError('aceite', 403, { code: 'AI_CONSENT_REQUIRED' }),
    );
    const onConsentRequired = vi.fn();
    const { current } = setup(onConsentRequired);
    await startRecording(current);

    await act(async () => {
      await current().stop();
    });

    expect(onConsentRequired).toHaveBeenCalledTimes(1);
    expect(current().error).toBeNull();
    expect(current().state).toBe('idle');
  });

  it('fechar o aviso limpa o erro', async () => {
    transcribeAudio.mockRejectedValueOnce(new Error('rede'));
    const { current } = setup();
    await startRecording(current);
    await act(async () => {
      await current().stop();
    });
    expect(current().error).not.toBeNull();

    act(() => current().dismissError());

    expect(current().error).toBeNull();
  });
});

describe('useDictation — cancelar e sair', () => {
  it('Cancelar solta o microfone e não transcreve', async () => {
    const { current, onText } = setup();
    await startRecording(current);

    await act(async () => {
      await current().cancel();
    });

    expect(tracks[0]?.stop).toHaveBeenCalled();
    expect(transcribeAudio).not.toHaveBeenCalled();
    expect(onText).not.toHaveBeenCalled();
    expect(current().state).toBe('idle');
    expect(current().error).toBeNull();
  });

  it('Cancelar e logo Parar não transcreve o áudio cancelado', async () => {
    const { current } = setup();
    await startRecording(current);

    await act(async () => {
      const cancel = current().cancel();
      const stop = current().stop();
      await Promise.all([cancel, stop]);
    });
    await flush();

    expect(transcribeAudio).not.toHaveBeenCalled();
    expect(current().state).toBe('idle');
  });

  it('sair da tela gravando solta o microfone sem transcrever', async () => {
    const { current, hook } = setup();
    await startRecording(current);

    hook.unmount();
    await flush();

    expect(tracks[0]?.stop).toHaveBeenCalled();
    expect(transcribeAudio).not.toHaveBeenCalled();
  });

  it('sair da tela enquanto o microfone é pedido não deixa gravando', async () => {
    const mic = deferred<ReturnType<typeof stream>>();
    getUserMedia.mockReturnValueOnce(mic.promise);
    const { current, hook } = setup();

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = current().start();
    });
    hook.unmount();
    await act(async () => {
      mic.resolve(stream());
      await pending;
    });

    expect(FakeRecorder.all.every((r) => r.state === 'inactive')).toBe(true);
    expect(tracks[0]?.stop).toHaveBeenCalled();
  });
});

describe('useDictation — teto de duração (#488)', () => {
  it('para sozinho em dois minutos, abaixo do teto do agente', async () => {
    vi.useFakeTimers();
    const { current } = setup();
    await startRecording(current);
    const recorder = FakeRecorder.all[0]!;

    act(() => vi.advanceTimersByTime(DICTATION_MAX_MS - 1));
    expect(recorder.stop).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(recorder.stop).toHaveBeenCalledTimes(1);
    expect(DICTATION_MAX_MS).toBeLessThanOrEqual(120_000);
  });

  it('parar antes do teto desarma o corte', async () => {
    vi.useFakeTimers();
    const { current } = setup();
    await startRecording(current);
    const recorder = FakeRecorder.all[0]!;

    await act(async () => {
      await current().stop();
    });
    act(() => vi.advanceTimersByTime(DICTATION_MAX_MS));

    expect(recorder.stop).toHaveBeenCalledTimes(1);
  });
});

describe('formatElapsed', () => {
  it('mostra o tempo como m:ss, como a barra da prancha', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(5_400)).toBe('0:05');
    expect(formatElapsed(65_000)).toBe('1:05');
    expect(formatElapsed(-10)).toBe('0:00');
  });
});
