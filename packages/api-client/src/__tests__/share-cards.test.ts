import { describe, expect, it, vi } from 'vitest';
import {
  SHARE_CARDS,
  availableShareCards,
  bodyToggleCaption,
  buildShareCardSvg,
  cardDuration,
  cardInt,
  cardLiters,
  cardVolume,
  ellipsize,
  fetchShareCardData,
  kgDelta,
  recordsInWeek,
  shareCardHref,
  shareSignature,
  stepShareCard,
  titleLines,
  type ShareCardData,
  type ShareCardFonts,
  type ShareCardKind,
  type ShareCardOptions,
} from '../share-cards';
import { navBarMode } from '../navigation';
import type { TodaySummary } from '../progress';
import type { WeekSummary } from '../week';
import type { WorkoutSessionSummary } from '../workout';

const FONTS: ShareCardFonts = {
  display: 'Sora',
  body: { 600: 'Manrope', 700: 'Manrope', 800: 'Manrope' },
  weights: true,
};

const days = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-11-${String(23 + i).padStart(2, '0')}`,
  active: i !== 3,
  future: false,
  meal: true,
  workout: i % 2 === 0,
  water: true,
  steps: false,
  habit: false,
  visit: false,
}));

const week: WeekSummary = {
  weekStart: '2026-11-23',
  weekEnd: '2026-11-29',
  isCurrent: false,
  streak: 12,
  activeDays: 6,
  totalDays: 7,
  days,
  previous: {
    weekStart: '2026-11-16',
    weekEnd: '2026-11-22',
    activeDays: 4,
    workouts: 3,
    habitsDone: 0,
    daysOnTrack: 2,
  },
  habits: { done: 0, goal: 0, items: [] },
  visits: { count: 0 },
  summary: '',
  nutrition: {
    avgKcal: 1950,
    avgProteinG: 132,
    daysOnTrack: 5,
    kcalRange: { min: 1800, max: 2200 },
    byDay: days.map((d, i) => ({ date: d.date, kcal: 1900 + i * 60 })),
    mealsLogged: 26,
    topFood: 'Omelete de claras com atum & <queijo>',
  },
  water: { avgDailyMl: 2300 },
  workouts: {
    completed: 2,
    target: 4,
    sessions: [
      {
        date: '2026-11-23',
        planName: 'Pull',
        volumeKg: 6200,
        durationSeconds: 3000,
        cardioOnly: false,
      },
      { date: '2026-11-25', planName: null, volumeKg: 0, durationSeconds: 1800, cardioOnly: true },
    ],
  },
  cardio: { sessionCount: 1, totalDurationSeconds: 1800, totalDistanceMeters: 5000 },
  steps: { totalSteps: 0, avgDaily: 0, daysWithGoalReached: 0, target: null },
  weight: { startKg: 80, currentKg: 79.4, deltaKg: -0.6 },
};

const today = {
  date: '2026-11-23',
  nutrition: {
    consumed: { kcal: 1934, proteinG: 132, carbsG: 210, fatG: 58 },
    goals: {
      kcalMin: 1800,
      kcalMax: 2200,
      proteinMinG: 120,
      proteinMaxG: 140,
      carbsMinG: 200,
      carbsMaxG: 250,
      fatMinG: 50,
      fatMaxG: 75,
      dailyStepsTarget: 8000,
    },
    mealsLogged: 4,
    onTrack: true,
  },
  water: { todayMl: 2600, targetMl: 2500, goalReached: true, logged: true },
  steps: { today: 9120, target: 8000, goalReached: true, logged: true },
  weight: {
    latest: { weightKg: 79.4, loggedAt: '2026-11-23' },
    loggedToday: true,
    change30dKg: -2,
  },
  dailyGoals: {
    met: 2,
    total: 3,
    items: [
      {
        key: 'kcal',
        label: 'Calorias',
        unit: 'kcal',
        current: 1,
        min: 1,
        max: 2,
        met: true,
        percent: 100,
      },
      {
        key: 'protein',
        label: 'Proteína',
        unit: 'g',
        current: 1,
        min: 1,
        max: 2,
        met: true,
        percent: 100,
      },
      {
        key: 'steps',
        label: 'Passos',
        unit: '',
        current: 1,
        min: 1,
        max: 2,
        met: false,
        percent: 50,
      },
    ],
  },
} as unknown as TodaySummary;

const workout = {
  sessionId: 's1',
  planId: 'p1',
  planName: 'Push',
  startedAt: '2026-11-23T21:00:00Z',
  completedAt: '2026-11-23T21:52:00Z',
  durationMinutes: 52,
  sets: 19,
  volumeKg: 6200,
  feeling: 2,
  notes: null,
  overallFeeling: null,
  comparison: null,
  records: [
    {
      exerciseId: 1,
      exerciseName: 'Supino reto com barra',
      weightKg: 52.5,
      reps: 10,
      distanceMeters: null,
      durationSeconds: null,
    },
  ],
  muscles: {
    groups: [
      { group: 'peito', sets: 7 },
      { group: 'ombro', sets: 6 },
    ],
    primary: [],
    secondary: [],
  },
  exercises: [],
  checkin: null,
  questions: null,
} as unknown as WorkoutSessionSummary;

const data: ShareCardData = { today, week, workout, weekRecords: 3 };
const off: ShareCardOptions = { showBody: false, signature: null };
const build = (kind: ShareCardKind, d: ShareCardData = data, o = off) =>
  buildShareCardSvg(kind, d, o, FONTS)!;

describe('cards do Instagram (#392)', () => {
  it('os 5 modelos, na ordem da Al-S6', () => {
    expect(SHARE_CARDS.map((c) => c.kind)).toEqual([
      'week',
      'week_workout',
      'week_nutrition',
      'day',
      'workout',
    ]);
  });

  it.each(SHARE_CARDS.map((c) => c.kind))('%s sai em 1080×1920 com a marca do Fatia', (kind) => {
    const svg = build(kind);
    expect(svg).toMatch(/^<svg [^>]*width="1080" height="1920" viewBox="0 0 360 640"/);
    expect(svg).toContain('>fatia</text>');
    expect(svg).toContain('>fat.ia.br</text>');
    expect(svg).toContain('>feito no Fatia</text>');
  });

  it('sem os dados do modelo, não há card', () => {
    expect(buildShareCardSvg('workout', { week }, off, FONTS)).toBeNull();
    expect(buildShareCardSvg('day', { week }, off, FONTS)).toBeNull();
    expect(buildShareCardSvg('week', {}, off, FONTS)).toBeNull();
  });

  describe('peso e medidas', () => {
    it('desligado (o padrão), nenhum card leva peso', () => {
      for (const c of SHARE_CARDS) {
        const svg = build(c.kind);
        expect(svg).not.toContain('0,6 kg');
        expect(svg).not.toContain('79,4');
        expect(svg).not.toMatch(/>Corpo</i);
      }
    });

    it('ligado, a semana completa mostra a variação da semana', () => {
      const svg = build('week', data, { showBody: true, signature: null });
      expect(svg).toContain('>CORPO</text>');
      expect(svg).toContain('−0,6 kg');
    });

    it('ligado mas sem peso na semana, o quadro do corpo não aparece', () => {
      const semPeso = { ...week, weight: { startKg: null, currentKg: null, deltaKg: null } };
      const svg = build('week', { week: semPeso }, { showBody: true, signature: null });
      expect(svg).not.toContain('CORPO');
    });

    it('o texto da chave segue o card e a escolha', () => {
      expect(bodyToggleCaption('week', false, week)).toBe('o card esconde peso e medidas');
      expect(bodyToggleCaption('week', true, week)).toBe('aparece “−0,6 kg” no card');
      expect(bodyToggleCaption('day', true, week)).toBe('este card não leva peso nem medidas');
    });
  });

  it('o nome é escolha da pessoa: nada, apelido ou nome', () => {
    const me = { name: 'Ana Souza', nickname: 'Aninha' };
    expect(shareSignature('none', me)).toBeNull();
    expect(shareSignature('nickname', me)).toBe('Aninha');
    expect(shareSignature('name', me)).toBe('Ana Souza');
    expect(shareSignature('nickname', { name: 'Ana', nickname: null })).toBeNull();
    expect(build('day', data, { showBody: false, signature: 'Aninha' })).toContain(
      '>Aninha</text>',
    );
    expect(build('day')).not.toContain('Aninha');
  });

  it('escapa o texto da pessoa e corta o que não cabe', () => {
    const svg = build('week_nutrition');
    expect(svg).not.toContain('<queijo>');
    expect(svg).toContain('&amp;');
    const long = { ...workout, planName: 'Treino de pernas com foco em posterior e glúteo' };
    expect(build('workout', { workout: long })).toContain('…');
    expect(titleLines('Push')).toEqual({ lines: ['Push'], size: 96 });
    expect(titleLines('Treino de pernas posterior').lines).toHaveLength(2);
  });

  it('Meu dia: kcal, faixa, macros, treino, água, passos e metas', () => {
    const svg = build('day');
    expect(svg).toContain('>1.934</text>');
    expect(svg).toContain('kcal · dentro da faixa de 1.800–2.200');
    expect(svg).toContain('>132 g</text>');
    expect(svg).toContain('>Pull</text>');
    expect(svg).toContain('50 min · 6,2 t');
    expect(svg).toContain('>2,6 L</text>');
    expect(svg).toContain('>9.120</text>');
    expect(svg).toContain('METAS DO DIA · 2 DE 3');
    expect(svg).toContain('✓ Calorias');
  });

  it('Treino concluído: nome, números, recorde, grupos e como foi', () => {
    const svg = build('workout');
    expect(svg).toContain('>Push</text>');
    expect(svg).toContain('>52′</text>');
    expect(svg).toContain('>19</text>');
    expect(svg).toContain('1 RECORDE NOVO');
    expect(svg).toContain('52,5 kg × 10');
    expect(svg).toContain('>Peito</text>');
    expect(svg).toContain('como foi: 🙂 firme');
  });

  it('Semana de treino: treinos, tipo por dia, tempo, volume e recordes', () => {
    const svg = build('week_workout');
    expect(svg).toContain('>treinos</text>');
    expect(svg).toContain('>Pull</text>');
    expect(svg).toContain('>Cardio</text>');
    expect(svg).toContain('>1h20</text>');
    expect(svg).toContain('>6,2 t</text>');
    expect(svg).toContain('>3</text>');
  });

  it('Semana de nutrição: dias na faixa, faixa, proteína, água, refeições', () => {
    const svg = build('week_nutrition');
    expect(svg).toContain('5<tspan');
    expect(svg).toContain('faixa 1.800–2.200 kcal');
    expect(svg).toContain('>2,3 L</text>');
    expect(svg).toContain('>26</text>');
  });

  it('números no jeito do card', () => {
    expect(cardInt(9120)).toBe('9.120');
    expect(cardVolume(8100)).toBe('8,1 t');
    expect(cardVolume(650)).toBe('650 kg');
    expect(cardVolume(0)).toBe('—');
    expect(cardLiters(2000)).toBe('2 L');
    expect(cardDuration(3000)).toBe('50 min');
    expect(cardDuration(12780)).toBe('3h33');
    expect(kgDelta(-0.6)).toBe('−0,6 kg');
    expect(kgDelta(1.24)).toBe('+1,2 kg');
    expect(ellipsize('curto', 300, 12)).toBe('curto');
  });

  it('navegação e rota da tela', () => {
    const kinds = availableShareCards({ hasWorkout: false });
    expect(kinds).not.toContain('workout');
    expect(stepShareCard(kinds, 'week', -1)).toBe('day');
    expect(stepShareCard(kinds, 'day', 1)).toBe('week');
    expect(shareCardHref('workout', { session: 's1' })).toBe('/share?card=workout&session=s1');
    // Sem a barra flutuante: os botões do fim ficam livres.
    expect(navBarMode('/share')).toBe('hidden');
  });

  it('busca os dados só pelas rotas da própria conta; sem sessão, usa o último treino concluído', async () => {
    const summary = vi.fn(async () => workout);
    const got = await fetchShareCardData(
      {
        today: async () => today,
        week: async () => week,
        lastSessions: async () => [
          { id: 'aberta', completedAt: null },
          { id: 's1', completedAt: '2026-11-23T21:52:00Z' },
        ],
        summary,
        records: async () => [{ achievedAt: '2026-11-24T10:00:00Z' }],
      },
      {},
    );
    expect(summary).toHaveBeenCalledWith('s1');
    expect(got.workout?.sessionId).toBe('s1');
    expect(got.weekRecords).toBe(1);
  });

  it('treino ainda aberto não vira card', async () => {
    const got = await fetchShareCardData(
      {
        today: async () => today,
        week: async () => week,
        lastSessions: async () => [],
        summary: async () => ({ ...workout, completedAt: null }),
        records: async () => [],
      },
      { session: 's1' },
    );
    expect(got.workout).toBeNull();
  });

  it('"Meu dia" aberto de uma semana passada (?date=) usa o treino de hoje (review #510)', async () => {
    // Hoje (today.date) tem treino na semana atual; a tela pediu a semana passada.
    const todayDate = data.today!.date;
    const currentWeek = {
      ...week,
      workouts: {
        ...week.workouts,
        sessions: [
          {
            date: todayDate,
            planName: 'Legs',
            volumeKg: 5000,
            durationSeconds: 3000,
            cardioOnly: false,
          },
        ],
      },
    } as WeekSummary;
    const pastWeek = {
      ...week,
      weekStart: '2026-11-16',
      weekEnd: '2026-11-22',
      workouts: { ...week.workouts, sessions: [] },
    } as WeekSummary;
    const api = {
      today: async () => data.today!,
      week: async (d?: string) => (d ? pastWeek : currentWeek),
      lastSessions: async () => [],
      summary: async () => {
        throw new Error('x');
      },
      records: async () => [],
    };
    const d = await fetchShareCardData(api, { date: '2026-11-16' });
    const svg = buildShareCardSvg('day', d, { showBody: false, signature: null }, FONTS)!;
    expect(svg).toContain('Legs');
    expect(svg).not.toContain('Descanso');
  });

  it('recordes da semana pelo dia em que foram batidos', () => {
    const r = [
      { achievedAt: '2026-11-24T10:00:00Z' },
      { achievedAt: '2026-11-10T10:00:00Z' },
      { achievedAt: null },
    ];
    expect(recordsInWeek(r, week)).toBe(1);
  });
});
