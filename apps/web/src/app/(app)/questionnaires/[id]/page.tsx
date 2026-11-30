'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Lock, Pencil } from 'lucide-react';
import {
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
import { ErrorState } from '@/components/elements/error-state';
import { DockedAction, DockedPage } from '@/components/layout/bottom-nav';
import { errorMessage } from '@/components/nutrition/error-message';
import {
  clearOfflineDraft,
  readOfflineDraft,
  writeOfflineDraft,
} from '@/components/questionnaires/offline-drafts';
import { QuestionField } from '@/components/questionnaires/question-field';
import { Banner } from '@/components/ui/banner';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useOnline } from '@/components/you/use-online';
import { cn } from '@/lib/utils';

const pill =
  'anim-press flex h-14 flex-1 items-center justify-center gap-2 rounded-pill text-[15px] font-bold disabled:opacity-50';
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

type Stage = 'overdue' | 'answer' | 'summary' | 'sent';

/**
 * Responder o questionário da equipe (#391, Al-S7 a S7e): uma pergunta por
 * vez, o rascunho salvo a cada resposta (no servidor e, sem conexão, nesta
 * aba), o resumo com "Editar", o envio e a confirmação com a próxima vez.
 * Depois do prazo ainda responde (Al-S7d).
 */
export default function QuestionnairePage() {
  const { id } = useParams<{ id: string }>();
  const key = ['questionnaire', id] as const;
  const q = useQuery({ queryKey: key, queryFn: () => questionnairesApi.get(id), retry: 1 });

  if (q.isPending) {
    return (
      <div className="space-y-3 px-4 pt-2">
        <Skeleton className="h-10 rounded-card bg-muted" />
        <Skeleton className="h-48 rounded-card bg-muted" />
      </div>
    );
  }
  if (q.isError) {
    return (
      <div className="px-4 pt-2">
        <ErrorState
          title="Não deu para abrir o questionário"
          detail="Pode ter saído da comunidade ou não estar mais disponível."
          retryLabel="Tentar de novo"
          onRetry={() => void q.refetch()}
        />
      </div>
    );
  }
  return <QuestionnaireFlow key={q.data.responseId} form={q.data} />;
}

function QuestionnaireFlow({ form }: { form: QuestionnaireForm }) {
  const qc = useQueryClient();
  const router = useRouter();
  const online = useOnline();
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
  const [returnToSummary, setReturnToSummary] = useState(false);
  const [saved, setSaved] = useState<'idle' | 'local' | 'server'>('idle');
  const [result, setResult] = useState<QuestionnaireForm>(form);
  const [justSent, setJustSent] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useMutation({
    mutationFn: (a: QuestionnaireAnswers) =>
      questionnairesApi.saveDraft(form.responseId, cleanForSend(form.questions, a)),
    onSuccess: () => {
      clearOfflineDraft(form.responseId);
      setSaved('server');
    },
    onError: () => setSaved('local'),
  });

  const submit = useMutation({
    mutationFn: (a: QuestionnaireAnswers) =>
      questionnairesApi.submit(form.responseId, cleanForSend(form.questions, a)),
    onSuccess: (r) => {
      clearOfflineDraft(form.responseId);
      setResult(r);
      setJustSent(true);
      setStage('sent');
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['community'] });
    },
    onError: (e) => {
      if (!navigator.onLine) {
        writeOfflineDraft(form.responseId, answers, true);
        toast(QUESTIONNAIRE_COPY.offline);
        return;
      }
      toast(errorMessage(e, { fallback: 'Não deu para enviar agora.' }));
    },
  });

  // Guarda no aparelho na hora e sobe ao servidor logo depois (o texto espera
  // a pessoa parar de digitar).
  const persist = useCallback(
    (next: QuestionnaireAnswers) => {
      writeOfflineDraft(form.responseId, next);
      setSaved('local');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (navigator.onLine) save.mutate(next);
      }, 600);
    },
    [form.responseId, save],
  );

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  // Voltou a conexão (Al-S7e): o envio que esperava sai; senão, o rascunho sobe.
  useEffect(() => {
    if (!online || done) return;
    const local = readOfflineDraft(form.responseId);
    if (!local) return;
    if (local.submitPending) submit.mutate(local.answers);
    else save.mutate(local.answers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const question = form.questions[index];
  const total = form.questions.length;
  const setAnswer = (v: AnswerValue | undefined) => {
    if (!question) return;
    const next = { ...answers };
    if (v === undefined) delete next[question.id];
    else next[question.id] = v;
    setAnswers(next);
    persist(next);
  };

  const goNext = () => {
    if (returnToSummary || index >= total - 1) {
      setReturnToSummary(false);
      setStage('summary');
      return;
    }
    setIndex(index + 1);
  };

  const sendNow = () => {
    if (!navigator.onLine) {
      writeOfflineDraft(form.responseId, answers, true);
      toast(QUESTIONNAIRE_COPY.offline);
      return;
    }
    submit.mutate(answers);
  };

  const offlineBanner = !online && stage !== 'sent' && (
    <Banner tone="warning" title={QUESTIONNAIRE_COPY.offline} />
  );

  const header = (
    <header className="space-y-1">
      <p className="text-xs font-bold uppercase tracking-wide text-primary">{form.groupName}</p>
      <h1 className="font-display text-2xl font-bold">{form.title}</h1>
      {form.fromName && <p className="text-sm text-muted-foreground">Pedido por {form.fromName}</p>}
    </header>
  );

  const audience = (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <Lock size={14} className="mt-0.5 shrink-0" aria-hidden />
      {questionnaireAudience(form)}
    </p>
  );

  if (stage === 'overdue') {
    return (
      <DockedPage className="px-4 pt-2">
        {header}
        <section className="space-y-2 rounded-card bg-card p-5">
          <h2 className="font-display text-xl font-bold">{overdueLine(form, TZ)}</h2>
          <p className="text-sm text-muted-foreground">{QUESTIONNAIRE_COPY.overdueBody}</p>
        </section>
        {audience}
        <DockedAction>
          <Link href="/" className={cn(pill, 'bg-muted text-foreground')}>
            {QUESTIONNAIRE_COPY.notNow}
          </Link>
          <button
            type="button"
            className={cn(pill, 'bg-primary text-primary-foreground')}
            onClick={() => setStage('answer')}
          >
            {QUESTIONNAIRE_COPY.answerAnyway}
          </button>
        </DockedAction>
      </DockedPage>
    );
  }

  if (stage === 'sent') {
    const next = nextRecurrenceLine(result, TZ);
    return (
      <DockedPage className="px-4 pt-2">
        <section className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check size={28} aria-hidden />
          </span>
          <h1 className="font-display text-2xl font-bold">{sentConfirmation(result)}</h1>
          <p className="text-sm text-muted-foreground">
            {justSent ? QUESTIONNAIRE_COPY.sentBody : QUESTIONNAIRE_COPY.alreadySent}
          </p>
          {result.late && (
            <p className="text-xs text-warning">
              Chegou depois do prazo: a equipe vê como atrasado.
            </p>
          )}
          {next && <p className="text-sm font-semibold">{next}</p>}
        </section>
        {audience}
        <DockedAction>
          <button
            type="button"
            className={cn(pill, 'bg-primary text-primary-foreground')}
            onClick={() => router.push('/')}
          >
            {QUESTIONNAIRE_COPY.backToToday}
          </button>
        </DockedAction>
      </DockedPage>
    );
  }

  if (stage === 'summary') {
    return (
      <DockedPage className="px-4 pt-2">
        {offlineBanner}
        <header className="space-y-1">
          <h1 className="font-display text-2xl font-bold">{QUESTIONNAIRE_COPY.reviewTitle}</h1>
          <p className="text-sm text-muted-foreground">{form.title}</p>
        </header>
        <ul aria-label="Suas respostas" className="divide-y divide-subtle rounded-card bg-card">
          {summaryRows(form.questions, answers).map((r) => (
            <li key={r.id} className="flex items-start gap-3 p-4">
              <span className="min-w-0 flex-1 space-y-1">
                <span className="block text-sm text-muted-foreground">{r.question}</span>
                <span className="block font-semibold">{r.answer}</span>
              </span>
              <button
                type="button"
                aria-label={`Editar: ${r.question}`}
                onClick={() => {
                  setIndex(r.index);
                  setReturnToSummary(true);
                  setStage('answer');
                }}
                className="anim-press flex h-9 items-center gap-1 rounded-pill bg-muted px-3 text-xs font-bold"
              >
                <Pencil size={14} aria-hidden />
                {QUESTIONNAIRE_COPY.edit}
              </button>
            </li>
          ))}
        </ul>
        {audience}
        <DockedAction>
          <button
            type="button"
            disabled={submit.isPending}
            onClick={sendNow}
            className={cn(pill, 'bg-primary text-primary-foreground')}
          >
            {submit.isPending
              ? 'Enviando…'
              : `Enviar para ${form.fromName?.split(/\s+/)[0] ?? 'a equipe'}`}
          </button>
        </DockedAction>
      </DockedPage>
    );
  }

  if (!question) {
    return (
      <div className="px-4 pt-2">
        <EmptyState title="Este questionário está vazio" description="Fale com quem enviou." />
      </div>
    );
  }

  return (
    <DockedPage className="px-4 pt-2">
      {offlineBanner}
      {header}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{questionCounter(index, total)}</span>
          <span aria-live="polite">
            {saved === 'server'
              ? QUESTIONNAIRE_COPY.draftSaved
              : saved === 'local'
                ? 'Rascunho salvo neste aparelho'
                : ''}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${((index + 1) / total) * 100}%` }}
          />
        </div>
      </div>
      {form.intro && index === 0 && <p className="text-sm text-muted-foreground">{form.intro}</p>}
      <section className="rounded-card bg-card p-5">
        <QuestionField question={question} value={answers[question.id]} onChange={setAnswer} />
      </section>
      {audience}
      <DockedAction>
        {index > 0 && !returnToSummary && (
          <button
            type="button"
            className={cn(pill, 'flex-none bg-muted px-6 text-foreground')}
            onClick={() => setIndex(index - 1)}
          >
            {QUESTIONNAIRE_COPY.back}
          </button>
        )}
        <button
          type="button"
          disabled={!canGoNext(question, answers)}
          onClick={goNext}
          className={cn(pill, 'bg-primary text-primary-foreground')}
        >
          {returnToSummary || index >= total - 1
            ? QUESTIONNAIRE_COPY.review
            : QUESTIONNAIRE_COPY.next}
        </button>
      </DockedAction>
    </DockedPage>
  );
}
