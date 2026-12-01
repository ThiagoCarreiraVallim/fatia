import { describe, expect, it } from 'vitest';
import {
  QUESTION_TYPE_OPTIONS,
  answerLabel,
  canGoNext,
  emptyQuestion,
  firstUnanswered,
  isAnswered,
  mergeOfflineDraft,
  moveQuestion,
  nextRecurrenceLine,
  answerFootnote,
  questionEyebrow,
  questionnaireHeaderLine,
  sentBody,
  overdueLine,
  postWorkoutAudience,
  postWorkoutDoneMessage,
  postWorkoutTitle,
  questionCounter,
  questionnaireAudience,
  questionnaireDraftErrors,
  questionnaireStatsLine,
  responseStatusLabel,
  sentConfirmation,
  summaryRows,
  type QuestionnaireForm,
  type SnapshotQuestion,
} from '../questionnaires';

const q = (
  over: Partial<SnapshotQuestion> & Pick<SnapshotQuestion, 'id' | 'type'>,
): SnapshotQuestion => ({
  text: 'Pergunta',
  required: false,
  options: [],
  minLabel: null,
  maxLabel: null,
  unit: null,
  alertOnYes: false,
  ...over,
});

const perguntas = [
  q({
    id: 'a',
    type: 'SCALE',
    text: 'Como foi o mês?',
    required: true,
    minLabel: 'muito mal',
    maxLabel: 'muito bem',
  }),
  q({ id: 'b', type: 'YES_NO', text: 'Sentiu dor?' }),
  q({ id: 'c', type: 'CHOICE', text: 'O que funcionou?', options: ['Treino', 'Sono'] }),
  q({ id: 'd', type: 'NUMBER', text: 'Treinos por semana', unit: 'treinos' }),
  q({ id: 'e', type: 'TEXT', text: 'Algo mais?' }),
];

const form = (over: Partial<QuestionnaireForm> = {}): QuestionnaireForm => ({
  responseId: 'r1',
  questionnaireId: 'q1',
  title: 'Check-in mensal',
  intro: null,
  groupId: 'g1',
  groupName: 'Academia Centro',
  fromName: 'Helena Prado',
  sentAt: '2026-11-07T12:00:00.000Z',
  dueAt: '2026-11-10T12:00:00.000Z',
  overdue: false,
  status: 'PENDING',
  late: false,
  submittedAt: null,
  visibleToAuthorOnly: true,
  recurrence: 'MONTHLY',
  nextAt: '2026-12-07T12:00:00.000Z',
  questions: perguntas,
  answers: {},
  ...over,
});

describe('responder uma pergunta por vez (Al-S7)', () => {
  it('"Pergunta n de 7" e o "Próxima" só com a obrigatória respondida', () => {
    expect(questionCounter(0, 7)).toBe('Pergunta 1 de 7');
    expect(canGoNext(perguntas[0]!, {})).toBe(false);
    expect(canGoNext(perguntas[0]!, { a: 3 })).toBe(true);
    // Opcional passa em branco.
    expect(canGoNext(perguntas[1]!, {})).toBe(true);
  });

  it('texto em branco não conta como resposta; falso e zero contam', () => {
    expect(isAnswered(perguntas[4]!, { e: '   ' })).toBe(false);
    expect(isAnswered(perguntas[1]!, { b: false })).toBe(true);
    expect(isAnswered(perguntas[3]!, { d: 0 })).toBe(true);
  });

  it('retoma do rascunho na primeira pergunta sem resposta', () => {
    expect(firstUnanswered(perguntas, { a: 4, b: true })).toBe(2);
    expect(firstUnanswered(perguntas, Object.fromEntries(perguntas.map((p) => [p.id, 1])))).toBe(4);
  });

  it('"Só a Helena vê": quem pediu, ou também a equipe que acompanha', () => {
    expect(questionnaireAudience(form())).toBe(
      'Só Helena vê. Respostas de saúde não entram em relatório de grupo.',
    );
    expect(questionnaireAudience(form({ visibleToAuthorOnly: false }))).toBe(
      'Helena e a equipe que acompanha você veem. Respostas de saúde não entram em relatório de grupo.',
    );
    expect(answerFootnote(form())).toBe('Só Helena vê suas respostas');
    expect(questionnaireHeaderLine(form())).toBe('Helena · todo mês');
    expect(questionnaireHeaderLine(form({ recurrence: 'NONE' }))).toBe('Helena');
    expect(questionEyebrow(perguntas[0]!)).toBe('Escala · obrigatória');
    expect(questionEyebrow(perguntas[1]!)).toBe('Sim ou não · opcional');
  });
});

describe('resumo e envio (Al-S7b e Al-S7c)', () => {
  it('cada pergunta com a resposta como a equipe vê; opcional em branco aparece "Sem resposta"', () => {
    const rows = summaryRows(perguntas, { a: 4, b: true, c: 'Sono', d: 3 });
    expect(rows.map((r) => r.answer)).toEqual([
      '4 de 5',
      'Sim',
      'Sono',
      '3 treinos',
      'Sem resposta',
    ]);
    expect(rows[0]).toMatchObject({ index: 0, question: 'Como foi o mês?' });
  });

  it('answerLabel formata cada tipo', () => {
    expect(answerLabel(perguntas[1]!, false)).toBe('Não');
    expect(answerLabel(perguntas[3]!, 2.5)).toBe('2,5 treinos');
    expect(answerLabel(perguntas[4]!, undefined)).toBe('Sem resposta');
  });

  it('a confirmação diz para quem foi e quando volta', () => {
    expect(sentConfirmation(form({ status: 'SUBMITTED' }))).toBe('Enviado para Helena');
    expect(sentBody(form())).toBe('Helena recebe um aviso e pode comentar a resposta.');
    expect(overdueLine(form(), 'America/Sao_Paulo')).toBe(
      'Este questionário fechou em 10 nov. Ainda dá para responder; Helena vê que chegou depois.',
    );
    expect(nextRecurrenceLine(form(), 'America/Sao_Paulo')).toBe('Recorrente · próximo em 7 dez');
    expect(
      nextRecurrenceLine(form({ recurrence: 'NONE', nextAt: null }), 'America/Sao_Paulo'),
    ).toBeNull();
  });
});

describe('sem conexão (Al-S7e)', () => {
  it('o rascunho do celular vale sobre o do servidor quando é mais novo', () => {
    const servidor = { answers: { a: 2 }, updatedAt: '2026-11-08T10:00:00.000Z' };
    const local = { answers: { a: 4, b: true }, savedAt: '2026-11-08T11:00:00.000Z' };
    expect(mergeOfflineDraft(servidor, local)).toEqual({ a: 4, b: true });
    expect(mergeOfflineDraft(servidor, { ...local, savedAt: '2026-11-08T09:00:00.000Z' })).toEqual({
      a: 2,
    });
    expect(mergeOfflineDraft(servidor, null)).toEqual({ a: 2 });
  });
});

describe('o painel (Pn-29 e Pn-29b)', () => {
  it('os tipos de pergunta do "Adicionar pergunta"', () => {
    expect(QUESTION_TYPE_OPTIONS.map((t) => t.type)).toEqual([
      'SCALE',
      'CHOICE',
      'YES_NO',
      'NUMBER',
      'TEXT',
    ]);
    expect(emptyQuestion('CHOICE')).toMatchObject({ type: 'CHOICE', options: ['', ''] });
    expect(emptyQuestion('SCALE')).toMatchObject({ minLabel: 'muito mal', maxLabel: 'muito bem' });
  });

  it('reordenar move a pergunta e para nas pontas', () => {
    const lista = ['a', 'b', 'c'];
    expect(moveQuestion(lista, 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveQuestion(lista, 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moveQuestion(lista, 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('confere o rascunho antes de salvar', () => {
    expect(questionnaireDraftErrors({ title: ' ', questions: [] })).toEqual([
      'Dê um nome ao questionário.',
      'Adicione pelo menos uma pergunta.',
    ]);
    expect(
      questionnaireDraftErrors({
        title: 'X',
        questions: [{ ...emptyQuestion('CHOICE'), text: 'Objetivo', options: ['Só uma', ''] }],
      }),
    ).toEqual(['A pergunta 1 precisa de pelo menos 2 opções.']);
  });

  it('o estado de cada pessoa e a linha do envio', () => {
    expect(responseStatusLabel({ status: 'SUBMITTED', late: true })).toEqual({
      label: 'Respondeu · atrasado',
      tone: 'warn',
    });
    expect(responseStatusLabel({ status: 'DRAFT', late: false })).toEqual({
      label: 'Rascunho',
      tone: 'info',
    });
    expect(responseStatusLabel({ status: 'PENDING', late: false })).toEqual({
      label: 'Não abriu',
      tone: 'muted',
    });
    expect(responseStatusLabel({ status: 'SKIPPED', late: false })).toEqual({
      label: 'Pulou',
      tone: 'muted',
    });
    expect(questionnaireStatsLine({ sent: 4, answered: 2, draft: 1, pending: 1, late: 0 })).toBe(
      'Enviado a 4 alunos · 2 responderam · 1 em rascunho · 1 não abriu',
    );
    expect(questionnaireStatsLine({ sent: 1, answered: 1, draft: 0, pending: 0, late: 1 })).toBe(
      'Enviado a 1 aluno · 1 respondeu · 1 atrasado',
    );
  });
});

describe('o fim do treino (Al-T5b)', () => {
  const pos = { askedBy: 'Helena Prado', visibleToAuthorOnly: true, planTitle: 'Inferior v2' };
  it('título, quem vê e a resposta depois de enviar ou pular', () => {
    expect(postWorkoutTitle(pos)).toBe('Perguntas da Helena');
    expect(postWorkoutAudience(pos)).toBe(
      'Só Helena vê as respostas · depois de cada treino do Inferior v2',
    );
    expect(postWorkoutDoneMessage(false, pos)).toBe('Respostas enviadas para Helena');
    expect(postWorkoutDoneMessage(true, pos)).toBe(
      'Perguntas puladas · Helena vê só que você pulou',
    );
  });
});
