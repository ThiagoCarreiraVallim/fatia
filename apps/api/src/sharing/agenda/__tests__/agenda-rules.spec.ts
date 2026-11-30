import {
  classOccurrenceOn,
  cleanUrl,
  expandClass,
  goingView,
  isoWeekday,
  localInstant,
  occurrenceKey,
  parseOccurrenceKey,
  whenLabel,
  type ClassRule,
} from '../agenda-rules';

const ID = '11111111-2222-4333-8444-555555555555';

const funcional: ClassRule = {
  id: ID,
  weekdays: [1, 3, 5],
  startMinute: 19 * 60,
  durationMin: 60,
  hostName: 'Bruno',
  room: 'Sala 2',
  activeFrom: '2026-12-01',
  activeUntil: null,
};

describe('agenda: regras puras (#397)', () => {
  it('a chave da ocorrência vai e volta, e recusa o que não é chave', () => {
    const c = { kind: 'class' as const, classId: ID, date: '2026-12-02' };
    expect(parseOccurrenceKey(occurrenceKey(c))).toEqual(c);
    expect(parseOccurrenceKey(`e.${ID}`)).toEqual({ kind: 'event', eventId: ID });
    expect(parseOccurrenceKey(`c.${ID}.2026-02-31`)).toBeNull();
    expect(parseOccurrenceKey(`c.${ID}`)).toBeNull();
    expect(parseOccurrenceKey('manage')).toBeNull();
    expect(parseOccurrenceKey(`e.${ID}/../x`)).toBeNull();
  });

  it('dia da semana ISO', () => {
    expect(isoWeekday('2026-11-30')).toBe(1);
    expect(isoWeekday('2026-12-06')).toBe(7);
  });

  it('o horário é o da comunidade: 19:00 em São Paulo é 22:00 UTC', () => {
    expect(localInstant('2026-12-02', 19 * 60, 'America/Sao_Paulo').toISOString()).toBe(
      '2026-12-02T22:00:00.000Z',
    );
    // Lisboa no verão (UTC+1) e no inverno (UTC+0).
    expect(localInstant('2026-07-01', 9 * 60, 'Europe/Lisbon').toISOString()).toBe(
      '2026-07-01T08:00:00.000Z',
    );
    expect(localInstant('2026-12-01', 9 * 60, 'Europe/Lisbon').toISOString()).toBe(
      '2026-12-01T09:00:00.000Z',
    );
  });

  it('no dia da troca de horário, o relógio de parede vale', () => {
    // Nova York, 2026-03-08: às 02:00 vira 03:00. 09:00 local = 13:00 UTC (EDT).
    expect(localInstant('2026-03-08', 9 * 60, 'America/New_York').toISOString()).toBe(
      '2026-03-08T13:00:00.000Z',
    );
  });

  it('a aula fixa vira uma ocorrência por dia da semana, no período ativo', () => {
    const dias = expandClass(funcional, [], '2026-11-30', '2026-12-07').map((o) => o.date);
    // 30/11 é segunda, mas antes do começo; 01/12 é terça.
    expect(dias).toEqual(['2026-12-02', '2026-12-04', '2026-12-07']);
    const comFim = expandClass(
      { ...funcional, activeUntil: '2026-12-04' },
      [],
      '2026-12-01',
      '2026-12-31',
    );
    expect(comFim.map((o) => o.date)).toEqual(['2026-12-02', '2026-12-04']);
  });

  it('a exceção cancela ou muda só aquele dia', () => {
    const [qua, sex] = expandClass(
      funcional,
      [
        {
          date: '2026-12-02',
          canceled: true,
          reason: 'Feriado',
          startMinute: null,
          durationMin: null,
          hostName: null,
          room: null,
        },
        {
          date: '2026-12-04',
          canceled: false,
          reason: null,
          startMinute: 18 * 60,
          durationMin: null,
          hostName: 'Helena',
          room: null,
        },
      ],
      '2026-12-02',
      '2026-12-04',
    );
    expect(qua).toMatchObject({ canceled: true, reason: 'Feriado', startMinute: 19 * 60 });
    expect(sex).toMatchObject({
      canceled: false,
      edited: true,
      startMinute: 18 * 60,
      hostName: 'Helena',
      room: 'Sala 2',
    });
    expect(classOccurrenceOn(funcional, '2026-12-03')).toBeNull();
  });

  it('"N vão": abaixo de 5, nem número nem fotos', () => {
    expect(goingView(4, ['a', 'b'])).toEqual({ count: null, avatars: [] });
    expect(goingView(0, [])).toEqual({ count: null, avatars: [] });
    expect(goingView(5, ['a'])).toEqual({ count: 5, avatars: ['a'] });
    expect(
      goingView(
        30,
        Array.from({ length: 12 }, (_, i) => i),
      ).avatars,
    ).toHaveLength(8);
  });

  it('o rótulo do horário fala no fuso da comunidade', () => {
    const now = new Date('2026-12-02T12:00:00Z');
    expect(whenLabel(new Date('2026-12-02T22:00:00Z'), 'America/Sao_Paulo', now)).toBe(
      'hoje às 19:00',
    );
    expect(whenLabel(new Date('2026-12-03T22:00:00Z'), 'America/Sao_Paulo', now)).toBe(
      'amanhã às 19:00',
    );
  });

  it('link de reserva só https', () => {
    expect(cleanUrl(' https://app.academia.com/reservar ')).toBe(
      'https://app.academia.com/reservar',
    );
    expect(cleanUrl('http://app.academia.com')).toBe('invalid');
    expect(cleanUrl('javascript:alert(1)')).toBe('invalid');
    expect(cleanUrl('')).toBeNull();
  });
});
