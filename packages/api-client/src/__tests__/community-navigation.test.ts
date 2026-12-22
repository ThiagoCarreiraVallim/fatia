import { describe, expect, it } from 'vitest';
import { feedFilterFrom, pinnedPreview } from '../community-feed';
import { agendaSelection, dayStrip } from '../community-agenda';

describe('Volta à Comunidade', () => {
  it('o resumo do fixado não exibe marcação, nem substitui avisos curtos', () => {
    expect(pinnedPreview('**Oi**')).toBeNull();
    expect(pinnedPreview('**Oi**\n- Um\n- Dois\n- Três')).toBe('Oi…');
    const long = '🎯'.repeat(200);
    const preview = pinnedPreview(long)!;
    expect(preview).toMatch(/^🎯+…$/u);
    expect(Array.from(preview).length).toBeLessThan(130);
  });

  it('só restaura filtros aceitos pelo mural', () => {
    expect(feedFilterFrom('team')).toBe('team');
    for (const value of ['old', undefined, ['team', 'members']])
      expect(feedFilterFrom(value)).toBe('all');
  });

  it('restaura por data local da comunidade, inclusive quando a semana muda', () => {
    const days = dayStrip('2026-12-02');
    const filters = ['Yoga', 'Eventos'];
    expect(agendaSelection(days, filters, '2026-12-06', 'Eventos')).toEqual({
      day: 4,
      modality: 'Eventos',
    });
    expect(agendaSelection(days, filters, '2026-12-01', 'Natação')).toEqual({
      day: 0,
      modality: null,
    });
    expect(agendaSelection(days, filters, undefined, ['Yoga'])).toEqual({ day: 0, modality: null });
  });
});
