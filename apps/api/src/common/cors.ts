/**
 * CORS da API, decidido por pedido (#415).
 *
 * - A web logada (`WEB_ORIGIN`) fala com a API em qualquer rota, com cookie.
 * - O site estático (`SITE_ORIGIN`) só manda o pedido de demonstração: a origem dele vale apenas
 *   nas rotas `/api/public/` e sem credenciais, para que nenhuma rota logada aceite o site.
 */
type Callback = (err: Error | null, opts?: Record<string, unknown>) => void;
interface CorsRequest {
  url?: string;
  headers: Record<string, string | string[] | undefined>;
}

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

export function corsFor({ webOrigin, siteOrigin }: { webOrigin: string; siteOrigin?: string }) {
  const web = { origin: webOrigin, credentials: true, methods: METHODS };
  return (req: CorsRequest, cb: Callback) => {
    const origin = req.headers.origin;
    const isPublic = (req.url ?? '').startsWith('/api/public/');
    if (siteOrigin && isPublic && origin === siteOrigin) {
      cb(null, { origin: siteOrigin, credentials: false, methods: ['POST', 'OPTIONS'] });
      return;
    }
    cb(null, web);
  };
}
