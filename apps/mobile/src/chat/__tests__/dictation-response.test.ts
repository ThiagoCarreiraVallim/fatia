import { describe, expect, it, vi } from 'vitest';
import { textoDeErroDoChat } from '@fatia/api-client';
import { readDictationResponse, transcribeWithSession } from '../dictation-response';

/** O ditado lido como as demais chamadas do app: sessão encerrada no 401, texto do chat no 402. */
describe('readDictationResponse', () => {
  // #557: o 401 do ditado segue a regra das outras chamadas: renova e manda de novo, uma vez.
  it('401 passa pelo transporte, que renova, e o áudio sobe de novo uma vez', async () => {
    const onUnauthorized = vi.fn(async (_ctx: { attempt: number }) => 'retry' as const);
    const upload = vi
      .fn()
      .mockResolvedValueOnce({ status: 401, body: '', authorization: 'Bearer velho' })
      .mockResolvedValueOnce({
        status: 200,
        body: '{"text":"almocei"}',
        authorization: 'Bearer novo',
      });

    const resultado = await transcribeWithSession(upload, { onUnauthorized });

    expect(onUnauthorized).toHaveBeenCalledWith({
      path: '/api/chat/transcribe',
      body: null,
      attempt: 1,
      authorization: 'Bearer velho',
    });
    expect(upload).toHaveBeenCalledTimes(2);
    expect(resultado).toEqual({ text: 'almocei', error: null });
  });

  it('401 de novo depois de renovar avisa com attempt 2 e mostra o erro, sem laço', async () => {
    const onUnauthorized = vi.fn(async (_ctx: { attempt: number }) => 'retry' as const);
    const upload = vi.fn().mockResolvedValue({ status: 401, body: '', authorization: 'Bearer x' });

    const resultado = await transcribeWithSession(upload, { onUnauthorized });

    expect(upload).toHaveBeenCalledTimes(2);
    expect(onUnauthorized.mock.calls.map(([ctx]) => (ctx as { attempt: number }).attempt)).toEqual([
      1, 2,
    ]);
    expect(resultado.text).toBeNull();
    expect(resultado.error).toBe(textoDeErroDoChat({ code: 'AI_UNAUTHORIZED' }));
  });

  it('402 usa o texto de plano exigido do resto do app', async () => {
    const corpo = JSON.stringify({ code: 'AI_PLAN_REQUIRED', message: 'interno' });
    const semCodigo = '{}';

    for (const body of [corpo, semCodigo]) {
      const { error } = await readDictationResponse(402, body);
      expect(error).toBe(textoDeErroDoChat({ code: 'AI_PLAN_REQUIRED' }));
    }
  });

  it('403 sem o aceite da IA avisa para abrir o aceite', async () => {
    const body = JSON.stringify({ code: 'AI_CONSENT_REQUIRED', message: 'interno' });
    const resultado = await readDictationResponse(403, body);
    expect(resultado.consentRequired).toBe(true);
    expect(resultado.text).toBeNull();
    const outro = await readDictationResponse(402, '{}');
    expect(outro.consentRequired).toBeUndefined();
  });

  it('cota estourada diz quando volta', async () => {
    const body = JSON.stringify({ code: 'AI_QUOTA_EXCEEDED', resetsAt: 'não é data' });
    const { error } = await readDictationResponse(429, body);
    expect(error).toBe(textoDeErroDoChat({ code: 'AI_QUOTA_EXCEEDED' }));
  });

  it('sucesso devolve o texto aparado; vazio não vira texto', async () => {
    await expect(readDictationResponse(200, '{"text":"  almocei  "}')).resolves.toEqual({
      text: 'almocei',
      error: null,
    });
    await expect(readDictationResponse(200, '{"text":"  "}')).resolves.toEqual({
      text: null,
      error: null,
    });
  });

  it('outro erro fica com o texto genérico do ditado', async () => {
    const { error } = await readDictationResponse(500, 'não é json');
    expect(error).toBe('Não deu para transcrever agora. Tente de novo ou digite.');
  });
});
