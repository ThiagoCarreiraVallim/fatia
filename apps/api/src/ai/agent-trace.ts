import { createHmac } from 'node:crypto';

/**
 * O que a API diz ao agente **só para o Langfuse** (#546, ADR 055). Nenhum dos dois
 * valores é credencial nem decide coisa alguma: são o agrupamento e o filtro do painel.
 */

/** O header com o pseudônimo de quem pediu a chamada. */
export const TRACE_USER_HEADER = 'X-Fatia-Trace-User';

/**
 * O id da pessoa como o Langfuse vê: HMAC-SHA256 com a chave do agente, 32 hex.
 *
 * É a mesma conta do agente (`tracing.hashed_user_id`), e por isso o chat e as fotos
 * da mesma pessoa caem juntos no painel. O id cru nunca sai da API por este caminho:
 * a foto e o rótulo continuam sem nada que abra o cadastro de alguém.
 */
export function traceUserFor(userId: string, agentKey: string): string {
  const chave = agentKey.trim() || 'fatia-agent';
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
