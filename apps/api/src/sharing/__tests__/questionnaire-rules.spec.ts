import { BadRequestException } from '@nestjs/common';
import {
  answeredCount,
  buildSnapshot,
  cleanAnswers,
  dueAtFrom,
  hasAlert,
  nextOccurrence,
  normalizeQuestions,
  readSnapshot,
  QUESTIONNAIRE_LIMITS,
} from '../questionnaire-rules';
import { QUESTIONNAIRE_TEMPLATES, templateByKey } from '../questionnaire-templates';

const snap = buildSnapshot([
  {
    id: 'q1',
    type: 'SCALE',
    text: 'Como foi o mês?',
    required: true,
    minLabel: 'muito mal',
    maxLabel: 'muito bem',
  },
  { id: 'q2', type: 'YES_NO', text: 'Sentiu dor?', required: false, alertOnYes: true },
  { id: 'q3', type: 'CHOICE', text: 'O que funcionou?', options: ['Treino', 'Sono'] },
  { id: 'q4', type: 'NUMBER', text: 'Treinos por semana', unit: 'treinos' },
  { id: 'q5', type: 'TEXT', text: 'Algo mais?' },
]);

describe('questionário: as perguntas que a equipe monta (#391, Pn-29)', () => {
  it('limpa espaços, põe os padrões e guarda a ordem', () => {
    const out = normalizeQuestions([
      { type: 'TEXT', text: '  Algo mais?  ' },
      {
        type: 'CHOICE',
        text: 'Objetivo',
        options: [' Emagrecer ', 'Ganhar massa'],
        required: true,
      },
    ]);
    expect(out).toEqual([
      expect.objectContaining({
        position: 0,
        type: 'TEXT',
        text: 'Algo mais?',
        required: false,
        options: [],
      }),
      expect.objectContaining({
        position: 1,
        type: 'CHOICE',
        options: ['Emagrecer', 'Ganhar massa'],
        required: true,
      }),
    ]);
  });

  it('recusa questionário sem pergunta, pergunta vazia e escolha com menos de 2 opções', () => {
    expect(() => normalizeQuestions([])).toThrow(BadRequestException);
    expect(() => normalizeQuestions([{ type: 'TEXT', text: '   ' }])).toThrow(/pergunta/i);
    expect(() => normalizeQuestions([{ type: 'CHOICE', text: 'X', options: ['só uma'] }])).toThrow(
      /opç/i,
    );
    expect(() => normalizeQuestions([{ type: 'CHOICE', text: 'X', options: ['a', 'A'] }])).toThrow(
      /repetid/i,
    );
  });

  it('recusa mais perguntas que o limite', () => {
    const muitas = Array.from({ length: QUESTIONNAIRE_LIMITS.questions + 1 }, (_, i) => ({
      type: 'TEXT' as const,
      text: `P${i}`,
    }));
    expect(() => normalizeQuestions(muitas)).toThrow(BadRequestException);
  });

  it('o alerta só vale no sim/não; opções só na escolha', () => {
    const [scale, yes] = normalizeQuestions([
      { type: 'SCALE', text: 'Energia', alertOnYes: true, options: ['x', 'y'] },
      { type: 'YES_NO', text: 'Dor?', alertOnYes: true },
    ]);
    expect(scale).toMatchObject({ alertOnYes: false, options: [] });
    expect(yes).toMatchObject({ alertOnYes: true });
  });
});

describe('questionário: as respostas (#391, Al-S7)', () => {
  it('o retrato lido de volta é o mesmo, e um JSON estranho não vira pergunta', () => {
    expect(readSnapshot(JSON.parse(JSON.stringify(snap)))).toEqual(snap);
    expect(readSnapshot({ version: 9 }).questions).toEqual([]);
    expect(readSnapshot(null).questions).toEqual([]);
  });

  it('rascunho aceita o que veio e tira chave estranha e resposta vazia', () => {
    expect(
      cleanAnswers(snap, { q1: 4, q5: '  ', intruso: 'x', q3: 'Sono' }, { final: false }),
    ).toEqual({ q1: 4, q3: 'Sono' });
  });

  it('confere o tipo de cada resposta', () => {
    expect(() => cleanAnswers(snap, { q1: 6 }, { final: false })).toThrow(/1 a 5/);
    expect(() => cleanAnswers(snap, { q1: 2.5 }, { final: false })).toThrow(BadRequestException);
    expect(() => cleanAnswers(snap, { q2: 'sim' }, { final: false })).toThrow(BadRequestException);
    expect(() => cleanAnswers(snap, { q3: 'Dieta' }, { final: false })).toThrow(/opç/i);
    expect(() => cleanAnswers(snap, { q4: Number.NaN }, { final: false })).toThrow(
      BadRequestException,
    );
    expect(() =>
      cleanAnswers(snap, { q5: 'x'.repeat(QUESTIONNAIRE_LIMITS.textAnswer + 1) }, { final: false }),
    ).toThrow(BadRequestException);
  });

  it('enviar exige as obrigatórias; as opcionais podem ficar em branco', () => {
    expect(() => cleanAnswers(snap, { q2: true }, { final: true })).toThrow(/obrigat/i);
    expect(cleanAnswers(snap, { q1: 3 }, { final: true })).toEqual({ q1: 3 });
  });

  it('conta as respondidas e acha o alerta no "Sim" do sim/não de alerta', () => {
    expect(answeredCount(snap, { q1: 3, q2: false })).toBe(2);
    expect(hasAlert(snap, { q2: false })).toBe(false);
    expect(hasAlert(snap, { q2: true })).toBe(true);
  });
});

describe('questionário: prazo e recorrência (#391, Al-S7c e Al-S7d)', () => {
  it('o prazo é o envio mais os dias do questionário', () => {
    expect(dueAtFrom(new Date('2026-11-07T12:00:00Z'), 3).toISOString()).toBe(
      '2026-11-10T12:00:00.000Z',
    );
  });

  it('semanal soma 7 dias; mensal é o mesmo dia do mês seguinte, com fim de mês ajustado', () => {
    const d = new Date('2026-11-07T12:00:00Z');
    expect(nextOccurrence(d, 'NONE')).toBeNull();
    expect(nextOccurrence(d, 'WEEKLY')?.toISOString()).toBe('2026-11-14T12:00:00.000Z');
    expect(nextOccurrence(d, 'MONTHLY')?.toISOString()).toBe('2026-12-07T12:00:00.000Z');
    expect(nextOccurrence(new Date('2027-01-31T12:00:00Z'), 'MONTHLY')?.toISOString()).toBe(
      '2027-02-28T12:00:00.000Z',
    );
  });
});

describe('questionário: os modelos (#391, Pn-29)', () => {
  it('anamnese tem 18 perguntas, PAR-Q 7 de sim/não, check-in 7 e o pós-treino traz a dor com alerta', () => {
    expect(templateByKey('anamnese')?.questions).toHaveLength(18);
    const parq = templateByKey('par-q')!;
    expect(parq.questions).toHaveLength(7);
    expect(parq.questions.every((q) => q.type === 'YES_NO' && q.alertOnYes)).toBe(true);
    expect(templateByKey('checkin')?.questions).toHaveLength(7);
    const pos = templateByKey('post-workout')!;
    expect(pos.questions.some((q) => q.type === 'YES_NO' && q.alertOnYes)).toBe(true);
    expect(templateByKey('nao-existe')).toBeNull();
  });

  it('todo modelo passa pelas mesmas regras do construtor', () => {
    for (const t of QUESTIONNAIRE_TEMPLATES) {
      expect(() => normalizeQuestions(t.questions)).not.toThrow();
      expect(t.title.length).toBeLessThanOrEqual(QUESTIONNAIRE_LIMITS.title);
    }
  });
});

describe('revisão do PR #503: recorrência mensal pela âncora', () => {
  it('a recorrência mensal de 31 de janeiro volta ao dia 31 em março (não fica presa no 28)', () => {
    const jan = new Date('2027-01-31T12:00:00Z');
    const fev = nextOccurrence(jan, 'MONTHLY', jan)!;
    expect(fev.toISOString()).toBe('2027-02-28T12:00:00.000Z');
    // A próxima sai da âncora (31 jan), não do envio de fevereiro.
    expect(nextOccurrence(fev, 'MONTHLY', jan)!.toISOString()).toBe('2027-03-31T12:00:00.000Z');
    expect(nextOccurrence(new Date('2027-03-31T12:00:00Z'), 'MONTHLY', jan)!.toISOString()).toBe(
      '2027-04-30T12:00:00.000Z',
    );
  });
});
