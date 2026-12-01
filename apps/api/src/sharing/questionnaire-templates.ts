import type { QuestionInput, Recurrence } from './questionnaire-rules';

/**
 * Os modelos prontos do construtor (#391, Pn-29): anamnese, PAR-Q, check-in
 * mensal e o pós-treino da #304. Usar um modelo copia as perguntas para um
 * questionário novo, que a equipe edita à vontade; o modelo não muda.
 */
export interface QuestionnaireTemplate {
  key: string;
  title: string;
  description: string;
  recurrence: Recurrence;
  questions: QuestionInput[];
}

const sim = (text: string, extra: Partial<QuestionInput> = {}): QuestionInput => ({
  type: 'YES_NO',
  text,
  ...extra,
});
const escala = (text: string, minLabel: string, maxLabel: string, required = false) =>
  ({ type: 'SCALE', text, minLabel, maxLabel, required }) satisfies QuestionInput;
const texto = (text: string): QuestionInput => ({ type: 'TEXT', text });

export const QUESTIONNAIRE_TEMPLATES: readonly QuestionnaireTemplate[] = [
  {
    key: 'anamnese',
    title: 'Anamnese',
    description: 'Para quem está começando: objetivo, rotina, saúde e restrições.',
    recurrence: 'NONE',
    questions: [
      {
        type: 'CHOICE',
        text: 'Qual é o seu principal objetivo com o treino?',
        options: ['Emagrecer', 'Ganhar massa', 'Condicionamento', 'Saúde', 'Desempenho'],
        required: true,
      },
      {
        type: 'CHOICE',
        text: 'Há quanto tempo você treina?',
        options: ['Nunca treinei', 'Menos de 6 meses', '6 meses a 2 anos', 'Mais de 2 anos'],
        required: true,
      },
      {
        type: 'NUMBER',
        text: 'Quantos dias por semana você pode treinar?',
        unit: 'dias',
        required: true,
      },
      {
        type: 'CHOICE',
        text: 'Quanto tempo você tem por treino?',
        options: ['30 min', '45 min', '1 h', 'Mais de 1 h'],
      },
      sim('Tem alguma lesão ou dor hoje?', { required: true, alertOnYes: true }),
      texto('Se tem, onde e desde quando?'),
      sim('Já fez alguma cirurgia?'),
      sim('Tem algum diagnóstico médico (pressão alta, diabetes, coração…)?', { alertOnYes: true }),
      texto('Toma algum remédio de uso contínuo? Qual?'),
      sim('Algum médico já restringiu atividade física para você?', {
        required: true,
        alertOnYes: true,
      }),
      escala('Como está seu sono?', 'muito mal', 'muito bem'),
      { type: 'NUMBER', text: 'Quantas horas você dorme por noite?', unit: 'h' },
      escala('Como está seu estresse?', 'baixo', 'alto'),
      sim('Você fuma?'),
      escala('Como você avalia sua alimentação hoje?', 'muito ruim', 'muito boa'),
      texto('Pratica outra atividade física? Qual?'),
      texto('Tem algum exercício ou equipamento que não pode usar?'),
      texto('Algo mais que a equipe precise saber?'),
    ],
  },
  {
    key: 'par-q',
    title: 'PAR-Q',
    description: 'As 7 perguntas de prontidão para atividade física. "Sim" avisa a equipe.',
    recurrence: 'NONE',
    questions: [
      sim(
        'Algum médico já disse que você tem problema de coração e só deve fazer atividade física recomendada por ele?',
      ),
      sim('Você sente dor no peito quando faz atividade física?'),
      sim('No último mês, sentiu dor no peito sem estar fazendo atividade física?'),
      sim('Você perde o equilíbrio por tontura ou já perdeu a consciência?'),
      sim('Tem algum problema nos ossos ou articulações que pode piorar com a atividade física?'),
      sim('Algum médico receita remédio para sua pressão ou para o coração?'),
      sim('Sabe de algum outro motivo para não fazer atividade física?'),
    ].map((q) => ({ ...q, required: true, alertOnYes: true })),
  },
  {
    key: 'checkin',
    title: 'Check-in mensal',
    description: 'Como foi o mês: energia, sono, dor e o que mudar no plano.',
    recurrence: 'MONTHLY',
    questions: [
      escala('Como você se sentiu este mês?', 'muito mal', 'muito bem', true),
      escala('Como está sua energia nos treinos?', 'baixa', 'alta'),
      escala('Como está seu sono?', 'muito mal', 'muito bem'),
      { type: 'NUMBER', text: 'Quantos treinos fez por semana, em média?', unit: 'treinos' },
      sim('Sentiu alguma dor ou desconforto?', { alertOnYes: true }),
      {
        type: 'CHOICE',
        text: 'O que mais funcionou este mês?',
        options: ['Treino', 'Alimentação', 'Sono', 'Rotina', 'Nada ainda'],
      },
      texto('Quer mudar algo no plano?'),
    ],
  },
  {
    key: 'post-workout',
    title: 'Pós-treino',
    description:
      'Cinco perguntas rápidas no fim de cada treino do plano ligado. Sempre dá para pular.',
    recurrence: 'NONE',
    questions: [
      escala('Dificuldade do treino', 'leve', 'no limite'),
      escala('Cansaço depois do treino', 'leve', 'no limite'),
      sim('Sentiu dor ou desconforto?', { alertOnYes: true }),
      texto('Se sentiu, onde?'),
      escala('Motivação', 'baixa', 'alta'),
    ],
  },
];

export function templateByKey(key: string): QuestionnaireTemplate | null {
  return QUESTIONNAIRE_TEMPLATES.find((t) => t.key === key) ?? null;
}
