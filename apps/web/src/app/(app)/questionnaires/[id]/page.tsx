'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, Check, Clock, Repeat, X } from 'lucide-react';
import {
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

  const quem = form.fromName?.split(/\s+/)[0] ?? 'a equipe';

  const offlineBanner = !online && stage !== 'sent' && (
    <Banner tone="warning" title={QUESTIONNAIRE_COPY.offlineTitle}>
      Rascunho salvo neste aparelho. Envia quando voltar.
    </Banner>
  );

  // O topo das pranchas Al-S7: fechar à esquerda, o título e "Helena · todo mês" no meio.
  const header = (
    <header className="grid grid-cols-[44px_1fr_44px] items-center gap-2">
      <Link
        href="/"
        aria-label="Fechar"
        className="anim-press flex h-11 w-11 items-center justify-center rounded-field bg-muted text-foreground"
      >
        <X size={18} aria-hidden />
      </Link>
      <div className="min-w-0 text-center">
        <h1 className="truncate font-display text-base font-bold">{form.title}</h1>
        <p className="truncate text-sm text-muted-foreground">{questionnaireHeaderLine(form)}</p>
      </div>
      <span aria-hidden />
    </header>
  );

  const footnote = (text: string) => (
    <p className="text-center text-xs text-muted-foreground">{text}</p>
  );

  // Ícone grande no meio (Al-S7c e Al-S7d).
  const bigIcon = (tone: 'success' | 'warning', icon: ReactNode) => (
    <span
      aria-hidden
      className={cn(
        'flex h-16 w-16 items-center justify-center rounded-[20px]',
        tone === 'success'
          ? 'bg-[hsl(var(--success)/0.15)] text-success'
          : 'bg-[hsl(var(--warning)/0.15)] text-warning',
      )}
    >
      {icon}
    </span>
  );

  if (stage === 'overdue') {
    return (
      <DockedPage className="px-4 pt-2">
        {header}
        <section className="flex flex-1 flex-col items-center justify-center gap-3 pb-10 text-center">
          {bigIcon('warning', <Clock size={28} />)}
          <h2 className="font-display text-2xl font-bold">{QUESTIONNAIRE_COPY.overdueTitle}</h2>
          <p className="max-w-sm text-sm text-muted-foreground">{overdueLine(form, TZ)}</p>
        </section>
        <DockedAction>
          <div className="flex w-full flex-col gap-2">
            <button
              type="button"
              className={cn(pill, 'w-full flex-none bg-brand text-brand-foreground')}
              onClick={() => setStage('answer')}
            >
              {QUESTIONNAIRE_COPY.answerAnyway}
            </button>
            <Link
              href="/"
              className={cn(pill, 'w-full flex-none border border-border text-foreground')}
            >
              {QUESTIONNAIRE_COPY.notNow}
            </Link>
          </div>
        </DockedAction>
      </DockedPage>
    );
  }

  if (stage === 'sent') {
    const next = nextRecurrenceLine(result, TZ);
    return (
      <DockedPage className="px-4 pt-2">
        {header}
        <section className="flex flex-1 flex-col items-center justify-center gap-3 pb-10 text-center">
          {bigIcon('success', <Check size={30} />)}
          <h2 className="font-display text-2xl font-bold">{sentConfirmation(result)}</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            {justSent ? sentBody(result) : QUESTIONNAIRE_COPY.alreadySent}
          </p>
          {result.late && (
            <p className="text-xs text-warning">
              Chegou depois do prazo: a equipe vê como atrasado.
            </p>
          )}
          {next && (
            <span className="mt-1 inline-flex items-center gap-2 rounded-pill bg-muted px-4 py-2.5 text-sm">
              <Repeat size={15} aria-hidden className="text-muted-foreground" />
              {next}
            </span>
          )}
        </section>
        <DockedAction>
          <button
            type="button"
            className={cn(pill, 'bg-muted text-foreground')}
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
        {header}
        {offlineBanner}
        <h2 className="font-display text-2xl font-bold">{QUESTIONNAIRE_COPY.reviewTitle}</h2>
        <ul aria-label="Suas respostas" className="divide-y divide-subtle rounded-card bg-card">
          {summaryRows(form.questions, answers).map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3.5">
              <span className="min-w-0 flex-1 space-y-0.5">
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
                className="anim-press shrink-0 px-1 py-2 text-sm font-bold text-brand"
              >
                {QUESTIONNAIRE_COPY.edit}
              </button>
            </li>
          ))}
        </ul>
        <DockedAction>
          <div className="flex w-full flex-col gap-2">
            <button
              type="button"
              disabled={submit.isPending}
              onClick={sendNow}
              className={cn(pill, 'w-full flex-none bg-brand text-brand-foreground')}
            >
              {submit.isPending ? 'Enviando…' : `Enviar para ${quem}`}
            </button>
            {footnote(questionnaireAudience(form))}
          </div>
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

  const last = returnToSummary || index >= total - 1;
  return (
    <DockedPage className="px-4 pt-2">
      {header}
      {offlineBanner}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{questionCounter(index, total)}</span>
          <span aria-live="polite">
            {saved === 'idle' ? QUESTIONNAIRE_COPY.draftAuto : QUESTIONNAIRE_COPY.draftSaved}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div
            className="h-full rounded-full bg-brand transition-[width] duration-300"
            style={{ width: `${((index + 1) / total) * 100}%` }}
          />
        </div>
      </div>
      {form.intro && index === 0 && <p className="text-sm text-muted-foreground">{form.intro}</p>}
      <section key={question.id} className="anim-fade space-y-2 pt-2">
        <p className="text-xs font-bold uppercase tracking-wider text-brand">
          {questionEyebrow(question)}
        </p>
        <QuestionField question={question} value={answers[question.id]} onChange={setAnswer} />
      </section>
      <DockedAction>
        <div className="flex w-full flex-col gap-2">
          <div className="flex gap-2">
            <button
              type="button"
              aria-label={QUESTIONNAIRE_COPY.back}
              disabled={index === 0 || returnToSummary}
              className={cn(pill, 'w-14 flex-none bg-muted text-foreground')}
              onClick={() => setIndex(index - 1)}
            >
              <ArrowLeft size={18} aria-hidden />
            </button>
            <button
              type="button"
              disabled={!canGoNext(question, answers)}
              onClick={goNext}
              className={cn(pill, 'bg-brand text-brand-foreground')}
            >
              {last ? QUESTIONNAIRE_COPY.review : QUESTIONNAIRE_COPY.next}
            </button>
          </div>
          {footnote(answerFootnote(form))}
        </div>
      </DockedAction>
    </DockedPage>
  );
}
