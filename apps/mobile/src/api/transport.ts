import { fetch as expoFetch } from 'expo/fetch';
import { configureApiClient, type ApiTransport } from '@fatia/api-client';
import { env } from '@/env';

/**
 * Transporte do app nativo.
 *
 * Ao contrário do PWA, aqui não existe proxy: a chamada sai do aparelho direto
 * para a API pública, com o `Bearer` lido do cofre do sistema.
 *
 * Duas consequências que valem registrar:
 *
 * - **CORS não se aplica.** Requisição nativa não manda `Origin` de navegador e
 *   não passa por preflight. A lista de origens da API continua valendo para o
 *   PWA e não precisa ganhar entrada nenhuma por causa do app.
 * - **O token está no aparelho.** É a mudança de modelo de ameaça da #120, e o
 *   que justifica `WHEN_UNLOCKED_THIS_DEVICE_ONLY` no `token-store`.
 */
export function installMobileApiTransport(deps: {
  getAccessToken: () => Promise<string | null>;
  recoverFromUnauthorized: (input: {
    rejectedToken: string | null;
    attempt: number;
  }) => Promise<'retry' | 'ended'>;
}): void {
  const transport: ApiTransport = {
    resolveUrl: (path) => `${env.apiUrl}${path}`,

    headers: async () => {
      const token = await deps.getAccessToken();
      return token ? { Authorization: `Bearer ${token}` } : undefined;
    },

    // Rede móvel é pior que Wi-Fi de escritório. 15 s é o padrão do pacote e o
    // que o PWA usa; aqui vale mais folga antes de dizer que deu erro.
    timeoutMs: 25_000,

    // O chat chega aos pedaços (SSE). O `fetch` do React Native só entrega o
    // corpo inteiro no fim; o da Expo lê em stream. Só o chat usa este.
    streamFetch: expoFetch as unknown as typeof fetch,

    // Um 401 não é "sessão acabou" (#557). A sessão renova e o pedido é refeito uma vez; só
    // `invalid_grant` ou o 401 do pedido refeito encerram, e nenhum dos dois revoga. Antes daqui
    // saía `signOut()`, que revogava o refresh token: qualquer 401 deslogava de vez.
    onUnauthorized: async ({ attempt, authorization }) => {
      const decision = await deps.recoverFromUnauthorized({
        rejectedToken: bearerToken(authorization),
        attempt,
      });
      return decision === 'retry' ? 'retry' : undefined;
    },
  };

  configureApiClient(transport);
}

function bearerToken(authorization: string | null): string | null {
  const match = authorization?.match(/^Bearer (.+)$/);
  return match ? match[1]! : null;
}
