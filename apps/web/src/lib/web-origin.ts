/**
 * O endereço público da web, da configuração: o mesmo `LOGTO_BASE_URL` que o
 * login usa para voltar à web (`logto.ts`), igual ao `WEB_ORIGIN` da API, que
 * monta os links de convite. Nunca do `Host` da requisição: esse cabeçalho é de
 * quem pede, e um QR impresso apontando para outro domínio vira golpe.
 */
export function webOrigin(): string {
  return (process.env.LOGTO_BASE_URL ?? 'http://localhost:3030').replace(/\/+$/, '');
}
