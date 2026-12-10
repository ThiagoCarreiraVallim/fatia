import { describe, expect, it } from 'vitest';
import { safeNextPath, signInHref } from '../next-path';

describe('safeNextPath', () => {
  it.each([
    ['/c/abc_-1', '/c/abc_-1'],
    ['/community/g1?aba=x', '/community/g1?aba=x'],
    ['/', '/'],
  ])('aceita o caminho do app %s', (raw, esperado) => {
    expect(safeNextPath(raw)).toBe(esperado);
  });

  it.each([
    [null],
    [''],
    ['//evil.example'],
    ['/\\evil.example'],
    ['https://evil.example'],
    ['javascript:alert(1)'],
    ['c/sem-barra'],
    ['/linha\nquebrada'],
    [`/${'a'.repeat(600)}`],
  ])('recusa %j', (raw) => {
    expect(safeNextPath(raw)).toBeNull();
  });
});

describe('signInHref', () => {
  it('leva às telas da web, não à do Logto (#541): entrar, criar conta e esqueci a senha', () => {
    expect(signInHref(null)).toBe('/login?modo=entrar');
    expect(signInHref('/c/tok')).toBe('/login?modo=entrar&next=%2Fc%2Ftok');
    expect(signInHref('/c/tok', 'cadastro')).toBe('/login?next=%2Fc%2Ftok');
    expect(signInHref(null, 'cadastro')).toBe('/login');
    expect(signInHref('/you', 'senha')).toBe('/forgot-password?next=%2Fyou');
  });

  it('Google e Apple vão direto ao conector (#371)', () => {
    expect(signInHref('/c/tok', undefined, { social: 'google' })).toBe(
      '/api/logto/sign-in?next=%2Fc%2Ftok&social=google',
    );
  });
});
