'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Bell, Smartphone, Trash2 } from 'lucide-react';
import {
  QUESTION_TYPE_OPTIONS,
  RECURRENCE_OPTIONS,
  contentApi,
  emptyQuestion,
  moveQuestion,
  questionDraftToInput,
  questionTypeLabel,
  questionnaireDraftErrors,
  questionnaireStatsLine,
  questionnairesPanelApi,
  responseStatusLabel,
  shortDate,
  type DraftQuestion,
  type QuestionnaireRecurrence,
  type QuestionnaireView,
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
import { Checkbox, Chip, Segmented, Switch } from '@/components/ui/selection';
import { Skeleton } from '@/components/ui/skeleton';

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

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

/**
 * Um questionário no painel (#391, Pn-29 e Pn-29b): o construtor (nome,
 * perguntas por tipo, reordenar e remover, recorrência, ligar a um plano,
 * quem vê, prazo, prévia no app) e, depois de enviado, quem respondeu em cada
 * envio, com o lembrete de 2 dias e o caminho para a ficha.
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
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState(false);
  const [removing, setRemoving] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(q));
  const errors = questionnaireDraftErrors(draft);
  const plans = useQuery({
    queryKey: orgKeys.contentPlans(groupId),
    queryFn: () => contentApi.plans(groupId),
  });
  const workoutPlans = (plans.data ?? []).filter((p) => p.kind === 'WORKOUT');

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

  const setQuestion = (i: number, patch: Partial<DraftQuestion>) =>
    setDraft((d) => ({
      ...d,
      questions: d.questions.map((x, j) => (j === i ? { ...x, ...patch } : x)),
    }));
  const locked = !q.canEdit;

  return (
    <div className="space-y-4">
      <PanelPageHead
        title={q.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusChip
              label={q.status === 'SENT' ? 'Enviado' : 'Rascunho'}
              tone={q.status === 'SENT' ? 'ok' : 'muted'}
            />
            {q.templateKey && (
              <span>modelo {q.templateKey === 'par-q' ? 'PAR-Q' : q.templateKey}</span>
            )}
            {!q.mine && q.authorName && <span>de {q.authorName}</span>}
          </span>
        }
        action={
          <>
            <Button variant="outline" onClick={() => setPreview(true)}>
              <Smartphone size={16} aria-hidden /> Prévia no app
            </Button>
            {q.canEdit && (
              <Button
                variant="outline"
                disabled={!dirty || errors.length > 0 || save.isPending}
                onClick={() => save.mutate()}
              >
                {save.isPending ? 'Salvando…' : 'Salvar'}
              </Button>
            )}
            <Button
              disabled={dirty}
              onClick={() => setSending(true)}
              title={dirty ? 'Salve antes de enviar' : undefined}
            >
              Enviar
            </Button>
          </>
        }
      />
      {locked && (
        <p className="text-sm text-muted-foreground">
          Só quem montou, ou o dono, muda este questionário. Você pode enviar.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="perguntas" className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold">Nome</span>
            <Input
              value={draft.title}
              maxLength={80}
              disabled={locked}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <h2 id="perguntas" className="text-sm font-semibold">
            Perguntas · {draft.questions.length}
          </h2>
          <ol className="space-y-2">
            {draft.questions.map((x, i) => (
              <li key={i} className="space-y-2 rounded-2xl border border-subtle bg-card p-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-muted-foreground">{i + 1}</span>
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
                    {questionTypeLabel(x.type)}
                  </span>
                  <span className="flex-1" />
                  {!locked && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Subir a pergunta ${i + 1}`}
                        disabled={i === 0}
                        onClick={() =>
                          setDraft({ ...draft, questions: moveQuestion(draft.questions, i, -1) })
                        }
                      >
                        <ArrowUp size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Descer a pergunta ${i + 1}`}
                        disabled={i === draft.questions.length - 1}
                        onClick={() =>
                          setDraft({ ...draft, questions: moveQuestion(draft.questions, i, 1) })
                        }
                      >
                        <ArrowDown size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Remover a pergunta ${i + 1}`}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            questions: draft.questions.filter((_, j) => j !== i),
                          })
                        }
                      >
                        <Trash2 size={16} />
                      </Button>
                    </>
                  )}
                </div>
                <Input
                  aria-label={`Pergunta ${i + 1}`}
                  value={x.text}
                  maxLength={200}
                  disabled={locked}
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
                          disabled={locked}
                          onChange={(e) =>
                            setQuestion(i, {
                              options: x.options.map((y, m) => (m === k ? e.target.value : y)),
                            })
                          }
                        />
                        {!locked && x.options.length > 2 && (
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
                    {!locked && x.options.length < 8 && (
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
                      disabled={locked}
                      onChange={(e) => setQuestion(i, { minLabel: e.target.value || null })}
                      placeholder="1 = …"
                    />
                    <Input
                      aria-label="Rótulo do 5"
                      value={x.maxLabel ?? ''}
                      maxLength={30}
                      disabled={locked}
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
                    disabled={locked}
                    onChange={(e) => setQuestion(i, { unit: e.target.value || null })}
                    placeholder="Unidade (kg, h, treinos)"
                    className="max-w-56"
                  />
                )}
                <div className="flex flex-wrap gap-4">
                  <Switch
                    label="Obrigatória"
                    checked={x.required}
                    disabled={locked}
                    onCheckedChange={(v) => setQuestion(i, { required: v })}
                  />
                  {x.type === 'YES_NO' && (
                    <Switch
                      label="“Sim” avisa em Para revisar"
                      checked={x.alertOnYes}
                      disabled={locked}
                      onCheckedChange={(v) => setQuestion(i, { alertOnYes: v })}
                    />
                  )}
                </div>
              </li>
            ))}
          </ol>
          {!locked && (
            <div className="space-y-1.5">
              <span className="text-sm font-semibold">Adicionar pergunta</span>
              <div className="flex flex-wrap gap-2">
                {QUESTION_TYPE_OPTIONS.map((t) => (
                  <Chip
                    key={t.type}
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, questions: [...draft.questions, emptyQuestion(t.type)] })
                    }
                  >
                    + {t.label}
                  </Chip>
                ))}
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

        <aside className="space-y-4 rounded-2xl border border-subtle bg-card p-4">
          <div className="space-y-1.5">
            <span className="text-sm font-semibold">Recorrência</span>
            <Segmented
              label="Recorrência"
              options={RECURRENCE_OPTIONS}
              value={draft.recurrence}
              onChange={(v) => !locked && setDraft({ ...draft, recurrence: v })}
            />
            <p className="text-xs text-muted-foreground">
              Mensal volta no mesmo dia do mês seguinte.
            </p>
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold">Ligar a um plano</span>
            <select
              aria-label="Ligar a um plano"
              value={draft.linkedPlanId ?? ''}
              disabled={locked}
              onChange={(e) => setDraft({ ...draft, linkedPlanId: e.target.value || null })}
              className="h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
            >
              <option value="">Nenhum</option>
              {workoutPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <span className="block text-xs text-muted-foreground">
              Aparece no fim de cada treino do plano, sempre com “Pular”.
            </span>
          </label>
          <div className="space-y-1.5">
            <span className="text-sm font-semibold">Quem vê as respostas</span>
            <Switch
              label="Também a equipe que acompanha a pessoa"
              checked={!draft.visibleToAuthorOnly}
              disabled={locked}
              onCheckedChange={(v) => setDraft({ ...draft, visibleToAuthorOnly: !v })}
            />
            <p className="text-xs text-muted-foreground">
              {draft.visibleToAuthorOnly
                ? 'Só quem enviou lê.'
                : 'Quem enviou e a equipe com vínculo com a pessoa.'}{' '}
              Dado de saúde: nunca entra em relatório da comunidade.
            </p>
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold">Prazo para responder</span>
            <span className="flex items-center gap-2">
              <Input
                type="number"
                min={1}
                max={30}
                value={String(draft.dueDays)}
                disabled={locked}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    dueDays: Math.min(30, Math.max(1, Number(e.target.value) || 1)),
                  })
                }
                className="w-20"
              />
              <span className="text-sm text-muted-foreground">dias</span>
            </span>
          </label>
          {q.canEdit && (
            <Button variant="ghost" className="text-danger" onClick={() => setRemoving(true)}>
              <Trash2 size={16} aria-hidden /> Apagar questionário
            </Button>
          )}
        </aside>
      </div>

      {q.status === 'SENT' && <Responses groupId={groupId} id={q.id} />}

      <SendDialog groupId={groupId} id={q.id} open={sending} onOpenChange={setSending} />
      <PreviewDialog
        open={preview}
        onOpenChange={setPreview}
        title={draft.title}
        questions={draft.questions}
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
          <b className="font-display text-lg">{title || 'Questionário'}</b>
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

function Responses({ groupId, id }: { groupId: string; id: string }) {
  const r = useQuery({
    queryKey: questionnaireKeys.responses(groupId, id),
    queryFn: () => questionnairesPanelApi.responses(groupId, id),
  });
  if (r.isPending) return <Skeleton className="h-32 rounded-2xl bg-card" />;
  if (r.isError) return <p className="text-sm text-warning">Não deu para carregar as respostas.</p>;
  if (r.data.dispatches.length === 0 && r.data.postWorkout.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Você ainda não enviou este questionário. Os envios de outra pessoa da equipe ficam com ela.
      </p>
    );
  }
  return (
    <section aria-labelledby="respostas" className="space-y-3">
      <h2 id="respostas" className="text-sm font-semibold">
        Respostas
      </h2>
      {r.data.dispatches.map((d) => (
        <div key={d.id} className="space-y-2 rounded-2xl border border-subtle bg-card p-4">
          <div className="flex flex-wrap items-baseline gap-2">
            <b className="text-sm">{shortDate(d.sentAt, TZ)}</b>
            <span className="text-xs text-muted-foreground">{questionnaireStatsLine(d.stats)}</span>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Bell size={13} aria-hidden /> Lembrete automático em {r.data.reminderAfterDays} dias
            para quem não respondeu
            {d.dueAt ? ` · prazo ${shortDate(d.dueAt, TZ)}` : ''}
            {d.nextAt ? ` · próximo envio ${shortDate(d.nextAt, TZ)}` : ''}
          </p>
          <PeopleList groupId={groupId} people={d.people} />
        </div>
      ))}
      {r.data.postWorkout.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-subtle bg-card p-4">
          <b className="text-sm">No fim do treino</b>
          <PeopleList groupId={groupId} people={r.data.postWorkout} />
        </div>
      )}
    </section>
  );
}

function PeopleList({
  groupId,
  people,
}: {
  groupId: string;
  people: {
    responseId: string;
    membershipId: string | null;
    name: string;
    status: 'PENDING' | 'DRAFT' | 'SUBMITTED' | 'SKIPPED';
    late: boolean;
    remindedAt: string | null;
  }[];
}) {
  return (
    <ul className="divide-y divide-subtle">
      {people.map((p) => {
        const st = responseStatusLabel(p);
        return (
          <li key={p.responseId} className="flex items-center gap-3 py-2">
            <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
            {p.remindedAt && p.status !== 'SUBMITTED' && (
              <span className="text-xs text-muted-foreground">lembrado</span>
            )}
            <StatusChip label={st.label} tone={st.tone} />
            {p.membershipId && p.status === 'SUBMITTED' && (
              <Link
                href={`/org/${groupId}/members/${p.membershipId}?resposta=${p.responseId}`}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Abrir na ficha
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
