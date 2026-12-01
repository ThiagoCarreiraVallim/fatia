import { describe, expect, it } from 'vitest';
import { mobilePushTarget } from '../push-target';

describe('toque no aviso no app (#399, F6)', () => {
  it('o aviso diário do em risco abre o Em risco do app (#414)', () => {
    // Para revisar e Em risco entraram no app (#414); a sessão feita abre a fila.
    expect(mobilePushTarget({ url: '/org/g1/review/at-risk' })).toBe('/org/g1/review/at-risk');
    expect(mobilePushTarget({ url: '/org/g1/review/sessions/s1' })).toBe('/org/g1/review');
    expect(mobilePushTarget({ url: '/org/g1/review' })).toBe('/org/g1/review');
    // Ativação pendente (#401) também não tem tela no app ainda.
    expect(mobilePushTarget({ url: '/org/g1/activation' })).toBe('/org/g1');
    expect(mobilePushTarget({ url: '/org/g1/members' })).toBe('/org/g1/members');
  });

  it('o resto passa como o `notificationTarget` decide', () => {
    expect(mobilePushTarget({ url: '/workout/history/s1' })).toBe('/workout/history/s1');
    expect(mobilePushTarget({ url: '/org/g1/review?aba=risco' })).toBeNull();
    expect(mobilePushTarget({ url: 'https://exemplo.com' })).toBeNull();
  });
});
