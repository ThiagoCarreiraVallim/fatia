import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * O fluxo de cadastro e o de "esqueci a senha" têm duas requisições: pedir o
 * código e concluir. Entre uma e outra, a interação do Logto vive nos cookies
 * dele, que ficam no jar do servidor da web (#541, ADR 051). Este é o cookie
 * que leva esse jar de volta ao navegador: httpOnly, só para `/api/auth`,
 * cifrado (AES-256-GCM, chave derivada do segredo de cookie que a web já tem) e
 * de vida curta. Nunca leva senha.
 */
export const FLOW_COOKIE = 'fatia_auth_flow';
export const FLOW_MAX_AGE_S = 15 * 60;
export const FLOW_COOKIE_PATH = '/api/auth';
/** Folga abaixo dos 4 KB por cookie dos navegadores. */
const MAX_COOKIE_LENGTH = 3800;

export type FlowKind = 'Register' | 'ForgotPassword';

export interface PendingFlow {
  kind: FlowKind;
  email: string;
  verificationId: string;
  jar: Array<[string, string]>;
  /** Vencimento, em ms desde a época. */
  exp: number;
}

function keyFrom(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'fatia', 'auth-flow-cookie:v1', 32));
}

export function sealFlow(flow: PendingFlow, secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFrom(secret), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(flow), 'utf8'), cipher.final()]);
  const sealed = Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
  if (sealed.length > MAX_COOKIE_LENGTH) throw new Error('auth flow cookie too large');
  return sealed;
}

/** O fluxo guardado, ou `null` se faltar, vencer, for de outro tipo ou tiver sido mexido. */
export function openFlow(
  value: string | undefined,
  secret: string,
  kind: FlowKind,
  now = Date.now(),
): PendingFlow | null {
  if (!value || value.length > MAX_COOKIE_LENGTH) return null;
  try {
    const raw = Buffer.from(value, 'base64url');
    if (raw.length < 29) return null;
    const decipher = createDecipheriv('aes-256-gcm', keyFrom(secret), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString(
      'utf8',
    );
    const flow = JSON.parse(text) as PendingFlow;
    if (flow.kind !== kind || typeof flow.exp !== 'number' || flow.exp <= now) return null;
    if (typeof flow.email !== 'string' || typeof flow.verificationId !== 'string') return null;
    if (!Array.isArray(flow.jar)) return null;
    return flow;
  } catch {
    return null;
  }
}
