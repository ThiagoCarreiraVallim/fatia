import { randomBytes } from 'node:crypto';
import { SignJWT, base64url, jwtVerify } from 'jose';

/** O QR da recepção renova a cada 30 s (Pn-20): é a validade do token. */
export const CHECKIN_TOKEN_TTL_SECONDS = 30;
/**
 * Folga para o QR lido no último segundo chegar à API (câmera, rede, relógio).
 * Curta de propósito: a foto do QR mandada pelo grupo do WhatsApp não chega a tempo.
 */
export const CHECKIN_TOKEN_LEEWAY_SECONDS = 5;
const AUDIENCE = 'fatia-checkin';

/** 32 bytes aleatórios em base64url: o segredo de uma comunidade. */
export function newCheckinSecret(): string {
  return base64url.encode(randomBytes(32));
}

/**
 * O token do QR (#390): JWT HS256 assinado com o segredo **da comunidade**,
 * com o id dela dentro. Quem não tem o segredo não forja; o de uma comunidade
 * não vale em outra, nem que alguém troque o id da URL.
 */
export async function signCheckinToken(
  secret: string,
  groupId: string,
  now: Date,
): Promise<{ token: string; expiresAt: Date }> {
  const iat = Math.floor(now.getTime() / 1000);
  const exp = iat + CHECKIN_TOKEN_TTL_SECONDS;
  const token = await new SignJWT({ gid: groupId })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setAudience(AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .sign(base64url.decode(secret));
  return { token, expiresAt: new Date(exp * 1000) };
}

/**
 * Confere o token lido. Falso para tudo que não é um QR desta comunidade
 * emitido agora: assinatura errada, `alg` diferente de HS256, sem validade,
 * validade maior que a do QR, emitido no futuro, vencido ou de outra comunidade.
 * Nunca lança: quem chama responde com uma mensagem só.
 */
export async function verifyCheckinToken(
  secret: string,
  groupId: string,
  token: string,
  now: Date,
): Promise<boolean> {
  if (!token || token.length > 1024) return false;
  try {
    const { payload } = await jwtVerify(token, base64url.decode(secret), {
      algorithms: ['HS256'],
      audience: AUDIENCE,
      currentDate: now,
      clockTolerance: CHECKIN_TOKEN_LEEWAY_SECONDS,
      requiredClaims: ['iat', 'exp', 'gid'],
    });
    if (payload.gid !== groupId) return false;
    const { iat, exp } = payload as { iat: number; exp: number };
    if (exp - iat > CHECKIN_TOKEN_TTL_SECONDS) return false;
    if (iat > Math.floor(now.getTime() / 1000) + CHECKIN_TOKEN_LEEWAY_SECONDS) return false;
    return true;
  } catch {
    return false;
  }
}
