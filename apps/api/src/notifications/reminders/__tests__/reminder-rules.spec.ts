import { MealType, ReminderKind, ReminderMode } from '@fatia/db';
import {
  CATCH_UP_MINUTES,
  dueSlot,
  formatClock,
  groupedReminderNotice,
  inQuietHours,
  localClock,
  mealTypeAt,
  nextSendAt,
  NO_SLOT_RECHECK_MS,
  parseClock,
  reminderNotice,
  reminderTitle,
  slotsOfDay,
  type ReminderRule,
} from '../reminder-rules';

const water: ReminderRule = {
  kind: ReminderKind.WATER,
  mode: ReminderMode.INTERVAL,
  everyHours: 2,
  fromMinute: 8 * 60,
  toMinute: 20 * 60,
  times: [],
  weekdays: [1, 2, 3, 4, 5, 6, 7],
};

const lunch: ReminderRule = {
  kind: ReminderKind.MEAL,
  mode: ReminderMode.TIMES,
  everyHours: null,
  fromMinute: null,
  toMinute: null,
  times: [12 * 60 + 30],
  weekdays: [1, 2, 3, 4, 5],
};

describe('regras dos lembretes (#389)', () => {
  it('lê e escreve hh:mm só na grade de 5 minutos', () => {
    expect(parseClock('12:30')).toBe(750);
    expect(parseClock('07:00')).toBe(420);
    expect(parseClock('12:31')).toBeNull();
    expect(parseClock('24:00')).toBeNull();
    expect(parseClock('7:00')).toBeNull();
    expect(formatClock(750)).toBe('12:30');
    expect(formatClock(0)).toBe('00:00');
  });

  it('água a cada 2 h das 8h às 20h são 7 avisos', () => {
    expect(slotsOfDay(water).map(formatClock)).toEqual([
      '08:00',
      '10:00',
      '12:00',
      '14:00',
      '16:00',
      '18:00',
      '20:00',
    ]);
  });

  it('horários fixos saem em ordem', () => {
    expect(slotsOfDay({ ...lunch, times: [1140, 480] })).toEqual([480, 1140]);
  });

  it('o relógio local vem no fuso da pessoa, com o dia da semana ISO', () => {
    // 2026-11-16 é segunda; 15:30 UTC são 12:30 em São Paulo.
    const c = localClock(new Date('2026-11-16T15:30:00Z'), 'America/Sao_Paulo');
    expect(c).toEqual({ date: '2026-11-16', minute: 750, weekday: 1 });
    // 02:00 UTC de domingo ainda é sábado, 22:00, em Cuiabá.
    const s = localClock(new Date('2026-11-15T02:00:00Z'), 'America/Cuiaba');
    expect(s.weekday).toBe(6);
    expect(s.minute).toBe(22 * 60);
  });

  it('silêncio noturno vira a meia-noite e pode ser desligado', () => {
    const q = { enabled: true, from: 22 * 60, to: 7 * 60 };
    expect(inQuietHours(23 * 60, q)).toBe(true);
    expect(inQuietHours(3 * 60, q)).toBe(true);
    expect(inQuietHours(7 * 60, q)).toBe(false);
    expect(inQuietHours(12 * 60, q)).toBe(false);
    expect(inQuietHours(23 * 60, { ...q, enabled: false })).toBe(false);
    expect(inQuietHours(13 * 60, { enabled: true, from: 12 * 60, to: 14 * 60 })).toBe(true);
  });

  describe('horário vencido', () => {
    const now = new Date('2026-11-16T15:32:20Z'); // segunda, 12:32 em São Paulo
    const clock = localClock(now, 'America/Sao_Paulo');

    it('almoço de seg a sex sai às 12:30 de uma segunda', () => {
      expect(dueSlot(lunch, clock, now, null)).toBe(750);
    });

    it('não sai de novo se já saiu depois do horário', () => {
      expect(dueSlot(lunch, clock, now, new Date('2026-11-16T15:30:05Z'))).toBeNull();
    });

    it('sai se o último envio foi no dia anterior', () => {
      expect(dueSlot(lunch, clock, now, new Date('2026-11-13T15:30:05Z'))).toBe(750);
    });

    it('não sai no sábado', () => {
      const sab = new Date('2026-11-21T15:32:00Z');
      expect(dueSlot(lunch, localClock(sab, 'America/Sao_Paulo'), sab, null)).toBeNull();
    });

    it('horário de mais de 10 minutos atrás já passou', () => {
      const tarde = new Date('2026-11-16T15:45:00Z');
      expect(dueSlot(lunch, localClock(tarde, 'America/Sao_Paulo'), tarde, null)).toBeNull();
    });

    it('antes do horário não sai', () => {
      const cedo = new Date('2026-11-16T15:29:00Z');
      expect(dueSlot(lunch, localClock(cedo, 'America/Sao_Paulo'), cedo, null)).toBeNull();
    });
  });

  it('a refeição sai do horário: café da manhã, almoço, lanche e jantar', () => {
    expect(mealTypeAt(8 * 60)).toBe(MealType.BREAKFAST);
    expect(mealTypeAt(12 * 60 + 30)).toBe(MealType.LUNCH);
    expect(mealTypeAt(16 * 60)).toBe(MealType.SNACK);
    expect(mealTypeAt(19 * 60)).toBe(MealType.DINNER);
    expect(reminderTitle(lunch)).toBe('Almoço');
    expect(reminderTitle({ ...lunch, times: [480] })).toBe('Café da manhã');
    expect(reminderTitle(water)).toBe('Água');
  });

  it('o texto do aviso não leva número nenhum (nem copos, nem passos, nem peso)', () => {
    for (const kind of Object.values(ReminderKind)) {
      const n = reminderNotice(kind, 750);
      expect(`${n.title} ${n.body}`).not.toMatch(/\d/);
      expect(n.url.startsWith('/')).toBe(true);
    }
    expect(reminderNotice(ReminderKind.MEAL, 750).title).toBe('Hora do almoço');
  });

  it('dois lembretes no mesmo minuto viram um aviso', () => {
    expect(groupedReminderNotice(['Água', 'Almoço'])).toEqual({
      title: '2 lembretes agora',
      body: 'Água e almoço',
      url: '/',
    });
    expect(groupedReminderNotice(['Água', 'Almoço', 'Passos']).body).toBe('Água, almoço e passos');
  });

  describe('próximo envio (#524)', () => {
    const sp = 'America/Sao_Paulo';

    it('é o próximo horário num dia da semana do lembrete, no fuso da pessoa', () => {
      // Segunda 12:30:20 em São Paulo: o almoço de hoje já saiu, o próximo é terça.
      expect(nextSendAt(lunch, sp, new Date('2026-11-16T15:30:20Z'))).toEqual(
        new Date('2026-11-17T15:30:00Z'),
      );
      // Sexta depois do almoço: pula o fim de semana.
      expect(nextSendAt(lunch, sp, new Date('2026-11-20T16:00:00Z'))).toEqual(
        new Date('2026-11-23T15:30:00Z'),
      );
      // Água a cada 2 h: das 10:05, o próximo é o das 12:00; das 20:05, o das 8:00 de amanhã.
      expect(nextSendAt(water, sp, new Date('2026-11-16T13:05:00Z'))).toEqual(
        new Date('2026-11-16T15:00:00Z'),
      );
      expect(nextSendAt(water, sp, new Date('2026-11-16T23:05:00Z'))).toEqual(
        new Date('2026-11-17T11:00:00Z'),
      );
      expect(nextSendAt(lunch, 'Asia/Tokyo', new Date('2026-11-16T00:00:00Z'))).toEqual(
        new Date('2026-11-16T03:30:00Z'),
      );
    });

    it('sem horário nenhum, volta a olhar em uma semana', () => {
      const after = new Date('2026-11-16T15:30:20Z');
      expect(nextSendAt({ ...lunch, weekdays: [] }, sp, after)).toEqual(
        new Date(after.getTime() + NO_SLOT_RECHECK_MS),
      );
    });

    // O job só carrega o lembrete com o próximo envio alcançado: o valor nunca
    // pode cair depois do minuto em que o `dueSlot` manda. Minuto a minuto, nos
    // dois dias de troca de horário de Nova York e num dia comum de São Paulo.
    it.each([
      ['America/New_York', '2026-03-07T12:00:00Z'],
      ['America/New_York', '2026-10-31T12:00:00Z'],
      [sp, '2026-11-15T12:00:00Z'],
    ])('nunca passa do minuto em que o lembrete vence (%s, %s)', (tz, inicio) => {
      const regras: ReminderRule[] = [
        lunch,
        water,
        { ...lunch, times: [0, 60 + 30, 2 * 60 + 30, 23 * 60 + 55] },
        { ...water, everyHours: 1, fromMinute: 0, toMinute: 23 * 60 + 55 },
      ];
      for (const r of regras) {
        let lastSentAt: Date | null = null;
        let next = nextSendAt(r, tz, new Date(new Date(inicio).getTime() - 60_000));
        for (let m = 0; m < 2 * 24 * 60; m += 1) {
          const now = new Date(new Date(inicio).getTime() + m * 60_000 + 20_000);
          const slot = dueSlot(r, localClock(now, tz), now, lastSentAt);
          if (slot !== null) {
            expect(next.getTime()).toBeLessThanOrEqual(now.getTime());
            lastSentAt = now;
            next = nextSendAt(r, tz, now);
          } else if (next.getTime() <= now.getTime()) {
            const piso = now.getTime() - CATCH_UP_MINUTES * 60_000;
            next = nextSendAt(r, tz, new Date(Math.max(piso, lastSentAt?.getTime() ?? piso)));
          }
        }
      }
    });

    // Revisão #529: em fuso de +12 h ou mais, a referência de ±12 h do
    // `instantsOf` cai toda do lado de depois da troca, e a primeira vez da
    // hora repetida some. Auckland volta de +13 para +12 em 05/04/2026 às 03:00.
    it('revisão #529: a hora repetida inclui a primeira vez também em Auckland', () => {
      const tz = 'Pacific/Auckland';
      const r: ReminderRule = { ...lunch, times: [2 * 60 + 30], weekdays: [1, 2, 3, 4, 5, 6, 7] };
      // 02:30 NZDT (+13) = 13:30Z; 02:30 NZST (+12) = 14:30Z.
      expect(
        dueSlot(
          r,
          localClock(new Date('2026-04-04T13:30:20Z'), tz),
          new Date('2026-04-04T13:30:20Z'),
          null,
        ),
      ).toBe(150);
      expect(nextSendAt(r, tz, new Date('2026-04-04T12:00:00Z'))).toEqual(
        new Date('2026-04-04T13:30:00Z'),
      );
    });

    // Revisão #529: mesma causa, perda de verdade. Chatham (+12:45) adianta o
    // relógio em 27/09/2026 às 02:45; 02:30 ainda existe (13:45Z), mas o
    // `instantsOf` só vê o +13:45 e devolve 12:45Z. A rodada seguinte, sem
    // horário vencido, empurra o próximo envio para o outro dia.
    it('revisão #529: o horário antes do salto em Chatham não some', () => {
      const tz = 'Pacific/Chatham';
      const r: ReminderRule = { ...lunch, times: [2 * 60 + 30], weekdays: [1, 2, 3, 4, 5, 6, 7] };
      const vence = new Date('2026-09-26T13:45:20Z');
      expect(dueSlot(r, localClock(vence, tz), vence, null)).toBe(150);
      // Uma rodada depois do valor errado (12:45Z): o próximo envio tem de ser o das 13:45Z.
      expect(nextSendAt(r, tz, new Date('2026-09-26T12:46:00Z')).getTime()).toBeLessThanOrEqual(
        vence.getTime(),
      );
    });
  });
});
