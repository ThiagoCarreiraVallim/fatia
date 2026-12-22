import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Goal } from '../goals';
import type { Achievement, ConsistencyDay, ConsistencyReport } from '../progress';
import type { PersonalRecordEntry, RecordsOverview } from '../workout';
import {
  achievementDetail,
  achievementTally,
  consistencyAreaRows,
  consistencyCells,
  consistencyWeeks,
  consistencyGridCaption,
  consistencyGridTitle,
  consistencyStats,
  consistencyTip,
  consistencyYearMonths,
  goalBadge,
  goalCreateInput,
  goalDeadlineIso,
  parseDayInput,
  goalProgress,
  goalSubtitle,
  goalTab,
  averagePace,
  cardioSummary,
  chartCardView,
  hasChartSeries,
  chartDestination,
  chartSelection,
  overviewRange,
  formatPace,
  linePath,
  newBestCount,
  clockTime,
  recordHighlight,
  stepSourceBadge,
  strengthRecordRows,
  trendPercent,
  strengthTrend,
  goalIconTone,
  logDayTitle,
} from '../progress-screens';

/** Telas de Progresso (#382): a mesma regra de apresentação na web e no app. */

function dia(date: string, count: number): ConsistencyDay {
  return { date, meal: count > 0, workout: count > 1, water: count > 2, steps: count > 3, count };
}

function datas(from: string, to: string): string[] {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00Z`);
  while (d.toISOString().slice(0, 10) <= to) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function report(
  parcial: Partial<ConsistencyReport> & { from: string; to: string },
): ConsistencyReport {
  const days = datas(parcial.from, parcial.to).map((d) => dia(d, 0));
  return {
    range: 'month',
    days,
    activeDays: 0,
    totalDays: days.length,
    streak: {
      periodos: 0,
      faltasUsadas: 0,
      faltasPermitidas: 0,
      periodoCorrenteEmAberto: false,
      janelaEsgotada: false,
    },
    record: 0,
    byArea: {
      meal: { days: 0, of: days.length },
      workout: { days: 0, of: null },
      water: { days: 0, of: null },
      steps: { days: 0, of: null },
    },
    ...parcial,
  };
}

describe('constância (Al-G12)', () => {
  // 2026-10-18 é domingo; 2026-11-16 é segunda.
  const mes = report({ from: '2026-10-18', to: '2026-11-16' });

  it('a grade começa na segunda e termina no domingo da semana de hoje', () => {
    const cells = consistencyCells(mes);

    expect(cells[0]).toMatchObject({ date: '2026-10-12', kind: 'outside' });
    expect(cells.find((c) => c.date === '2026-10-18')).toMatchObject({ kind: 'past', day: 18 });
    expect(cells.at(-1)).toMatchObject({ date: '2026-11-22', kind: 'future' });
    expect(cells.length % 7).toBe(0);
  });

  it('a cor é o número de áreas cumpridas no dia, de 0 a 4', () => {
    const r = { ...mes, days: mes.days.map((d, i) => (i === 3 ? dia(d.date, 4) : d)) };

    const cell = consistencyCells(r).find((c) => c.date === r.days[3].date);

    expect(cell?.level).toBe(4);
  });

  it('o ano vira 12 barras, uma por mês, terminando no mês de hoje', () => {
    const ano = report({ range: 'year', from: '2025-11-17', to: '2026-11-16' });
    ano.days = ano.days.map((d) =>
      d.date.startsWith('2026-09') && d.date <= '2026-09-20' ? dia(d.date, 1) : d,
    );

    const meses = consistencyYearMonths(ano);

    expect(meses).toHaveLength(12);
    expect(meses[0].label).toBe('d');
    expect(meses.at(-1)).toMatchObject({ label: 'n', current: true });
    expect(meses.find((m) => m.key === '2026-09')?.percent).toBe(67);
  });

  it('números do topo: dias ativos, dias seguidos e recorde', () => {
    const r = {
      ...mes,
      activeDays: 16,
      record: 21,
      streak: { ...mes.streak, periodos: 12 },
    };

    expect(consistencyStats(r)).toEqual([
      { value: '16/30', label: 'dias ativos', fire: false },
      { value: '12', label: 'dias seguidos', fire: true },
      { value: '21', label: 'recorde', fire: false },
    ]);
  });

  it('título e legenda da grade por período', () => {
    expect(consistencyGridTitle(mes)).toBe('Outubro e novembro');
    expect(consistencyGridCaption(mes)).toBe('18 out – 16 nov · cor = áreas cumpridas no dia');
    expect(consistencyGridTitle({ ...mes, range: 'quarter' })).toBe('Últimas 13 semanas');
    expect(consistencyGridCaption({ ...mes, range: 'year' })).toBe('% de dias ativos');
  });

  it('por área: dias na meta, com o treino contra a meta semanal', () => {
    const r = {
      ...mes,
      byArea: {
        meal: { days: 24, of: 30 },
        workout: { days: 12, of: 16 },
        water: { days: 18, of: 30 },
        steps: { days: 3, of: null },
      },
    };

    const rows = consistencyAreaRows(r);

    expect(rows.map((x) => x.label)).toEqual(['Alimentação', 'Treinos', 'Água', 'Passos']);
    expect(rows[1]).toMatchObject({ text: '12/16', percent: 75 });
    expect(rows[3]).toMatchObject({ text: 'sem meta', percent: 0 });
  });

  it('a dica aponta os dias mais fortes, sem culpa', () => {
    // Segundas e quartas ativas; sábados nunca.
    const r = {
      ...mes,
      days: mes.days.map((d) => {
        const wd = new Date(`${d.date}T12:00:00Z`).getUTCDay();
        return wd === 1 || wd === 3
          ? dia(d.date, 2)
          : wd === 6
            ? dia(d.date, 0)
            : d.date.endsWith('5')
              ? dia(d.date, 1)
              : d;
      }),
    };

    const tip = consistencyTip(r);

    expect(tip).toMatch(/^Seg e qua são seus dias mais fortes\./);
    expect(tip).not.toMatch(/falh|perdeu|culpa/i);
  });

  it('no trimestre a dica olha as últimas 4 semanas; no ano, o melhor mês', () => {
    const tri = report({ range: 'quarter', from: '2026-08-19', to: '2026-11-16' });
    tri.days = tri.days.map((d, i) =>
      i >= tri.days.length - 28 && i % 2 === 0 ? dia(d.date, 1) : d,
    );
    expect(consistencyTip(tri)).toBe('Subiu nas últimas 4 semanas.');

    const ano = report({ range: 'year', from: '2025-11-17', to: '2026-11-16' });
    ano.days = ano.days.map((d) =>
      d.date.startsWith('2026-09') && d.date <= '2026-09-20' ? dia(d.date, 1) : d,
    );
    expect(consistencyTip(ano)).toBe('Seu melhor mês foi setembro, com 67% de dias ativos.');
  });

  it('sem nenhum dia ativo, a dica explica a regra em vez de cobrar', () => {
    expect(consistencyTip(mes)).toBe(
      'Um registro já conta o dia: refeição, treino, água ou passos.',
    );
  });
});

describe('conquistas (Al-G11)', () => {
  const base: Achievement = {
    key: 'first_workout',
    title: 'Primeiro treino',
    description: '',
    condition: 'Conclua um treino',
    unlockedAt: null,
    context: null,
    progress: null,
  };

  beforeEach(() => vi.stubEnv('TZ', 'America/Sao_Paulo'));
  afterEach(() => vi.unstubAllEnvs());

  it('desbloqueada: data e contexto ("29 set · Push")', () => {
    const a = { ...base, unlockedAt: '2026-09-29T21:00:00.000Z', context: { planName: 'Push' } };

    expect(achievementDetail(a)).toEqual({ unlocked: true, text: 'Desbloqueada em 29 set · Push' });
  });

  it('bloqueada de contagem: quanto falta', () => {
    const a = { ...base, key: 'workouts_100', progress: { current: 42, target: 100 } };

    expect(achievementDetail(a)).toEqual({ unlocked: false, text: 'Bloqueada · faltam 58' });
  });

  it('contagem já cumprida, mas ainda não gravada: nunca "faltam 0"', () => {
    const a = { ...base, key: 'workouts_100', progress: { current: 100, target: 100 } };

    expect(achievementDetail(a)).toEqual({ unlocked: true, text: 'Desbloqueada agora' });
    expect(achievementTally([a, base])).toEqual({ got: 1, total: 2 });
  });

  it('bloqueada sem contagem: a condição', () => {
    const a = {
      ...base,
      key: 'challenge_podium',
      condition: 'Fique entre os 3 primeiros de um desafio',
    };

    expect(achievementDetail(a).text).toBe('Bloqueada · fique entre os 3 primeiros de um desafio');
  });

  it('o primeiro recorde conta o exercício e a carga', () => {
    const a = {
      ...base,
      key: 'first_pr',
      unlockedAt: '2026-10-31T15:00:00.000Z',
      context: { exerciseName: 'Stiff', weightKg: 40 },
    };

    expect(achievementDetail(a).text).toBe('Desbloqueada em 31 out · Stiff 40 kg');
  });

  it('a contagem é N de 10', () => {
    const lista = Array.from({ length: 10 }, (_, i) => ({
      ...base,
      key: `k${i}`,
      unlockedAt: i < 7 ? '2026-10-01T12:00:00.000Z' : null,
    }));

    expect(achievementTally(lista)).toEqual({ got: 7, total: 10 });
  });
});

describe('recordes (Al-G5)', () => {
  const rec = (p: Partial<PersonalRecordEntry>): PersonalRecordEntry => ({
    exerciseId: 1,
    exerciseName: 'Agachamento livre',
    muscleGroup: 'pernas',
    type: 'strength',
    maxWeightKg: 75,
    repsAtMax: 11,
    estimated1RM: 102.5,
    maxDistanceMeters: null,
    bestDurationSeconds: null,
    achievedAt: '2026-10-30T12:00:00.000Z',
    lastPerformedAt: '2026-10-30T12:00:00.000Z',
    totalSets: 20,
    monthEvolution: { startE1RM: 89, endE1RM: 102.5, percent: 15.2 },
    ...p,
  });

  it('o destaque em % de 1RM estimado, com a barra do começo ao fim', () => {
    const overview: RecordsOverview = { records: [rec({})], highlight: rec({}) };

    expect(recordHighlight(overview, 'KG')).toEqual({
      title: 'Agachamento livre',
      percent: '+15%',
      scale: '1RM 89 → 103 kg',
      barPercent: 87,
    });
  });

  it('sem destaque, nada', () => {
    expect(recordHighlight({ records: [], highlight: null }, 'KG')).toBeNull();
  });

  it('lista só de força, filtrada por grupo e da maior carga para a menor', () => {
    const overview: RecordsOverview = {
      records: [
        rec({
          exerciseId: 1,
          exerciseName: 'Rosca direta',
          muscleGroup: 'braço',
          maxWeightKg: 22.5,
          repsAtMax: 10,
          estimated1RM: 30,
        }),
        rec({
          exerciseId: 2,
          exerciseName: 'Leg press 45°',
          maxWeightKg: 152,
          repsAtMax: 10,
          estimated1RM: 203,
        }),
        rec({ exerciseId: 3, exerciseName: 'Esteira', type: 'cardio', muscleGroup: 'cardio' }),
      ],
      highlight: null,
    };

    expect(strengthRecordRows(overview, 'all', 'KG').map((r) => r.title)).toEqual([
      'Leg press 45°',
      'Rosca direta',
    ]);
    expect(strengthRecordRows(overview, 'braço', 'KG')).toEqual([
      {
        id: 1,
        title: 'Rosca direta',
        subtitle: '10 reps · 1RM ~30 · 30 out',
        value: '22,5',
        unit: 'kg',
      },
    ]);
  });
});

describe('metas pessoais (Al-G9, Al-G10)', () => {
  const goal = (p: Partial<Goal>): Goal => ({
    id: 'g',
    userId: 'u',
    kind: 'weight',
    title: 'Chegar a 68 kg',
    description: null,
    startValue: 75,
    targetValue: 68,
    unit: 'kg',
    lastReportedValue: null,
    deadline: '2026-12-31T23:59:59.000-03:00',
    status: 'active',
    createdAt: '2026-10-01T12:00:00.000Z',
    completedAt: null,
    currentValue: 70.2,
    progressPercent: 69,
    ...p,
  });

  beforeEach(() => vi.stubEnv('TZ', 'America/Sao_Paulo'));
  afterEach(() => vi.unstubAllEnvs());

  it('vencida fica nas ativas, com o selo "prazo passou"', () => {
    const g = goal({ status: 'expired' });

    expect(goalTab(g)).toBe('active');
    expect(goalBadge(g)).toEqual({ label: 'prazo passou', tone: 'warn' });
    expect(goalTab(goal({ status: 'archived' }))).toBe('archived');
  });

  it('linha de baixo de cada tipo, como na prancha', () => {
    expect(goalSubtitle(goal({}))).toBe('70,2 kg · alvo 68 · até 31 dez');
    expect(
      goalSubtitle(
        goal({
          kind: 'workout_frequency',
          unit: 'treinos',
          currentValue: 3,
          targetValue: 4,
          deadline: null,
        }),
      ),
    ).toBe('3,0 de 4 · sem prazo');
    expect(
      goalSubtitle(
        goal({
          kind: 'step_count',
          unit: 'passos',
          currentValue: 8884,
          targetValue: 10000,
          status: 'expired',
          deadline: '2026-10-31T23:59:59.000-03:00',
        }),
      ),
    ).toBe('média 8.884 · prazo era 31 out');
    expect(
      goalSubtitle(
        goal({
          kind: 'body_fat',
          unit: '%',
          currentValue: 22,
          status: 'completed',
          completedAt: '2026-10-12T15:00:00.000Z',
        }),
      ),
    ).toBe('22% · concluída em 12 out');
  });

  it('concluída é 100%; sem valor, 0', () => {
    expect(goalProgress(goal({ status: 'completed', progressPercent: 80 }))).toBe(100);
    expect(goalProgress(goal({ progressPercent: null }))).toBe(0);
  });

  it('o prazo é o fim do dia escolhido, no fuso de quem cria', () => {
    expect(goalDeadlineIso('2026-12-31')).toBe('2027-01-01T02:59:59.000Z');
  });

  it('"Outra" leva a unidade que a pessoa escreveu; os outros tipos ignoram', () => {
    expect(
      goalCreateInput({
        kind: 'custom',
        title: 'Ler',
        target: 12,
        deadline: null,
        unit: ' livros ',
      }).unit,
    ).toBe('livros');
    expect(
      goalCreateInput({ kind: 'custom', title: 'Ler', target: 12, deadline: null, unit: '' }).unit,
    ).toBe('vezes');
    expect(
      goalCreateInput({ kind: 'weight', title: 'x', target: 68, deadline: null, unit: 'lb' }).unit,
    ).toBe('kg');
  });

  it('monta a meta com a unidade do tipo', () => {
    expect(
      goalCreateInput({ kind: 'step_count', title: '', target: 10000, deadline: null }),
    ).toEqual({
      kind: 'step_count',
      title: '10 mil passos por dia',
      targetValue: 10000,
      unit: 'passos',
    });
    expect(
      goalCreateInput({
        kind: 'weight',
        title: 'Chegar a 68 kg',
        target: 68,
        deadline: '2026-12-31',
      }),
    ).toMatchObject({ unit: 'kg', deadline: '2027-01-01T02:59:59.000Z' });
  });
});

describe('gráficos', () => {
  it('força do G1: volume por sessão, para a semana corrente pela metade não derrubar a %', () => {
    // A semana de hoje só tem 1 treino: o total cai, a sessão não.
    const weeks = [
      { weekStart: '2026-10-19', totalVolumeKg: 18000, sessionCount: 4 },
      { weekStart: '2026-10-26', totalVolumeKg: 0, sessionCount: 0 },
      { weekStart: '2026-11-16', totalVolumeKg: 4680, sessionCount: 1 },
    ];

    expect(strengthTrend(weeks)).toEqual({ values: [4500, 4680], percent: 4 });
    expect(strengthTrend([])).toEqual({ values: [], percent: null });
  });

  it('variação em % do primeiro para o último', () => {
    expect(trendPercent([100, 90, 104])).toBe(4);
    expect(trendPercent([5])).toBeNull();
    expect(trendPercent([0, 10])).toBeNull();
  });

  it('linha cabe na caixa e sobe quando o valor sobe', () => {
    const d = linePath([1, 2, 3], 90, 22);

    expect(d.startsWith('M0 ')).toBe(true);
    expect(d).toContain('90 ');
    // O último ponto (maior) fica no alto da caixa (y pequeno).
    expect(Number(d.trim().split(' ').at(-1))).toBeLessThan(5);
  });
});

describe('resumos dos gráficos', () => {
  it('recordes no período: sessões que passaram a melhor marca até então', () => {
    expect(newBestCount([50, 52, 51, 55, 55])).toBe(2);
  });

  it('cardio: sessão com bike sem distância não puxa o ritmo médio', () => {
    const c = {
      exercise: null,
      metric: 'duration',
      bestSession: null,
      points: [
        // 30 min de esteira em 4 km (7:30/km) + 20 min de bike sem distância.
        {
          sessionDate: '2026-11-01',
          sessionId: 'a',
          durationSeconds: 3000,
          distanceMeters: 4000,
          paceSecondsPerKm: 450,
          kcalBurned: null,
          value: 3000,
        },
      ],
    };

    expect(formatPace(averagePace(c))).toBe('7:30');
  });

  it('cardio: ritmo médio pela soma de tempo e distância, e a maior distância', () => {
    const c = {
      exercise: null,
      metric: 'duration',
      bestSession: null,
      points: [
        {
          sessionDate: '2026-11-01',
          sessionId: 'a',
          durationSeconds: 1800,
          distanceMeters: 4000,
          paceSecondsPerKm: 450,
          kcalBurned: null,
          value: 1800,
        },
        {
          sessionDate: '2026-11-03',
          sessionId: 'b',
          durationSeconds: 1200,
          distanceMeters: null,
          paceSecondsPerKm: null,
          kcalBurned: null,
          value: 1200,
        },
        {
          sessionDate: '2026-11-05',
          sessionId: 'c',
          durationSeconds: 2640,
          distanceMeters: 6000,
          paceSecondsPerKm: 440,
          kcalBurned: null,
          value: 2640,
        },
      ],
    };

    expect(formatPace(averagePace(c))).toBe('7:24');
    expect(cardioSummary(c)).toEqual([
      { label: 'sessões', value: '3' },
      { label: 'média', value: '7:24 /km' },
      { label: 'maior distância', value: '6,0 km' },
    ]);
  });
});

describe('origem do registro (Al-G7)', () => {
  it('manual é mudo e editável; o que vem do celular é verde e só se vê', () => {
    expect(stepSourceBadge('MANUAL')).toEqual({ label: 'manual', tone: 'mute', manual: true });
    expect(stepSourceBadge('APPLE_HEALTH')).toEqual({
      label: 'Apple Saúde',
      tone: 'ok',
      manual: false,
    });
    expect(stepSourceBadge('HEALTH_CONNECT')).toEqual({
      label: 'Health Connect',
      tone: 'ok',
      manual: false,
    });
    expect(stepSourceBadge('WEBHOOK').manual).toBe(false);
  });
});

describe('hora do registro', () => {
  beforeEach(() => vi.stubEnv('TZ', 'America/Sao_Paulo'));
  afterEach(() => vi.unstubAllEnvs());

  it('HH:MM no fuso de quem olha; vazio sem data', () => {
    expect(clockTime('2026-05-19T11:05:00.000Z')).toBe('08:05');
    expect(clockTime(null)).toBe('');
  });
});

describe('cartão do gráfico (Al-G6)', () => {
  it('peso: valor atual, variação e a linha', () => {
    const v = chartCardView(
      'weight',
      {
        weight: {
          points: [
            { date: '2026-10-20', weightKg: 71 },
            { date: '2026-11-15', weightKg: 70.2 },
          ],
          weeklyAverages: [],
          totalDeltaKg: -0.8,
          currentWeightKg: 70.2,
          latest: null,
          previous: null,
          deltaSinceLastKg: null,
        },
      },
      { loadUnit: 'KG', metric: 'max_weight' },
    );

    expect(v.deltaTone).toBe('mute');
    expect(v).toMatchObject({
      label: 'Peso',
      big: '70,2 kg',
      delta: '−0,8 kg',
      bars: null,
      line: [71, 70.2],
    });
  });

  it('passos: média por dia e 12 barras', () => {
    const points = Array.from({ length: 24 }, (_, i) => ({
      date: `d${i}`,
      steps: 1000,
      goalReached: null,
    }));
    const v = chartCardView(
      'steps',
      {
        steps: {
          points,
          weeklyAverages: [
            { weekStart: 'a', avgSteps: 8000 },
            { weekStart: 'b', avgSteps: 10000 },
          ],
          totalSteps: 24000,
          averageDaily: 8884,
          bestDay: null,
          goalTarget: null,
          daysWithGoalReached: 0,
        },
      },
      { loadUnit: 'KG', metric: 'max_weight' },
    );

    expect(v).toMatchObject({ big: '8.884', delta: '+25%', deltaTone: 'ok', line: null });
    expect(v.bars).toHaveLength(12);
  });

  it('força em libras quando a pessoa usa libras', () => {
    const v = chartCardView(
      'strength',
      {
        strength: {
          exercise: { id: 1, name: 'Supino' },
          metric: 'max_weight',
          points: [],
          startValue: 80,
          currentValue: 100,
          deltaPercent: 25,
        },
      },
      { loadUnit: 'LB', metric: 'max_weight' },
    );

    expect(v).toMatchObject({ label: 'Carga máx', big: '220,5 lb', delta: '+25%' });
  });

  it('sem dado ainda: travessão, sem variação', () => {
    expect(chartCardView('cardio', {}, { loadUnit: 'KG', metric: 'max_weight' })).toMatchObject({
      big: '—',
      delta: null,
    });
  });
});

describe('data digitada (prazo no app, sem calendário nativo)', () => {
  it('DD/MM/AAAA vira YYYY-MM-DD; data que não existe, null', () => {
    expect(parseDayInput('20/12/2026')).toBe('2026-12-20');
    expect(parseDayInput(' 5/1/2027 ')).toBe('2027-01-05');
    expect(parseDayInput('31/02/2027')).toBeNull();
    expect(parseDayInput('2026-12-20')).toBeNull();
    expect(parseDayInput('')).toBeNull();
  });
});

describe('metas: ícone', () => {
  it('passos usa o tom dos passos; o resto, o verde (Al-G9)', () => {
    expect(goalIconTone('step_count')).toBe('steps');
    expect(goalIconTone('weight')).toBe('lime');
    expect(goalIconTone('workout_frequency')).toBe('lime');
    expect(goalIconTone('custom')).toBe('lime');
  });
});

describe('registrar peso: o dia (Al-G7)', () => {
  it('"Hoje · 4 nov", "Ontem · 3 nov" e o dia da semana nos outros', () => {
    expect(logDayTitle('2026-11-04', '2026-11-04')).toBe('Hoje · 4 nov');
    expect(logDayTitle('2026-11-03', '2026-11-04')).toBe('Ontem · 3 nov');
    expect(logDayTitle('2026-10-30', '2026-11-04')).toBe('Sex · 30 out');
  });
});

describe('Continuidade entre Progresso e Gráficos', () => {
  it('mantém o período e abre a medida que foi tocada', () => {
    for (const days of ['30', '90', '365']) {
      for (const kind of ['weight', 'steps', 'strength', 'cardio'] as const) {
        const url = new URL(chartDestination(kind, days), 'https://example.test');
        expect(url.pathname).toBe('/progress/charts');
        expect(chartSelection(url.searchParams.get('kind'), url.searchParams.get('days'))).toEqual({
          kind,
          range: days,
        });
      }
    }
  });
  it('valida links diretos e restringe os períodos de cada tela', () => {
    expect(chartSelection('steps', '14')).toEqual({ kind: 'steps', range: '14' });
    expect(chartSelection('cardio', '180')).toEqual({ kind: 'cardio', range: '180' });
    expect(chartSelection('unknown', '9999')).toEqual({ kind: 'weight', range: '30' });
    expect(chartSelection(undefined, undefined)).toEqual({ kind: 'weight', range: '30' });
    expect(overviewRange('180')).toBe('30');
    expect(overviewRange('365')).toBe('365');
  });
});

it('exibe o eixo a partir de uma barra ou dois pontos reais', () => {
  expect(hasChartSeries({ bars: null, line: [] })).toBe(false);
  expect(hasChartSeries({ bars: null, line: [70] })).toBe(false);
  expect(hasChartSeries({ bars: null, line: [70, 70] })).toBe(true);
  expect(hasChartSeries({ bars: [], line: null })).toBe(false);
  expect(hasChartSeries({ bars: [0], line: null })).toBe(true);
});

it('descreve por semana apenas as datas do período, inclusive dias com zero', () => {
  const weeks = consistencyWeeks(report({ from: '2026-11-01', to: '2026-11-03' }));
  expect(weeks.map((w) => w.cells.length)).toEqual([7, 7]);
  expect(weeks[0]?.label).toMatch(/^1 nov: 0 de 4$/);
  expect(weeks[1]?.label).toMatch(/^2 nov: 0 de 4, 3 nov: 0 de 4$/);
});
