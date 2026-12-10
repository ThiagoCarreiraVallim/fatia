import { createHmac } from 'node:crypto';

/**
 * O que a API diz ao agente **só para o Langfuse** (#546, ADR 055). Nenhum dos dois
 * valores é credencial nem decide coisa alguma: são o agrupamento e o filtro do painel.
 */

/** O header com o pseudônimo de quem pediu a chamada. */
export const TRACE_USER_HEADER = 'X-Fatia-Trace-User';

/** As chaves de onde sai o pseudônimo: a própria (`LANGFUSE_USER_HMAC_KEY`) e a do agente. */
export interface TraceUserKeys {
  hmacKey: string;
  agentKey: string;
}

/**
 * O id da pessoa como o Langfuse vê: HMAC-SHA256, 32 hex. `undefined` sem chave.
 *
 * É a mesma conta do agente (`tracing.hashed_user_id`), e por isso o chat e as fotos
 * da mesma pessoa caem juntos no painel. A chave é a `LANGFUSE_USER_HMAC_KEY` ou, sem
 * ela, a `AGENT_API_KEY`. Sem nenhuma, não há pseudônimo: um HMAC de chave pública se
 * desfaz testando os ids, e a chamada vai sem pessoa (revisão do #551). O id cru nunca
 * sai da API por este caminho.
 */
export function traceUserFor(userId: string, keys: TraceUserKeys): string | undefined {
  const chave = keys.hmacKey.trim() || keys.agentKey.trim();
  if (!chave) return undefined;
  return createHmac('sha256', chave).update(userId).digest('hex').slice(0, 32);
}

/**
 * De onde a pessoa fala, pelo User-Agent: o navegador da web se diz `Mozilla/…`, o
 * `fetch` do app (React Native) é o `okhttp` no Android e o `CFNetwork` no iOS. O que
 * não se encaixa fica sem tag — chutar estragaria o filtro.
 */
export function chatClientFromUserAgent(ua: string | undefined): 'web' | 'app' | undefined {
  if (!ua) return undefined;
  if (/^Mozilla\//.test(ua)) return 'web';
  if (/okhttp|CFNetwork|Darwin|^Expo\/|^Fatia\//i.test(ua)) return 'app';
  return undefined;
}
