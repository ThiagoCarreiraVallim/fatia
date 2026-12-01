import { useState } from 'react';
import { View } from 'react-native';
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
import { Button } from '@/components/ui';
import { Text } from '@/components/ui/text';
import { QuestionField } from './question-field';

/**
 * O questionário ligado ao plano, no fim do treino (#391, Al-T5b). Réplica de
 * `apps/web/src/components/questionnaires/team-questionnaire-card.tsx`:
 * "Perguntas da Helena", todas juntas, com "Pular" sempre à mão.
 */
export function TeamQuestionnaireCard({
  sessionId,
  questionnaire,
}: {
  sessionId: string;
  questionnaire: PostWorkoutQuestionnaire;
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
      <View className="rounded-3xl bg-card p-4">
        <Text className="text-center font-sans-bold text-sm text-foreground">
          {postWorkoutDoneMessage(done === 'SKIPPED', questionnaire)}
        </Text>
      </View>
    );
  }

  const missing = questionnaire.questions.some((q) => q.required && answers[q.id] === undefined);
  const empty = Object.keys(cleanForSend(questionnaire.questions, answers)).length === 0;

  return (
    <View className="gap-4 rounded-3xl bg-card p-4">
      <View className="flex-row items-center justify-between gap-2">
        <Text
          accessibilityRole="header"
          className="flex-1 font-sans-bold text-base text-foreground"
        >
          {postWorkoutTitle(questionnaire)}
        </Text>
        <Button
          variant="ghost"
          className="h-10 rounded-full px-4"
          disabled={send.isPending}
          onPress={() => send.mutate(true)}
        >
          Pular
        </Button>
      </View>
      {questionnaire.questions.map((q) => (
        <QuestionField key={q.id} compact question={q} value={answers[q.id]} onChange={set(q.id)} />
      ))}
      {send.error ? (
        <Text className="text-xs text-danger">Não deu para enviar. Tente de novo.</Text>
      ) : null}
      <Button
        className="h-12 rounded-full"
        disabled={send.isPending || missing || empty}
        loading={send.isPending}
        onPress={() => send.mutate(false)}
      >
        Enviar
      </Button>
      <Text className="text-center text-[11px] text-muted-foreground">
        {postWorkoutAudience(questionnaire)}
      </Text>
    </View>
  );
}
