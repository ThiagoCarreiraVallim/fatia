'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Bell,
  CheckSquare,
  Hash,
  LayoutTemplate,
  List,
  SlidersHorizontal,
  Send,
  Smartphone,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import {
  QUESTION_TYPE_OPTIONS,
  RECURRENCE_OPTIONS,
  contentApi,
  emptyQuestion,
  initialsOf,
  moveQuestion,
  questionDraftToInput,
  questionTypeLabel,
  questionnaireDraftErrors,
  questionnaireStatsLine,
  questionnairesPanelApi,
  responseStatusLabel,
  shortDate,
  type DraftQuestion,
  type QuestionType,
  type QuestionnaireRecurrence,
  type QuestionnaireTemplateView,
  type QuestionnaireView,
  type ResponsePersonRow,
  type SnapshotQuestion,
} from '@fatia/api-client';
import { orgKeys } from '@/components/community/query-keys';
import { questionnaireKeys } from '@/components/org/questionnaire-keys';
import { useOrgGroup } from '@/components/org/org-shell';
import { PanelPageHead, StatusChip } from '@/components/org/panel-bits';
import { apiErrorText } from '@/components/org/seat-forms';
import { QuestionField } from '@/components/questionnaires/question-field';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Checkbox, Chip, Switch } from '@/components/ui/selection';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** O ícone de cada tipo, na lista e no "Adicionar pergunta" (Pn-29). */
const TYPE_ICON: Record<QuestionType, LucideIcon> = {
  SCALE: SlidersHorizontal,
  NUMBER: Hash,
  CHOICE: List,
  YES_NO: CheckSquare,
  TEXT: AlignLeft,
};

type Draft = {
  title: string;
  recurrence: QuestionnaireRecurrence;
  linkedPlanId: string | null;
  visibleToAuthorOnly: boolean;
  dueDays: number;
  questions: DraftQuestion[];
};

const toDraft = (q: QuestionnaireView): Draft => ({
  title: q.title,
  recurrence: q.recurrence,
  linkedPlanId: q.linkedPlan?.id ?? null,
  visibleToAuthorOnly: q.visibleToAuthorOnly,
  dueDays: q.dueDays,
  questions: q.questions.map(({ id: _id, position: _p, ...x }) => x),
});

/** "escala · 1 a 5 · obrigatória", a linha de baixo de cada pergunta (Pn-29). */
function questionHint(x: DraftQuestion): string {
  const detalhe =
    x.type === 'SCALE'
      ? '1 a 5'
      : x.type === 'CHOICE'
        ? x.options.filter((o) => o.trim()).join(' · ') || 'sem opções'
        : x.type === 'NUMBER'
          ? (x.unit ?? null)
          : x.type === 'YES_NO' && x.alertOnYes
            ? '“Sim” avisa em Para revisar'
            : null;
  return [questionTypeLabel(x.type).toLowerCase(), detalhe, x.required ? 'obrigatória' : null]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Um questionário no painel (#391, Pn-29 e Pn-29b): à esquerda a lista de
 * perguntas (tocar numa abre a edição dela), "Adicionar pergunta" por tipo e o
 * "Usar modelo"; à direita a recorrência, ligar a um plano, quem vê e, depois de
 * enviado, quem respondeu, com o lembrete de 2 dias e o caminho para a ficha.
 */
export default function OrgQuestionnairePage() {
  const { id } = useParams<{ id: string }>();
  const g = useOrgGroup();
  const q = useQuery({
    queryKey: questionnaireKeys.one(g.id, id),
    queryFn: () => questionnairesPanelApi.get(g.id, id),
  });
  if (q.isPending) return <Skeleton className="h-96 rounded-2xl bg-card" />;
  if (q.isError) {
    return (
      <EmptyState
        title="Não deu para abrir o questionário"
        action={
          <Button variant="outline" onClick={() => q.refetch()}>
            Tentar novamente
          </Button>
        }
      />
    );
  }
  return <Editor key={q.data.updatedAt} groupId={g.id} q={q.data} />;
}

function Editor({ groupId, q }: { groupId: string; q: QuestionnaireView }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(() => toDraft(q));
  const [selected, setSelected] = useState(0);
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [picking, setPicking] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(q));
  const errors = questionnaireDraftErrors(draft);
  const locked = !q.canEdit;
  const plans = useQuery({
    queryKey: orgKeys.contentPlans(groupId),
    queryFn: () => contentApi.plans(groupId),
  });
  const workoutPlans = (plans.data ?? []).filter((p) => p.kind === 'WORKOUT');
  const linkedTitle =
    workoutPlans.find((p) => p.id === draft.linkedPlanId)?.title ?? q.linkedPlan?.title ?? null;

  const save = useMutation({
    mutationFn: () =>
      questionnairesPanelApi.update(groupId, q.id, {
        title: draft.title.trim(),
        recurrence: draft.recurrence,
        linkedPlanId: draft.linkedPlanId,
        visibleToAuthorOnly: draft.visibleToAuthorOnly,
        dueDays: draft.dueDays,
        questions: draft.questions.map(questionDraftToInput),
      }),
    onSuccess: (v) => {
      qc.setQueryData(questionnaireKeys.one(groupId, q.id), v);
      void qc.invalidateQueries({ queryKey: questionnaireKeys.list(groupId) });
      toast('Questionário salvo.');
    },
    onError: (e) => toast(apiErrorText(e, 'Não deu para salvar agora.')),
  });
  const remove = useMutation({
    mutationFn: () => questionnairesPanelApi.remove(groupId, q.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: questionnaireKeys.list(groupId) });
      router.push(`/org/${groupId}/questionnaires`);
    },
    onError: (e) => toast(apiErrorText(e, 'Não deu para apagar agora.')),
  });

  const set = (patch: Partial<Draft>) => !locked && setDraft((d) => ({ ...d, ...patch }));
  const setQuestion = (i: number, patch: Partial<DraftQuestion>) =>
    set({ questions: draft.questions.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i: number, delta: -1 | 1) => {
    set({ questions: moveQuestion(draft.questions, i, delta) });
    setSelected(Math.max(0, Math.min(draft.questions.length - 1, i + delta)));
  };
  const add = (type: QuestionType) => {
    set({ questions: [...draft.questions, emptyQuestion(type)] });
    setSelected(draft.questions.length);
  };
  const applyTemplate = (t: QuestionnaireTemplateView) => {
    set({
      questions: t.questions.map((x) => ({
        ...emptyQuestion(x.type),
        ...x,
        options: x.options ?? [],
      })),
      recurrence: t.recurrence,
    });
    setSelected(0);
    setPicking(false);
    toast(`Perguntas do modelo ${t.title}. Salve para valer.`);
  };

  return (
    <div className="space-y-4">
      <PanelPageHead
        title={q.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>Questionário{q.authorName ? ` · por ${q.authorName.split(/\s+/)[0]}` : ''}</span>
            <StatusChip
              label={q.status === 'SENT' ? 'enviado' : 'rascunho'}
              tone={q.status === 'SENT' ? 'ok' : 'info'}
            />
          </span>
        }
        action={
          <>
            <Button variant="outline" size="bar" onClick={() => setPreview(true)}>
              <Smartphone aria-hidden /> Prévia no app
            </Button>
            {q.canEdit && (
              <Button
                variant="outline"
                size="bar"
                disabled={!dirty || errors.length > 0 || save.isPending}
                onClick={() => save.mutate()}
              >
                {save.isPending ? 'Salvando…' : 'Salvar'}
              </Button>
            )}
            <Button
              size="bar"
              disabled={dirty}
              onClick={() => setSending(true)}
              title={dirty ? 'Salve antes de enviar' : undefined}
            >
              <Send aria-hidden /> Enviar
            </Button>
          </>
        }
      />
      {locked && (
        <p className="text-sm text-muted-foreground">
          Só quem montou, ou o dono, muda este questionário. Você pode enviar.
        </p>
      )}

      {!locked && (
        <div className="flex flex-col gap-3 rounded-2xl border border-subtle bg-card px-4 py-3 sm:flex-row sm:items-center">
          <LayoutTemplate size={18} aria-hidden className="shrink-0 text-muted-foreground" />
          <p className="min-w-0 flex-1 text-sm">
            <b>Modelos prontos:</b>{' '}
            <span className="text-muted-foreground">
              anamnese (18 perguntas), PAR-Q, check-in mensal e pós-treino. Edite à vontade.
            </span>
          </p>
          <Button variant="outline" onClick={() => setPicking(true)}>
            Usar modelo
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section
          aria-labelledby="perguntas"
          className="min-w-0 space-y-3 rounded-2xl border border-subtle bg-card p-4"
        >
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold">Nome</span>
            <Input
              value={draft.title}
              maxLength={80}
              disabled={locked}
              onChange={(e) => set({ title: e.target.value })}
            />
          </label>
          <div className="flex items-baseline justify-between">
            <h2 id="perguntas" className="text-base font-semibold">
              Perguntas · {draft.questions.length}
            </h2>
            <span className="text-xs text-muted-foreground">uma por vez no app</span>
          </div>
          <ol className="divide-y divide-subtle border-y border-subtle">
            {draft.questions.map((x, i) => {
              const Icon = TYPE_ICON[x.type];
              const on = selected === i;
              return (
                <li
                  key={i}
                  className={cn(on && 'bg-primary/5 shadow-[inset_2px_0_0_hsl(var(--primary))]')}
                >
                  <button
                    type="button"
                    aria-expanded={on}
                    onClick={() => setSelected(i)}
                    className="flex w-full items-center gap-3 px-2 py-2.5 text-left"
                  >
                    <span className="w-5 text-center text-xs text-muted-foreground">{i + 1}</span>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <Icon size={15} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-sm">{x.text || 'Pergunta sem texto'}</b>
                      <span className="block truncate text-xs text-muted-foreground">
                        {questionHint(x)}
                      </span>
                    </span>
                  </button>
                  {on && !locked && (
                    <div className="space-y-2 px-2 pb-3 pl-10">
                      <Input
                        aria-label={`Pergunta ${i + 1}`}
                        value={x.text}
                        maxLength={200}
                        placeholder="Escreva a pergunta"
                        onChange={(e) => setQuestion(i, { text: e.target.value })}
                      />
                      {x.type === 'CHOICE' && (
                        <div className="space-y-1.5">
                          {x.options.map((o, k) => (
                            <div key={k} className="flex items-center gap-2">
                              <Input
                                aria-label={`Opção ${k + 1} da pergunta ${i + 1}`}
                                value={o}
                                maxLength={60}
                                onChange={(e) =>
                                  setQuestion(i, {
                                    options: x.options.map((y, m) =>
                                      m === k ? e.target.value : y,
                                    ),
                                  })
                                }
                              />
                              {x.options.length > 2 && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Tirar a opção ${k + 1}`}
                                  onClick={() =>
                                    setQuestion(i, { options: x.options.filter((_, m) => m !== k) })
                                  }
                                >
                                  <Trash2 size={14} />
                                </Button>
                              )}
                            </div>
                          ))}
                          {x.options.length < 8 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setQuestion(i, { options: [...x.options, ''] })}
                            >
                              + Opção
                            </Button>
                          )}
                        </div>
                      )}
                      {x.type === 'SCALE' && (
                        <div className="grid grid-cols-2 gap-2">
                          <Input
                            aria-label="Rótulo do 1"
                            value={x.minLabel ?? ''}
                            maxLength={30}
                            onChange={(e) => setQuestion(i, { minLabel: e.target.value || null })}
                            placeholder="1 = …"
                          />
                          <Input
                            aria-label="Rótulo do 5"
                            value={x.maxLabel ?? ''}
                            maxLength={30}
                            onChange={(e) => setQuestion(i, { maxLabel: e.target.value || null })}
                            placeholder="5 = …"
                          />
                        </div>
                      )}
                      {x.type === 'NUMBER' && (
                        <Input
                          aria-label="Unidade"
                          value={x.unit ?? ''}
                          maxLength={12}
                          onChange={(e) => setQuestion(i, { unit: e.target.value || null })}
                          placeholder="Unidade (kg, h, treinos)"
                          className="max-w-56"
                        />
                      )}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                        <span className="flex items-center gap-2 text-sm">
                          <Switch
                            label="Obrigatória"
                            checked={x.required}
                            onCheckedChange={(v) => setQuestion(i, { required: v })}
                          />
                          <span aria-hidden>Obrigatória</span>
                        </span>
                        {x.type === 'YES_NO' && (
                          <span className="flex items-center gap-2 text-sm">
                            <Switch
                              label="“Sim” avisa em Para revisar"
                              checked={x.alertOnYes}
                              onCheckedChange={(v) => setQuestion(i, { alertOnYes: v })}
                            />
                            <span aria-hidden>“Sim” avisa em Para revisar</span>
                          </span>
                        )}
                        <span className="flex-1" />
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Subir a pergunta ${i + 1}`}
                          disabled={i === 0}
                          onClick={() => move(i, -1)}
                        >
                          <ArrowUp size={16} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Descer a pergunta ${i + 1}`}
                          disabled={i === draft.questions.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          <ArrowDown size={16} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Remover a pergunta ${i + 1}`}
                          onClick={() => {
                            set({ questions: draft.questions.filter((_, j) => j !== i) });
                            setSelected(Math.max(0, i - 1));
                          }}
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          {!locked && (
            <div className="space-y-1.5">
              <span className="text-sm text-muted-foreground">Adicionar pergunta</span>
              <div className="flex flex-wrap gap-2">
                {QUESTION_TYPE_OPTIONS.map((t) => {
                  const Icon = TYPE_ICON[t.type];
                  return (
                    <Chip key={t.type} type="button" onClick={() => add(t.type)}>
                      <Icon size={14} aria-hidden /> {t.label.toLowerCase()}
                    </Chip>
                  );
                })}
              </div>
            </div>
          )}
          {errors.length > 0 && dirty && (
            <ul className="space-y-0.5 text-xs text-warning">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </section>

        <aside className="min-w-0 space-y-4">
          <div className="space-y-4 rounded-2xl border border-subtle bg-card p-4">
            <div className="space-y-2">
              <span className="text-sm text-muted-foreground">Recorrência</span>
              <div role="radiogroup" aria-label="Recorrência" className="flex flex-wrap gap-2">
                {RECURRENCE_OPTIONS.map((o) => (
                  <Chip
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={draft.recurrence === o.value}
                    selected={draft.recurrence === o.value}
                    disabled={locked}
                    onClick={() => set({ recurrence: o.value })}
                  >
                    {o.label}
                  </Chip>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Todo mês volta no mesmo dia do mês seguinte.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-start gap-3">
                <span className="min-w-0 flex-1">
                  <b className="block text-sm">Ligar a um plano</b>
                  <span className="block text-xs text-muted-foreground">
                    {`aparece no fim de cada treino${linkedTitle ? ` do ${linkedTitle}` : ' do plano'}, com “Pular”`}
                  </span>
                </span>
                <Switch
                  label="Ligar a um plano"
                  checked={draft.linkedPlanId !== null}
                  disabled={locked || workoutPlans.length === 0}
                  onCheckedChange={(v) =>
                    set({ linkedPlanId: v ? (workoutPlans[0]?.id ?? null) : null })
                  }
                />
              </div>
              {draft.linkedPlanId !== null && (
                <select
                  aria-label="Plano ligado"
                  value={draft.linkedPlanId}
                  disabled={locked}
                  onChange={(e) => set({ linkedPlanId: e.target.value })}
                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                >
                  {workoutPlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="space-y-2 rounded-xl border border-subtle p-3">
              <b className="block text-sm">Quem vê as respostas</b>
              <p className="text-xs text-muted-foreground">
                {draft.visibleToAuthorOnly
                  ? `Só quem pediu${q.authorName ? ` (${q.authorName.split(/\s+/)[0]})` : ''}.`
                  : 'Quem pediu e a equipe com vínculo com a pessoa.'}{' '}
                Respostas sobre saúde não vão para relatórios de grupo.
              </p>
              <Switch
                label="Também a equipe que acompanha"
                checked={!draft.visibleToAuthorOnly}
                disabled={locked}
                onCheckedChange={(v) => set({ visibleToAuthorOnly: !v })}
              />
            </div>
            <label className="flex items-center gap-2">
              <span className="flex-1 text-sm">Prazo para responder</span>
              <Input
                type="number"
                min={1}
                max={30}
                value={String(draft.dueDays)}
                disabled={locked}
                onChange={(e) =>
                  set({ dueDays: Math.min(30, Math.max(1, Number(e.target.value) || 1)) })
                }
                className="w-20"
              />
              <span className="text-sm text-muted-foreground">dias</span>
            </label>
          </div>

          <Responses groupId={groupId} id={q.id} sent={q.status === 'SENT'} />

          {q.canEdit && (
            <Button variant="ghost" className="text-danger" onClick={() => setRemoving(true)}>
              <Trash2 size={16} aria-hidden /> Apagar questionário
            </Button>
          )}
        </aside>
      </div>

      <SendDialog groupId={groupId} id={q.id} open={sending} onOpenChange={setSending} />
      <PreviewDialog
        open={preview}
        onOpenChange={setPreview}
        title={draft.title}
        questions={draft.questions}
      />
      <TemplateDialog
        groupId={groupId}
        open={picking}
        onOpenChange={setPicking}
        onPick={applyTemplate}
      />
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title="Apagar este questionário?"
        description="Os envios e as respostas saem junto. Não dá para desfazer."
        confirmLabel="Apagar"
        pendingLabel="Apagando…"
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}

function TemplateDialog({
  groupId,
  open,
  onOpenChange,
  onPick,
}: {
  groupId: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPick: (t: QuestionnaireTemplateView) => void;
}) {
  const templates = useQuery({
    queryKey: questionnaireKeys.templates(groupId),
    queryFn: () => questionnairesPanelApi.templates(groupId),
    enabled: open,
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Usar modelo</DialogTitle>
        <DialogDescription>
          As perguntas do modelo trocam as de agora. Nada muda até salvar.
        </DialogDescription>
        {templates.isPending ? (
          <Skeleton className="h-32 rounded-xl bg-muted" />
        ) : (
          <ul className="space-y-2">
            {templates.data?.map((t) => (
              <li key={t.key}>
                <button
                  type="button"
                  onClick={() => onPick(t)}
                  className="flex w-full flex-col items-start gap-0.5 rounded-xl border border-subtle p-3 text-left hover:bg-accent/40"
                >
                  <span className="text-sm font-semibold">{`${t.title} · ${t.questionCount} perguntas`}</span>
                  <span className="text-xs text-muted-foreground">{t.description}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SendDialog({
  groupId,
  id,
  open,
  onOpenChange,
}: {
  groupId: string;
  id: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const people = useQuery({
    queryKey: questionnaireKeys.recipients(groupId),
    queryFn: () => questionnairesPanelApi.recipients(groupId),
    enabled: open,
  });
  const send = useMutation({
    mutationFn: () => questionnairesPanelApi.send(groupId, id, selected),
    onSuccess: (r) => {
      toast(r.sent === 1 ? 'Enviado para 1 aluno.' : `Enviado para ${r.sent} alunos.`);
      setSelected([]);
      onOpenChange(false);
      void qc.invalidateQueries({ queryKey: questionnaireKeys.one(groupId, id) });
      void qc.invalidateQueries({ queryKey: questionnaireKeys.responses(groupId, id) });
      void qc.invalidateQueries({ queryKey: questionnaireKeys.list(groupId) });
    },
    onError: (e) => toast(apiErrorText(e, 'Não deu para enviar agora.')),
  });
  const lista = people.data?.recipients ?? [];
  const mine = lista.filter((p) => p.accompaniedByMe).map((p) => p.membershipId);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Enviar questionário</DialogTitle>
        <DialogDescription>
          Chega como aviso e em Para você. Quem não responde em 2 dias recebe um lembrete.
        </DialogDescription>
        <div className="flex flex-wrap gap-2">
          {mine.length > 0 && (
            <Chip
              type="button"
              tone="primary"
              onClick={() => setSelected([...new Set([...selected, ...mine])])}
            >
              Todos que eu acompanho ({mine.length})
            </Chip>
          )}
          {lista.length > 0 && (
            <Chip type="button" onClick={() => setSelected(lista.map((p) => p.membershipId))}>
              Todos ({lista.length})
            </Chip>
          )}
        </div>
        {people.isPending ? (
          <Skeleton className="h-32 rounded-xl bg-muted" />
        ) : lista.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ninguém com vínculo com você nesta comunidade ainda.
          </p>
        ) : (
          <ul
            aria-label="Quem pode receber"
            className="max-h-72 divide-y divide-subtle overflow-y-auto rounded-xl border border-subtle"
          >
            {lista.map((p) => (
              <li key={p.membershipId} className="flex items-center gap-3 px-3 py-2.5">
                <Checkbox
                  label={p.name}
                  checked={selected.includes(p.membershipId)}
                  onCheckedChange={() =>
                    setSelected((s) =>
                      s.includes(p.membershipId)
                        ? s.filter((x) => x !== p.membershipId)
                        : [...s, p.membershipId],
                    )
                  }
                />
                <span className="text-sm">{p.name}</span>
                {p.accompaniedByMe && (
                  <span className="text-xs text-muted-foreground">acompanho</span>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button disabled={selected.length === 0 || send.isPending} onClick={() => send.mutate()}>
            {send.isPending
              ? 'Enviando…'
              : selected.length === 1
                ? 'Enviar para 1 pessoa'
                : `Enviar para ${selected.length} pessoas`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PreviewDialog({
  open,
  onOpenChange,
  title,
  questions,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  questions: DraftQuestion[];
}) {
  const [i, setI] = useState(0);
  const snap: SnapshotQuestion[] = useMemo(
    () => questions.map((x, k) => ({ ...x, id: `p${k}`, text: x.text || 'Pergunta sem texto' })),
    [questions],
  );
  const atual = snap[Math.min(i, snap.length - 1)];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogTitle>Prévia no app</DialogTitle>
        <div
          role="region"
          aria-label="Como o aluno vê"
          className="mx-auto flex h-[560px] w-[300px] max-w-full flex-col gap-4 overflow-hidden rounded-[36px] bg-background p-5 shadow-[0_0_0_8px_hsl(var(--muted)),0_0_0_9px_hsl(var(--border))]"
        >
          <b className="text-center font-display text-base">{title || 'Questionário'}</b>
          {atual ? (
            <>
              <span className="text-xs text-muted-foreground">
                Pergunta {Math.min(i, snap.length - 1) + 1} de {snap.length}
              </span>
              <QuestionField question={atual} value={undefined} onChange={() => undefined} />
              <span className="flex-1" />
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  disabled={i === 0}
                  onClick={() => setI(i - 1)}
                >
                  Voltar
                </Button>
                <Button
                  className="flex-1"
                  disabled={i >= snap.length - 1}
                  onClick={() => setI(i + 1)}
                >
                  Próxima
                </Button>
              </div>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">Sem perguntas ainda.</span>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** "respondeu 11 nov", "rascunho", "não abriu" (Pn-29b). */
function personChip(p: ResponsePersonRow) {
  const st = responseStatusLabel(p);
  if (p.status === 'SUBMITTED' && p.submittedAt) {
    return {
      label: `${p.late ? 'atrasado · ' : ''}respondeu ${shortDate(p.submittedAt, TZ)}`,
      tone: st.tone,
    };
  }
  return { label: st.label.toLowerCase(), tone: st.tone };
}

function Responses({ groupId, id, sent }: { groupId: string; id: string; sent: boolean }) {
  const r = useQuery({
    queryKey: questionnaireKeys.responses(groupId, id),
    queryFn: () => questionnairesPanelApi.responses(groupId, id),
    enabled: sent,
  });
  const body = !sent ? (
    <p className="text-sm text-muted-foreground">
      Ainda não enviado. Envie para ver as respostas aqui, por envio.
    </p>
  ) : r.isPending ? (
    <Skeleton className="h-32 rounded-xl bg-muted" />
  ) : r.isError ? (
    <p className="text-sm text-warning">Não deu para carregar as respostas.</p>
  ) : r.data.dispatches.length === 0 && r.data.postWorkout.length === 0 ? (
    <p className="text-sm text-muted-foreground">
      Você ainda não enviou este questionário. Os envios de outra pessoa da equipe ficam com ela.
    </p>
  ) : (
    <div className="space-y-4">
      {r.data.dispatches.map((d) => (
        <div key={d.id} className="space-y-2">
          <p className="text-right text-xs text-muted-foreground">
            {`${questionnaireStatsLine(d.stats)} · ${shortDate(d.sentAt, TZ)}`}
          </p>
          <PeopleList groupId={groupId} people={d.people} />
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Bell size={13} aria-hidden className="mt-0.5 shrink-0" />
            {`Lembrete automático em ${r.data.reminderAfterDays} dias para quem não respondeu`}
            {d.dueAt ? ` · prazo ${shortDate(d.dueAt, TZ)}` : ''}
            {d.nextAt ? ` · próximo envio ${shortDate(d.nextAt, TZ)}` : ''}
          </p>
        </div>
      ))}
      {r.data.postWorkout.length > 0 && (
        <div className="space-y-2">
          <b className="text-sm">No fim do treino</b>
          <PeopleList groupId={groupId} people={r.data.postWorkout} />
        </div>
      )}
    </div>
  );
  return (
    <section
      aria-labelledby="respostas"
      className="space-y-3 rounded-2xl border border-subtle bg-card p-4"
    >
      <h2 id="respostas" className="text-base font-semibold">
        Respostas
      </h2>
      {body}
    </section>
  );
}

function PeopleList({ groupId, people }: { groupId: string; people: ResponsePersonRow[] }) {
  return (
    <ul className="divide-y divide-subtle">
      {people.map((p) => {
        const chip = personChip(p);
        const linha = (
          <>
            <span
              aria-hidden
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-[11px] font-bold"
            >
              {initialsOf(p.name)}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
            {p.remindedAt && p.status !== 'SUBMITTED' && (
              <span className="text-xs text-muted-foreground">lembrado</span>
            )}
            <StatusChip label={chip.label} tone={chip.tone} />
          </>
        );
        return (
          <li key={p.responseId}>
            {p.membershipId && p.status === 'SUBMITTED' ? (
              <Link
                href={`/org/${groupId}/members/${p.membershipId}?resposta=${p.responseId}`}
                aria-label={`Abrir a resposta de ${p.name} na ficha`}
                className="flex items-center gap-3 rounded-lg py-2 hover:bg-accent/30"
              >
                {linha}
              </Link>
            ) : (
              <div className="flex items-center gap-3 py-2">{linha}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
