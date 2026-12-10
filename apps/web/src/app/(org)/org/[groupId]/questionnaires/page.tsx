'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronRight, Plus } from 'lucide-react';
import {
  groupCan,
  questionnaireStatsLine,
  questionnairesPanelApi,
  recurrenceLabel,
  type QuestionnaireListItem,
} from '@fatia/api-client';
import { questionnaireKeys } from '@/components/org/questionnaire-keys';
import { useOrgGroup } from '@/components/org/org-shell';
import { PanelPageHead, StatusChip } from '@/components/org/panel-bits';
import { apiErrorText } from '@/components/org/seat-forms';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

/**
 * Questionários (#391, Pn-29): os da comunidade, com o estado (rascunho ou
 * enviado) e, nos que quem olha enviou, quantos responderam. "Novo" começa em
 * branco ou de um modelo (anamnese, PAR-Q, check-in, pós-treino).
 */
export default function OrgQuestionnairesPage() {
  const g = useOrgGroup();
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const pode = groupCan(g, 'questionnaire.manage');
  const list = useQuery({
    queryKey: questionnaireKeys.list(g.id),
    queryFn: () => questionnairesPanelApi.list(g.id),
    enabled: pode,
  });
  const templates = useQuery({
    queryKey: questionnaireKeys.templates(g.id),
    queryFn: () => questionnairesPanelApi.templates(g.id),
    enabled: pode && picking,
  });
  const create = useMutation({
    mutationFn: (templateKey?: string) =>
      questionnairesPanelApi.create(g.id, templateKey ? { templateKey } : {}),
    onSuccess: (q) => router.push(`/org/${g.id}/questionnaires/${q.id}`),
    onError: (e) => toast(apiErrorText(e, 'Não deu para criar agora.')),
  });

  if (!pode) {
    return (
      <EmptyState
        title="Só o dono e os profissionais cuidam dos questionários"
        description="Peça ao dono da comunidade se precisar mandar um questionário."
      />
    );
  }

  return (
    <div className="space-y-4">
      <PanelPageHead
        title="Questionários"
        subtitle="Anamnese, check-in e perguntas depois do treino. Só quem pediu vê as respostas."
        action={
          <Button size="bar" onClick={() => setPicking(true)}>
            <Plus aria-hidden /> Novo questionário
          </Button>
        }
      />
      {list.isPending ? (
        <Skeleton className="h-48 rounded-2xl bg-card" />
      ) : list.isError ? (
        <EmptyState
          title="Não deu para carregar os questionários"
          action={
            <Button variant="outline" onClick={() => list.refetch()}>
              Tentar novamente
            </Button>
          }
        />
      ) : list.data.length === 0 ? (
        <EmptyState
          title="Nenhum questionário ainda"
          description="Comece de um modelo: anamnese, PAR-Q, check-in mensal ou pós-treino."
          action={<Button onClick={() => setPicking(true)}>Novo questionário</Button>}
        />
      ) : (
        <ul
          aria-label="Questionários"
          className="divide-y divide-subtle rounded-2xl border border-subtle bg-card"
        >
          {list.data.map((q) => (
            <Row key={q.id} groupId={g.id} q={q} />
          ))}
        </ul>
      )}

      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent className="max-w-lg">
          <DialogTitle>Novo questionário</DialogTitle>
          <DialogDescription>
            Comece em branco ou de um modelo. Dá para mudar tudo depois.
          </DialogDescription>
          <ul className="space-y-2">
            <li>
              <TemplateButton
                title="Em branco"
                description="Uma pergunta para começar."
                disabled={create.isPending}
                onClick={() => create.mutate(undefined)}
              />
            </li>
            {templates.data?.map((t) => (
              <li key={t.key}>
                <TemplateButton
                  title={`${t.title} · ${t.questionCount} perguntas`}
                  description={t.description}
                  disabled={create.isPending}
                  onClick={() => create.mutate(t.key)}
                />
              </li>
            ))}
            {templates.isPending && <Skeleton className="h-32 rounded-xl bg-muted" />}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TemplateButton(p: {
  title: string;
  description: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={p.disabled}
      onClick={p.onClick}
      className="flex w-full flex-col items-start gap-0.5 rounded-xl border border-subtle p-3 text-left hover:bg-accent/40 disabled:opacity-60"
    >
      <span className="text-sm font-semibold">{p.title}</span>
      <span className="text-xs text-muted-foreground">{p.description}</span>
    </button>
  );
}

function Row({ groupId, q }: { groupId: string; q: QuestionnaireListItem }) {
  return (
    <li>
      <Link
        href={`/org/${groupId}/questionnaires/${q.id}`}
        className="flex items-start gap-3 px-4 py-3 hover:bg-accent/30"
      >
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-2">
            <b className="truncate text-sm">{q.title}</b>
            <StatusChip
              label={q.status === 'SENT' ? 'Enviado' : 'Rascunho'}
              tone={q.status === 'SENT' ? 'ok' : 'muted'}
            />
          </span>
          <span className="block text-xs text-muted-foreground">
            {[
              `${q.questionCount} ${q.questionCount === 1 ? 'pergunta' : 'perguntas'}`,
              q.recurrence !== 'NONE' ? recurrenceLabel(q.recurrence) : null,
              q.linkedPlan ? `ligado a ${q.linkedPlan.title}` : null,
              q.mine ? null : q.authorName ? `de ${q.authorName}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {q.stats && (
            <span className="block text-xs font-medium">{questionnaireStatsLine(q.stats)}</span>
          )}
        </span>
        <ChevronRight size={18} className="mt-1 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
