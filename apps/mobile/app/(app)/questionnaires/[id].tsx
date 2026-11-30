import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CloudOff, Lock, Pencil } from 'lucide-react-native';
import {
  ApiError,
  QUESTIONNAIRE_COPY,
  canGoNext,
  cleanForSend,
  firstUnanswered,
  mergeOfflineDraft,
  nextRecurrenceLine,
  overdueLine,
  questionCounter,
  questionnaireAudience,
  questionnairesApi,
  sentConfirmation,
  summaryRows,
  type AnswerValue,
  type QuestionnaireAnswers,
  type QuestionnaireForm,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import {
  clearOfflineDraft,
  readOfflineDraft,
  writeOfflineDraft,
} from '@/components/questionnaires/offline-drafts';
import { QuestionField } from '@/components/questionnaires/question-field';
import { EmptyState, ErrorState, LoadingState, cn, useToast } from '@/components/ui';
import { Text } from '@/components/ui/text';
import { deviceTimezone } from '@/components/workout/offer-view';
import { colors } from '@/theme/colors';

const PILL = 'h-14 flex-1 items-center justify-center rounded-pill active:opacity-80';
/** Sem conexão, tenta subir de novo a cada 15 s e quando o app volta à frente. */
const RETRY_MS = 15_000;

/** Erro de rede (sem resposta da API), não erro de regra: é o "sem conexão". */
const isOffline = (e: unknown) => !(e instanceof ApiError);

type Stage = 'overdue' | 'answer' | 'summary' | 'sent';

/**
 * Responder o questionário da equipe (#391, Al-S7 a S7e). Réplica de
 * `apps/web/src/app/(app)/questionnaires/[id]/page.tsx`: uma pergunta por vez,
 * rascunho no celular e no servidor, resumo com "Editar", envio, confirmação
 * e o "Prazo encerrado". Sem conexão, guarda no celular e envia ao voltar.
 */
export default function QuestionnaireScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({
    queryKey: ['questionnaire', id],
    queryFn: () => questionnairesApi.get(id),
    enabled: !!id,
    retry: 1,
  });
  if (q.isLoading) {
    return (
      <Screen>
        <LoadingState label="Carregando questionário…" />
      </Screen>
    );
  }
  if (q.isError || !q.data) {
    return (
      <Screen>
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </Screen>
    );
  }
  return <Flow key={q.data.responseId} form={q.data} />;
}

function Flow({ form }: { form: QuestionnaireForm }) {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const tz = deviceTimezone();
  const done = form.status === 'SUBMITTED' || form.status === 'SKIPPED';
  const [answers, setAnswers] = useState<QuestionnaireAnswers>(() =>
    done
      ? form.answers
      : mergeOfflineDraft({ answers: form.answers }, readOfflineDraft(form.responseId)),
  );
  const [stage, setStage] = useState<Stage>(() =>
    done ? 'sent' : form.overdue && form.status === 'PENDING' ? 'overdue' : 'answer',
  );
  const [index, setIndex] = useState(() => firstUnanswered(form.questions, answers));
  const [backToSummary, setBackToSummary] = useState(false);
  const [offline, setOffline] = useState(false);
  const [saved, setSaved] = useState<'idle' | 'local' | 'server'>('idle');
  const [result, setResult] = useState(form);
  const [justSent, setJustSent] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useMutation({
    mutationFn: (a: QuestionnaireAnswers) =>
      questionnairesApi.saveDraft(form.responseId, cleanForSend(form.questions, a)),
    onSuccess: () => {
      clearOfflineDraft(form.responseId);
      setOffline(false);
      setSaved('server');
    },
    onError: (e) => {
      if (isOffline(e)) setOffline(true);
      setSaved('local');
    },
  });
  const submit = useMutation({
    mutationFn: (a: QuestionnaireAnswers) =>
      questionnairesApi.submit(form.responseId, cleanForSend(form.questions, a)),
    onSuccess: (r) => {
      clearOfflineDraft(form.responseId);
      setOffline(false);
      setResult(r);
      setJustSent(true);
      setStage('sent');
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['community'] });
    },
    onError: (e, a) => {
      if (isOffline(e)) {
        writeOfflineDraft(form.responseId, a, true);
        setOffline(true);
        toast.show({ message: QUESTIONNAIRE_COPY.offline });
        return;
      }
      toast.show({
        message: e instanceof ApiError && e.message ? e.message : 'Não deu para enviar agora.',
      });
    },
  });

  // A tentativa de reconectar: o envio que esperava sai; senão, o rascunho sobe.
  const flush = useCallback(() => {
    const local = readOfflineDraft(form.responseId);
    if (!local || submit.isPending || save.isPending) return;
    if (local.submitPending) submit.mutate(local.answers);
    else save.mutate(local.answers);
  }, [form.responseId, save, submit]);

  useEffect(() => {
    if (!offline) return;
    const t = setInterval(flush, RETRY_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && flush());
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [offline, flush]);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const persist = (next: QuestionnaireAnswers) => {
    writeOfflineDraft(form.responseId, next);
    setSaved('local');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save.mutate(next), 600);
  };

  const question = form.questions[index];
  const total = form.questions.length;
  const quem = form.fromName?.split(/\s+/)[0] ?? 'a equipe';

  const setAnswer = (v: AnswerValue | undefined) => {
    if (!question) return;
    const next = { ...answers };
    if (v === undefined) delete next[question.id];
    else next[question.id] = v;
    setAnswers(next);
    persist(next);
  };

  const audience = (
    <View className="flex-row items-start gap-2">
      <Lock size={14} color={colors.mutedForeground} />
      <Text className="flex-1 text-xs text-muted-foreground">{questionnaireAudience(form)}</Text>
    </View>
  );
  const offlineBanner =
    offline && stage !== 'sent' ? (
      <View
        accessibilityRole="alert"
        className="flex-row items-start gap-3 rounded-2xl bg-warning/15 p-4"
      >
        <CloudOff size={18} color={colors.warning} />
        <Text className="flex-1 text-sm text-warning">{QUESTIONNAIRE_COPY.offline}</Text>
      </View>
    ) : null;
  const header = (
    <View className="gap-1">
      <Text className="text-xs font-sans-bold uppercase tracking-wide text-primary">
        {form.groupName}
      </Text>
      <Text accessibilityRole="header" className="font-display text-2xl font-bold text-foreground">
        {form.title}
      </Text>
      {form.fromName ? (
        <Text className="text-sm text-muted-foreground">Pedido por {form.fromName}</Text>
      ) : null}
    </View>
  );

  if (stage === 'overdue') {
    return (
      <Screen
        footer={
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/')}
              className={cn(PILL, 'bg-muted')}
            >
              <Text className="font-sans-bold text-[15px] text-foreground">
                {QUESTIONNAIRE_COPY.notNow}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setStage('answer')}
              className={cn(PILL, 'bg-primary')}
            >
              <Text className="font-sans-bold text-[15px] text-primary-foreground">
                {QUESTIONNAIRE_COPY.answerAnyway}
              </Text>
            </Pressable>
          </>
        }
      >
        <View className="gap-4 px-4 pt-2">
          {header}
          <View className="gap-2 rounded-3xl bg-card p-5">
            <Text className="font-display text-xl font-bold text-foreground">
              {overdueLine(form, tz)}
            </Text>
            <Text className="text-sm text-muted-foreground">{QUESTIONNAIRE_COPY.overdueBody}</Text>
          </View>
          {audience}
        </View>
      </Screen>
    );
  }

  if (stage === 'sent') {
    const next = nextRecurrenceLine(result, tz);
    return (
      <Screen
        footer={
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/')}
            className={cn(PILL, 'bg-primary')}
          >
            <Text className="font-sans-bold text-[15px] text-primary-foreground">
              {QUESTIONNAIRE_COPY.backToToday}
            </Text>
          </Pressable>
        }
      >
        <View className="gap-4 px-4 pt-2">
          <View className="items-center gap-3 rounded-3xl bg-card p-6">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary">
              <Check size={28} color={colors.primaryForeground} />
            </View>
            <Text
              accessibilityRole="header"
              className="text-center font-display text-2xl font-bold text-foreground"
            >
              {sentConfirmation(result)}
            </Text>
            <Text className="text-center text-sm text-muted-foreground">
              {justSent ? QUESTIONNAIRE_COPY.sentBody : QUESTIONNAIRE_COPY.alreadySent}
            </Text>
            {result.late ? (
              <Text className="text-center text-xs text-warning">
                Chegou depois do prazo: a equipe vê como atrasado.
              </Text>
            ) : null}
            {next ? <Text className="font-sans-bold text-sm text-foreground">{next}</Text> : null}
          </View>
          {audience}
        </View>
      </Screen>
    );
  }

  if (stage === 'summary') {
    return (
      <Screen
        footer={
          <Pressable
            accessibilityRole="button"
            disabled={submit.isPending}
            onPress={() => submit.mutate(answers)}
            className={cn(PILL, 'bg-primary', submit.isPending && 'opacity-50')}
          >
            <Text className="font-sans-bold text-[15px] text-primary-foreground">
              {submit.isPending ? 'Enviando…' : `Enviar para ${quem}`}
            </Text>
          </Pressable>
        }
      >
        <View className="gap-4 px-4 pt-2">
          {offlineBanner}
          <View className="gap-1">
            <Text
              accessibilityRole="header"
              className="font-display text-2xl font-bold text-foreground"
            >
              {QUESTIONNAIRE_COPY.reviewTitle}
            </Text>
            <Text className="text-sm text-muted-foreground">{form.title}</Text>
          </View>
          <View className="rounded-3xl bg-card">
            {summaryRows(form.questions, answers).map((r, i) => (
              <View
                key={r.id}
                className={cn('flex-row items-start gap-3 p-4', i > 0 && 'border-t border-border')}
              >
                <View className="flex-1 gap-1">
                  <Text className="text-sm text-muted-foreground">{r.question}</Text>
                  <Text className="font-sans-bold text-base text-foreground">{r.answer}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Editar: ${r.question}`}
                  onPress={() => {
                    setIndex(r.index);
                    setBackToSummary(true);
                    setStage('answer');
                  }}
                  className="h-9 flex-row items-center gap-1 rounded-pill bg-muted px-3 active:opacity-80"
                >
                  <Pencil size={14} color={colors.foreground} />
                  <Text className="font-sans-bold text-xs text-foreground">
                    {QUESTIONNAIRE_COPY.edit}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
          {audience}
        </View>
      </Screen>
    );
  }

  if (!question) {
    return (
      <Screen>
        <EmptyState title="Este questionário está vazio" description="Fale com quem enviou." />
      </Screen>
    );
  }

  const ultima = backToSummary || index >= total - 1;
  return (
    <Screen
      footer={
        <>
          {index > 0 && !backToSummary ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setIndex(index - 1)}
              className={cn(PILL, 'flex-none bg-muted px-6')}
            >
              <Text className="font-sans-bold text-[15px] text-foreground">
                {QUESTIONNAIRE_COPY.back}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={!canGoNext(question, answers)}
            onPress={() => {
              if (ultima) {
                setBackToSummary(false);
                setStage('summary');
              } else setIndex(index + 1);
            }}
            className={cn(PILL, 'bg-primary', !canGoNext(question, answers) && 'opacity-40')}
          >
            <Text className="font-sans-bold text-[15px] text-primary-foreground">
              {ultima ? QUESTIONNAIRE_COPY.review : QUESTIONNAIRE_COPY.next}
            </Text>
          </Pressable>
        </>
      }
    >
      <View className="gap-4 px-4 pt-2">
        {offlineBanner}
        {header}
        <View className="gap-2">
          <View className="flex-row justify-between">
            <Text className="text-xs text-muted-foreground">{questionCounter(index, total)}</Text>
            <Text className="text-xs text-muted-foreground">
              {saved === 'server'
                ? QUESTIONNAIRE_COPY.draftSaved
                : saved === 'local'
                  ? 'Rascunho salvo no celular'
                  : ''}
            </Text>
          </View>
          <View className="h-1.5 overflow-hidden rounded-full bg-muted">
            <View
              className="h-full rounded-full bg-primary"
              style={{ width: `${((index + 1) / total) * 100}%` }}
            />
          </View>
        </View>
        {form.intro && index === 0 ? (
          <Text className="text-sm text-muted-foreground">{form.intro}</Text>
        ) : null}
        <View className="rounded-3xl bg-card p-5">
          <QuestionField question={question} value={answers[question.id]} onChange={setAnswer} />
        </View>
        {audience}
      </View>
    </Screen>
  );
}
