import {
  askTransportOnUnauthorized,
  erroDoChat,
  getConfiguredTransport,
  textoDeErroDoChat,
  type ApiTransport,
} from '@fatia/api-client';

const PATH = '/api/chat/transcribe';
const FALHOU = 'Não deu para transcrever agora. Tente de novo ou digite.';

export type DictationOutcome = {
  text: string | null;
  error: string | null;
  /** 403 `AI_CONSENT_REQUIRED`: o aceite da IA caiu; quem chama abre o aceite. */
  consentRequired?: true;
};

/**
 * A resposta do `/chat/transcribe` lida como o resto do app lê as suas.
 *
 * O ditado sobe o arquivo pelo `uploadAsync` (o `fetch` do React Native não manda
 * um arquivo do aparelho como corpo cru), então passa por fora do `apiFetch` e
 * perdia o que ele faz: com o token revogado, o 401 virava "não deu para
 * transcrever" e a sessão continuava aberta; o 402 tinha um texto só dele. O 401
 * passa pelo `onUnauthorized` do transporte em `transcribeWithSession`, como em
 * qualquer outra chamada, e os erros nomeados usam o texto do chat.
 */
export async function readDictationResponse(
  status: number,
  body: string,
): Promise<DictationOutcome> {
  if (status === 401) {
    return { text: null, error: textoDeErroDoChat({ code: 'AI_UNAUTHORIZED' }) };
  }
  const parsed = parseJson(body);
  if (status >= 400) {
    const error = erroDoChat(parsed);
    if (error.code === 'AI_CONSENT_REQUIRED') {
      return { text: null, error: textoDeErroDoChat(error), consentRequired: true };
    }
    if (error.code !== 'AI_UNKNOWN_ERROR') return { text: null, error: textoDeErroDoChat(error) };
    if (status === 402) {
      return { text: null, error: textoDeErroDoChat({ code: 'AI_PLAN_REQUIRED' }) };
    }
    if (status === 429) {
      return { text: null, error: textoDeErroDoChat({ code: 'AI_QUOTA_EXCEEDED' }) };
    }
    return { text: null, error: FALHOU };
  }
  const text = (parsed as { text?: unknown } | null)?.text;
  return { text: typeof text === 'string' && text.trim() ? text.trim() : null, error: null };
}

export interface DictationUpload {
  status: number;
  body: string;
  /** O `Authorization` que foi no envio. */
  authorization: string | null;
}

/**
 * Sobe o áudio e lê a resposta, com o 401 na regra das outras chamadas (#557): o transporte
 * renova e o áudio sobe de novo, uma vez; o segundo 401 volta ao transporte com `attempt: 2`.
 */
export async function transcribeWithSession(
  upload: () => Promise<DictationUpload>,
  transport: Pick<ApiTransport, 'onUnauthorized'> = getConfiguredTransport(),
): Promise<DictationOutcome> {
  for (let attempt = 1; ; attempt += 1) {
    const sent = await upload();
    if (sent.status !== 401) return readDictationResponse(sent.status, sent.body);
    const decision = await askTransportOnUnauthorized(transport, {
      path: PATH,
      body: null,
      attempt,
      authorization: sent.authorization,
    });
    if (decision !== 'retry' || attempt > 1) return readDictationResponse(401, sent.body);
  }
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}
