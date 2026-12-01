import { describe, expect, it } from 'vitest';
import {
  EMPTY_HABIT,
  type Habit,
  type HabitInput,
  type HabitsToday,
  type LibraryHabit,
} from '@fatia/api-client';
import {
  applyHabitLog,
  habitFormMode,
  habitInputForSave,
  habitProgressMessage,
  habitsCountLabel,
  initialHabitInput,
  parseTargetText,
  removeHabit,
  replaceHabit,
  stepReminder,
  toggleWeekday,
  withHabitKind,
} from '../habit-view';

/** Hábitos no app (Al-S2 a S2d): a marcação otimista e o formulário. */
function habit(over: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    name: 'Beber água',
    emoji: '💧',
    kind: 'BOOLEAN',
    target: null,
    unit: null,
    frequency: 'DAILY',
    weekdays: [],
    timesPerWeek: null,
    status: 'ACTIVE',
    targetLabel: null,
    frequencyLabel: 'Todo dia',
    libraryKey: null,
    from: null,
    reminder: null,
    suggestedReminderTime: null,
    today: { date: '2026-11-30', value: 0, done: false, due: true },
    week: { done: 2, goal: 7 },
    streak: 2,
    progressLabel: null,
    ...over,
  };
}

function today(items: Habit[], pending: Habit[] = []): HabitsToday {
  const due = items.filter((h) => h.today.due);
  const done = due.filter((h) => h.today.done).length;
  return {
    date: '2026-11-30',
    weekStart: '2026-11-30',
    items,
    pending,
    done,
    due: due.length,
    message: habitProgressMessage(done, due.length),
  };
}

describe('habitProgressMessage (o mesmo texto da API)', () => {
  it('cobre os quatro casos', () => {
    expect(habitProgressMessage(0, 0)).toBe('Nenhum hábito para hoje');
    expect(habitProgressMessage(0, 3)).toBe('Um toque marca o hábito como feito');
    expect(habitProgressMessage(2, 3)).toBe('Falta 1 para fechar o dia');
    expect(habitProgressMessage(1, 3)).toBe('Faltam 2 para fechar o dia');
    expect(habitProgressMessage(3, 3)).toBe('Dia fechado. Amanhã tem mais.');
  });
});

describe('applyHabitLog (marcar em um toque, antes da resposta)', () => {
  it('sim/não: marca feito, soma no contador, na semana e troca a frase', () => {
    const t = today([habit(), habit({ id: 'h2' })]);
    const next = applyHabitLog(t, 'h1', 1);
    expect(next.items[0]!.today).toMatchObject({ value: 1, done: true });
    expect(next.items[0]!.week.done).toBe(3);
    expect(next.done).toBe(1);
    expect(next.message).toBe('Falta 1 para fechar o dia');
    expect(next.items[1]).toBe(t.items[1]);
  });

  it('desmarcar volta tudo', () => {
    const t = today([habit({ today: { date: 'd', value: 1, done: true, due: true } })]);
    const next = applyHabitLog(t, 'h1', 0);
    expect(next.items[0]!.today.done).toBe(false);
    expect(next.items[0]!.week.done).toBe(1);
    expect(next.done).toBe(0);
  });

  it('número: feito só quando chega na meta', () => {
    const t = today([habit({ kind: 'COUNT', target: 8, unit: 'copos' })]);
    expect(applyHabitLog(t, 'h1', 3).items[0]!.today.done).toBe(false);
    expect(applyHabitLog(t, 'h1', 8).items[0]!.today.done).toBe(true);
  });

  it('a semana não passa da meta (3 vezes por semana)', () => {
    const t = today([habit({ frequency: 'TIMES_PER_WEEK', week: { done: 3, goal: 3 } })]);
    expect(applyHabitLog(t, 'h1', 1).items[0]!.week.done).toBe(3);
  });

  it('id que não está na lista não muda nada', () => {
    const t = today([habit()]);
    expect(applyHabitLog(t, 'outro', 1)).toBe(t);
  });
});

describe('replaceHabit e removeHabit', () => {
  it('a resposta da API substitui o otimista e recalcula o contador', () => {
    const t = today([habit(), habit({ id: 'h2' })]);
    const server = habit({ today: { date: 'd', value: 1, done: true, due: true } });
    const next = replaceHabit(t, server);
    expect(next.items[0]).toBe(server);
    expect(next.done).toBe(1);
  });

  it('o pendente aceito sai dos pendentes e entra na lista', () => {
    const pend = habit({ id: 'p1', status: 'PENDING' });
    const t = today([habit()], [pend]);
    const next = replaceHabit(t, { ...pend, status: 'ACTIVE' });
    expect(next.pending).toEqual([]);
    expect(next.items.map((h) => h.id)).toEqual(['h1', 'p1']);
    expect(next.due).toBe(2);
  });

  it('recusar ou apagar tira das duas listas', () => {
    const t = today([habit()], [habit({ id: 'p1', status: 'PENDING' })]);
    expect(removeHabit(t, 'p1').pending).toEqual([]);
    expect(removeHabit(t, 'h1').items).toEqual([]);
    expect(removeHabit(t, 'h1').due).toBe(0);
  });
});

describe('habitsCountLabel', () => {
  it('é "x de y"', () => {
    expect(habitsCountLabel({ done: 2, due: 5 })).toBe('2 de 5');
  });
});

describe('habitFormMode', () => {
  it('sem id é criar; com id é editar; com accept=1 é aceitar com ajuste', () => {
    expect(habitFormMode({})).toBe('create');
    expect(habitFormMode({ id: 'h1' })).toBe('edit');
    expect(habitFormMode({ id: 'h1', accept: '1' })).toBe('accept');
  });
});

describe('initialHabitInput', () => {
  const lib: LibraryHabit = {
    key: 'stretch',
    name: 'Alongar',
    emoji: '🧘',
    kind: 'DURATION',
    target: 10,
    unit: 'min',
    frequency: 'DAILY',
    weekdays: [],
    timesPerWeek: null,
    reminderMinute: 19 * 60,
  };

  it('da biblioteca, pelo `from`', () => {
    expect(initialHabitInput({ library: [lib], from: 'stretch' })).toMatchObject({
      name: 'Alongar',
      kind: 'DURATION',
      target: 10,
      reminderTime: '19:00',
      libraryKey: 'stretch',
    });
  });

  it('do zero, sem `from` ou com `from` desconhecido', () => {
    expect(initialHabitInput({ library: [lib] })).toEqual(EMPTY_HABIT);
    expect(initialHabitInput({ library: [lib], from: 'nada' })).toEqual(EMPTY_HABIT);
  });

  it('o hábito existente vence a biblioteca', () => {
    const h = habit({ name: 'Meu', reminder: { id: 'r', time: '07:30', enabled: true } });
    expect(initialHabitInput({ habit: h, library: [lib], from: 'stretch' })).toMatchObject({
      name: 'Meu',
      reminderTime: '07:30',
    });
  });
});

describe('parseTargetText (a meta é digitável)', () => {
  it('aceita só inteiro', () => {
    expect(parseTargetText('8')).toBe(8);
    expect(parseTargetText(' 12 ')).toBe(12);
    expect(parseTargetText('')).toBeNull();
    expect(parseTargetText('2,5')).toBeNull();
    expect(parseTargetText('abc')).toBeNull();
  });
});

describe('toggleWeekday', () => {
  it('liga e desliga, em ordem', () => {
    expect(toggleWeekday([5, 1], 3)).toEqual([1, 3, 5]);
    expect(toggleWeekday([1, 3, 5], 3)).toEqual([1, 5]);
  });
});

describe('withHabitKind', () => {
  it('duração vem em minutos, com meta padrão', () => {
    expect(withHabitKind(EMPTY_HABIT, 'DURATION')).toMatchObject({
      kind: 'DURATION',
      target: 10,
      unit: 'min',
    });
  });

  it('número começa com meta 1, sem unidade fixa', () => {
    expect(withHabitKind(EMPTY_HABIT, 'COUNT')).toMatchObject({ kind: 'COUNT', target: 1 });
  });

  it('a meta digitada fica ao trocar entre número e duração', () => {
    const c: HabitInput = { ...EMPTY_HABIT, kind: 'COUNT', target: 8, unit: 'copos' };
    expect(withHabitKind(c, 'DURATION')).toMatchObject({ target: 8, unit: 'min' });
  });
});

describe('stepReminder (de 5 em 5 minutos)', () => {
  it('anda a hora e os minutos', () => {
    expect(stepReminder('19:00', 1, 0)).toBe('20:00');
    expect(stepReminder('19:00', 0, -5)).toBe('19:55');
    expect(stepReminder('23:00', 1, 0)).toBe('00:00');
  });

  it('arredonda para o múltiplo de 5 ao mexer num horário quebrado', () => {
    expect(stepReminder('07:32', 0, 5)).toBe('07:35');
  });
});

describe('habitInputForSave', () => {
  it('limpa o que a escolha não usa', () => {
    const input: HabitInput = {
      name: '  Ler  ',
      emoji: ' ',
      kind: 'BOOLEAN',
      target: 8,
      unit: 'páginas',
      frequency: 'DAILY',
      weekdays: [1, 2],
      timesPerWeek: 3,
      reminderTime: null,
    };
    expect(habitInputForSave(input)).toEqual({
      name: 'Ler',
      emoji: null,
      kind: 'BOOLEAN',
      target: null,
      unit: null,
      frequency: 'DAILY',
      weekdays: [],
      timesPerWeek: null,
      reminderTime: null,
    });
  });

  it('mantém a unidade do número e a chave da biblioteca', () => {
    const input: HabitInput = {
      ...EMPTY_HABIT,
      name: 'Água',
      kind: 'COUNT',
      target: 8,
      unit: ' copos ',
      frequency: 'TIMES_PER_WEEK',
      timesPerWeek: 4,
      libraryKey: 'water',
    };
    expect(habitInputForSave(input)).toMatchObject({
      unit: 'copos',
      timesPerWeek: 4,
      weekdays: [],
      libraryKey: 'water',
    });
  });
});
