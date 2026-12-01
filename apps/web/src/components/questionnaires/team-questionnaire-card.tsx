'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  cleanForSend,
  postWorkoutAudience,
  postWorkoutDoneMessage,
  postWorkoutTitle,
  questionnairesApi,
  type AnswerValue,
  type PostWorkoutQuestionnaire,
  type QuestionnaireAnswers,
} from '@fatia/api-client';
import { QuestionField } from './question-field';

/**
 * O questionário que a equipe ligou ao plano, no fim do treino (#391, Al-T5b):
 * "Perguntas da Helena", todas na mesma folha, "Pular" sempre à mão. Leva menos
 * de 10 s: as perguntas são curtas e opcionais, salvo o que a equipe marcou.
 */
export function TeamQuestionnaireCard({
  sessionId,
  questionnaire,
  className,
}: {
  sessionId: string;
  questionnaire: PostWorkoutQuestionnaire;
  className?: string;
}) {
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<QuestionnaireAnswers>({});
  const [done, setDone] = useState<'SUBMITTED' | 'SKIPPED' | null>(
    questionnaire.response?.status ?? null,
  );
  const send = useMutation({
    mutationFn: (skipped: boolean) =>
      questionnairesApi.answerPostWorkout(sessionId, {
        questionnaireId: questionnaire.questionnaireId,
        ...(skipped
          ? { skipped: true }
          : { answers: cleanForSend(questionnaire.questions, answers) }),
      }),
    onSuccess: (_r, skipped) => {
      setDone(skipped ? 'SKIPPED' : 'SUBMITTED');
      void qc.invalidateQueries({ queryKey: ['workout', 'session', sessionId] });
    },
  });

  const set = (id: string) => (v: AnswerValue | undefined) =>
    setAnswers((a) => {
      const next = { ...a };
      if (v === undefined) delete next[id];
      else next[id] = v;
      return next;
    });

  if (done) {
    return (
      <p
        role="status"
        className="rounded-3xl bg-muted/50 px-4 py-3 text-center text-sm text-foreground"
      >
        {postWorkoutDoneMessage(done === 'SKIPPED', questionnaire)}
      </p>
    );
  }

  const missing = questionnaire.questions.some((q) => q.required && answers[q.id] === undefined);
  const empty = Object.keys(cleanForSend(questionnaire.questions, answers)).length === 0;

  return (
    <section aria-labelledby="feito-questionario" className={className}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="feito-questionario" className="font-display text-lg font-bold">
          {postWorkoutTitle(questionnaire)}
        </h2>
        <button
          type="button"
          disabled={send.isPending}
          onClick={() => send.mutate(true)}
          className="anim-press h-9 rounded-full bg-muted px-4 text-sm font-bold text-foreground disabled:opacity-60"
        >
          Pular
        </button>
      </div>
      {questionnaire.questions.map((q) => (
        <QuestionField key={q.id} compact question={q} value={answers[q.id]} onChange={set(q.id)} />
      ))}
      {send.isError && (
        <p role="alert" className="text-center text-xs text-danger">
          Não foi possível enviar. Tente de novo.
        </p>
      )}
      <button
        type="button"
        disabled={send.isPending || missing || empty}
        onClick={() => send.mutate(false)}
        className="anim-press h-12 w-full rounded-full bg-primary text-sm font-extrabold text-primary-foreground disabled:opacity-60"
      >
        Enviar
      </button>
      <p className="text-center text-[11px] text-muted-foreground">
        {postWorkoutAudience(questionnaire)}
      </p>
    </section>
  );
}
