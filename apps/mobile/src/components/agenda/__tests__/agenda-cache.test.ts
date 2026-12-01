import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-file-system', () => ({ File: class {}, Paths: { document: '/doc' } }));

import { parseAgendaCache } from '../agenda-cache';
import { mobilePushTarget } from '../../../notifications/push-target';

describe('agenda sem conexão (Cm-23e, #397)', () => {
  it('lê a cópia salva com a hora; o que não é cópia vira nulo', () => {
    const view = { occurrences: [], upcomingEvents: [], from: '2026-12-02' };
    expect(parseAgendaCache(JSON.stringify({ view, savedAt: '2026-12-02T11:10:00.000Z' }))).toEqual(
      {
        view,
        savedAt: '2026-12-02T11:10:00.000Z',
      },
    );
    expect(parseAgendaCache('{}')).toBeNull();
    expect(parseAgendaCache('{"view":{},"savedAt":"x"}')).toBeNull();
    expect(parseAgendaCache('não é json')).toBeNull();
  });

  it('o aviso da agenda abre a aula no app; a agenda do painel tem tela no celular', () => {
    const g = '11111111-2222-4333-8444-555555555555';
    expect(mobilePushTarget({ url: `/community/${g}/agenda/e.${g}` })).toBe(
      `/community/${g}/agenda/e.${g}`,
    );
    expect(mobilePushTarget({ url: `/org/${g}/agenda` })).toBe(`/org/${g}/agenda`);
  });
});
