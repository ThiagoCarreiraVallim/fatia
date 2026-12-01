import { randomBytes } from 'node:crypto';
import { SignJWT, base64url } from 'jose';
import {
  CHECKIN_TOKEN_LEEWAY_SECONDS,
  CHECKIN_TOKEN_TTL_SECONDS,
  newCheckinSecret,
  signCheckinToken,
  verifyCheckinToken,
} from '../checkin-token';

/**
 * O token do QR da recepção (#390): JWT HS256 com o segredo da comunidade.
 * Não se forja, não vale fora da janela e não vale em outra comunidade.
 */
describe('token do QR de check-in', () => {
  const groupA = '11111111-1111-4111-8111-111111111111';
  const groupB = '22222222-2222-4222-8222-222222222222';
  const secretA = newCheckinSecret();
  const secretB = newCheckinSecret();
  const t0 = new Date('2026-11-30T18:04:00Z');
  const at = (s: number) => new Date(t0.getTime() + s * 1000);

  it('o segredo é aleatório, 32 bytes em base64url', () => {
    expect(base64url.decode(secretA)).toHaveLength(32);
    expect(secretA).not.toBe(secretB);
  });

  it('vale dentro da janela de 30 s, com a folga de leitura', async () => {
    const { token, expiresAt } = await signCheckinToken(secretA, groupA, t0);
    expect(expiresAt.getTime() - t0.getTime()).toBe(CHECKIN_TOKEN_TTL_SECONDS * 1000);
    await expect(verifyCheckinToken(secretA, groupA, token, at(0))).resolves.toBe(true);
    await expect(
      verifyCheckinToken(
        secretA,
        groupA,
        token,
        at(CHECKIN_TOKEN_TTL_SECONDS + CHECKIN_TOKEN_LEEWAY_SECONDS - 1),
      ),
    ).resolves.toBe(true);
  });

  it('não vale depois da janela (foto do QR lida mais tarde)', async () => {
    const { token } = await signCheckinToken(secretA, groupA, t0);
    await expect(
      verifyCheckinToken(
        secretA,
        groupA,
        token,
        at(CHECKIN_TOKEN_TTL_SECONDS + CHECKIN_TOKEN_LEEWAY_SECONDS + 1),
      ),
    ).resolves.toBe(false);
  });

  it('não vale antes de ser emitido (relógio adiantado não fabrica QR futuro)', async () => {
    const { token } = await signCheckinToken(secretA, groupA, at(120));
    await expect(verifyCheckinToken(secretA, groupA, token, t0)).resolves.toBe(false);
  });

  it('não vale em outra comunidade, nem com o mesmo segredo', async () => {
    const { token } = await signCheckinToken(secretA, groupA, t0);
    await expect(verifyCheckinToken(secretB, groupB, token, t0)).resolves.toBe(false);
    await expect(verifyCheckinToken(secretA, groupB, token, t0)).resolves.toBe(false);
  });

  it('não se forja: assinatura de outro segredo, alg none e lixo dão falso', async () => {
    const forged = await new SignJWT({ gid: groupA })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('fatia-checkin')
      .setIssuedAt(Math.floor(t0.getTime() / 1000))
      .setExpirationTime(Math.floor(t0.getTime() / 1000) + 30)
      .sign(randomBytes(32));
    await expect(verifyCheckinToken(secretA, groupA, forged, t0)).resolves.toBe(false);

    const header = base64url.encode(JSON.stringify({ alg: 'none', typ: 'JWT' }));
    const body = base64url.encode(
      JSON.stringify({
        gid: groupA,
        iat: Math.floor(t0.getTime() / 1000),
        exp: Math.floor(t0.getTime() / 1000) + 30,
      }),
    );
    await expect(verifyCheckinToken(secretA, groupA, `${header}.${body}.`, t0)).resolves.toBe(
      false,
    );
    await expect(verifyCheckinToken(secretA, groupA, 'nada', t0)).resolves.toBe(false);
    await expect(verifyCheckinToken(secretA, groupA, '', t0)).resolves.toBe(false);
  });

  it('token sem validade não vale, mesmo assinado', async () => {
    const semExp = await new SignJWT({ gid: groupA })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('fatia-checkin')
      .setIssuedAt(Math.floor(t0.getTime() / 1000))
      .sign(base64url.decode(secretA));
    await expect(verifyCheckinToken(secretA, groupA, semExp, t0)).resolves.toBe(false);
  });

  it('token com validade longa demais não vale, mesmo assinado', async () => {
    const longo = await new SignJWT({ gid: groupA })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('fatia-checkin')
      .setIssuedAt(Math.floor(t0.getTime() / 1000))
      .setExpirationTime(Math.floor(t0.getTime() / 1000) + 3600)
      .sign(base64url.decode(secretA));
    await expect(verifyCheckinToken(secretA, groupA, longo, t0)).resolves.toBe(false);
  });
});
