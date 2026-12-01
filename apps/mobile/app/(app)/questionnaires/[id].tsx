import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Clock, CloudOff, Repeat, X } from 'lucide-react-native';
import {
  ApiError,
  QUESTIONNAIRE_COPY,
  answerFootnote,
  canGoNext,
  cleanForSend,
  firstUnanswered,
  mergeOfflineDraft,
  nextRecurrenceLine,
  overdueLine,
  questionCounter,
  questionEyebrow,
  questionnaireHeaderLine,
  questionnaireAudience,
  questionnairesApi,
  sentBody,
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

  const footnote = (text: string) => (
    <Text className="text-center text-xs text-muted-foreground">{text}</Text>
  );
  const offlineBanner =
    offline && stage !== 'sent' ? (
      <View
        accessibilityRole="alert"
        className="flex-row items-center gap-3 rounded-3xl border border-warning/40 bg-warning/10 p-4"
      >
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-warning/20">
          <CloudOff size={18} color={colors.warning} />
        </View>
        <View className="flex-1">
          <Text className="font-sans-bold text-base text-foreground">
            {QUESTIONNAIRE_COPY.offlineTitle}
          </Text>
          <Text className="text-sm text-muted-foreground">{QUESTIONNAIRE_COPY.offlineBody}</Text>
        </View>
      </View>
    ) : null;
  // O topo das pranchas Al-S7: fechar à esquerda, título e "Helena · todo mês" no meio.
  const header = (
    <View className="flex-row items-center gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fechar"
        onPress={() => router.replace('/')}
        className="h-11 w-11 items-center justify-center rounded-2xl bg-muted active:opacity-80"
      >
        <X size={18} color={colors.foreground} />
      </Pressable>
      <View className="flex-1 items-center">
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          className="font-sans-bold text-base text-foreground"
        >
          {form.title}
        </Text>
        <Text numberOfLines={1} className="text-sm text-muted-foreground">
          {questionnaireHeaderLine(form)}
        </Text>
      </View>
      <View className="w-11" />
    </View>
  );
  const bigIcon = (tone: 'success' | 'warning', icon: ReactNode) => (
    <View
      className={cn(
        'h-16 w-16 items-center justify-center rounded-[20px]',
        tone === 'success' ? 'bg-success/15' : 'bg-warning/15',
      )}
    >
      {icon}
    </View>
  );

  if (stage === 'overdue') {
    return (
      <Screen
        footer={
          <View className="flex-1 gap-2">
            <Pressable
              accessibilityRole="button"
              onPress={() => setStage('answer')}
              className={cn(PILL, 'flex-none bg-brand')}
            >
              <Text className="font-sans-bold text-[15px] text-brand-foreground">
                {QUESTIONNAIRE_COPY.answerAnyway}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/')}
              className={cn(PILL, 'flex-none border border-border')}
            >
              <Text className="font-sans-bold text-[15px] text-foreground">
                {QUESTIONNAIRE_COPY.notNow}
              </Text>
            </Pressable>
          </View>
        }
      >
        <View className="gap-4 px-4 pt-2">
          {header}
          <View className="items-center gap-3 pt-24">
            {bigIcon('warning', <Clock size={28} color={colors.warning} />)}
            <Text className="text-center font-display text-2xl font-bold text-foreground">
              {QUESTIONNAIRE_COPY.overdueTitle}
            </Text>
            <Text className="text-center text-sm text-muted-foreground">
              {overdueLine(form, tz)}
            </Text>
          </View>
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
            className={cn(PILL, 'bg-muted')}
          >
            <Text className="font-sans-bold text-[15px] text-foreground">
              {QUESTIONNAIRE_COPY.backToToday}
            </Text>
          </Pressable>
        }
      >
        <View className="gap-4 px-4 pt-2">
          {header}
          <View className="items-center gap-3 pt-24">
            {bigIcon('success', <Check size={30} color={colors.success} />)}
            <Text className="text-center font-display text-2xl font-bold text-foreground">
              {sentConfirmation(result)}
            </Text>
            <Text className="text-center text-sm text-muted-foreground">
              {justSent ? sentBody(result) : QUESTIONNAIRE_COPY.alreadySent}
            </Text>
            {result.late ? (
              <Text className="text-center text-xs text-warning">
                Chegou depois do prazo: a equipe vê como atrasado.
              </Text>
            ) : null}
            {next ? (
              <View className="mt-1 flex-row items-center gap-2 rounded-pill bg-muted px-4 py-2.5">
                <Repeat size={15} color={colors.mutedForeground} />
                <Text className="text-sm text-foreground">{next}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Screen>
    );
  }

  if (stage === 'summary') {
    return (
      <Screen
        footer={
          <View className="flex-1 gap-2">
            <Pressable
              accessibilityRole="button"
              disabled={submit.isPending}
              onPress={() => submit.mutate(answers)}
              className={cn(PILL, 'flex-none bg-brand', submit.isPending && 'opacity-50')}
            >
              <Text className="font-sans-bold text-[15px] text-brand-foreground">
                {submit.isPending ? 'Enviando…' : `Enviar para ${quem}`}
              </Text>
            </Pressable>
            {footnote(questionnaireAudience(form))}
          </View>
        }
      >
        <View className="gap-4 px-4 pt-2">
          {header}
          {offlineBanner}
          <Text className="font-display text-2xl font-bold text-foreground">
            {QUESTIONNAIRE_COPY.reviewTitle}
          </Text>
          <View className="rounded-3xl bg-card">
            {summaryRows(form.questions, answers).map((r, i) => (
              <View
                key={r.id}
                className={cn(
                  'flex-row items-center gap-3 px-4 py-3.5',
                  i > 0 && 'border-t border-border',
                )}
              >
                <View className="flex-1 gap-0.5">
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
                  className="px-1 py-2 active:opacity-70"
                >
                  <Text className="font-sans-bold text-sm text-brand">
                    {QUESTIONNAIRE_COPY.edit}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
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
  const podeSeguir = canGoNext(question, answers);
  return (
    <Screen
      footer={
        <View className="flex-1 gap-2">
          <View className="flex-row gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={QUESTIONNAIRE_COPY.back}
              disabled={index === 0 || backToSummary}
              onPress={() => setIndex(index - 1)}
              className={cn(
                PILL,
                'w-14 flex-none bg-muted',
                (index === 0 || backToSummary) && 'opacity-50',
              )}
            >
              <ArrowLeft size={18} color={colors.foreground} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!podeSeguir}
              onPress={() => {
                if (ultima) {
                  setBackToSummary(false);
                  setStage('summary');
                } else setIndex(index + 1);
              }}
              className={cn(PILL, 'bg-brand', !podeSeguir && 'opacity-40')}
            >
              <Text className="font-sans-bold text-[15px] text-brand-foreground">
                {ultima ? QUESTIONNAIRE_COPY.review : QUESTIONNAIRE_COPY.next}
              </Text>
            </Pressable>
          </View>
          {footnote(answerFootnote(form))}
        </View>
      }
    >
      <View className="gap-4 px-4 pt-2">
        {header}
        {offlineBanner}
        <View className="gap-2">
          <View className="flex-row justify-between">
            <Text className="text-sm text-muted-foreground">{questionCounter(index, total)}</Text>
            <Text className="text-sm text-muted-foreground">
              {saved === 'idle' ? QUESTIONNAIRE_COPY.draftAuto : QUESTIONNAIRE_COPY.draftSaved}
            </Text>
          </View>
          <View className="h-1.5 overflow-hidden rounded-full bg-muted">
            <View
              className="h-full rounded-full bg-brand"
              style={{ width: `${((index + 1) / total) * 100}%` }}
            />
          </View>
        </View>
        {form.intro && index === 0 ? (
          <Text className="text-sm text-muted-foreground">{form.intro}</Text>
        ) : null}
        <View key={question.id} className="gap-2 pt-2">
          <Text className="font-sans-bold text-xs uppercase tracking-wider text-brand">
            {questionEyebrow(question)}
          </Text>
          <QuestionField question={question} value={answers[question.id]} onChange={setAnswer} />
        </View>
      </View>
    </Screen>
  );
}
