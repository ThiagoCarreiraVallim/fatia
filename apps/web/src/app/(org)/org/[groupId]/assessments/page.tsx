'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import {
  REQUEST_STATUS_LABEL,
  SECTION_LABEL,
  assessmentDay,
  panelHref,
  repeatLabel,
  teamAssessmentsApi,
  type AssessmentRequestStatus,
  type ChipTone,
  type TeamAssessmentRequest,
} from '@fatia/api-client';
import { assessmentOrgKeys } from '@/components/org/assessments/keys';
import { AssessmentRequestForm } from '@/components/org/assessments/request-form';
import { useOrgGroup } from '@/components/org/org-shell';
import {
  CountTabs,
  PanelPageHead,
  PanelStat,
  PanelTable,
  StatusChip,
} from '@/components/org/panel-bits';
import { useOptionalSidePanel } from '@/components/org/side-panel';
import { usePanelMembers } from '@/components/org/use-panel-members';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

type Tab = 'all' | 'PENDING' | 'OVERDUE' | 'DONE';

const TONE: Record<AssessmentRequestStatus, ChipTone> = {
  PENDING: 'info',
  OVERDUE: 'warn',
  DONE: 'ok',
  CANCELLED: 'muted',
};

const firstName = (n: string | null) => n?.trim().split(/\s+/)[0] ?? '—';

/**
 * Avaliações da comunidade (Pn-17, #383): peça, registre junto e repita
 * sozinho. A tabela mostra o pedido e o status, nunca uma medida; o resultado
 * fica na ficha, e só com Corpo compartilhado.
 */
export default function OrgAssessmentsPage() {
  const g = useOrgGroup();
  const qc = useQueryClient();
  const panel = useOptionalSidePanel();
  const [tab, setTab] = useState<Tab>('all');
  const [inline, setInline] = useState(false);
  const members = usePanelMembers(g.id);
  const q = useQuery({
    queryKey: assessmentOrgKeys.requests(g.id),
    queryFn: () => teamAssessmentsApi.listRequests(g.id),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => teamAssessmentsApi.cancel(g.id, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['community', 'org', g.id] }),
  });

  const openForm = () => {
    const close = () => {
      panel?.close();
      setInline(false);
    };
    const body = (
      <AssessmentRequestForm groupId={g.id} members={members.data ?? []} onDone={close} />
    );
    if (panel) {
      panel.open({
        title: 'Pedir avaliação',
        subtitle: 'o resultado fica na ficha',
        body: <div className="min-h-0 flex-1 overflow-y-auto p-4">{body}</div>,
      });
    } else {
      setInline(true);
    }
  };

  const head = (
    <PanelPageHead
      title="Avaliações"
      subtitle="Peça, registre junto e repita sozinho. Sem comparar corpo entre pessoas."
      action={
        <Button onClick={openForm} disabled={!members.data}>
          <Plus size={16} aria-hidden /> Pedir avaliação
        </Button>
      }
    />
  );

  if (q.isPending) return <Skeleton className="h-64 rounded-2xl bg-card" />;
  if (q.isError) {
    return (
      <div className="space-y-4">
        {head}
        <EmptyState
          title="Não deu para carregar as avaliações"
          action={
            <Button variant="outline" onClick={() => q.refetch()}>
              Tentar novamente
            </Button>
          }
        />
      </div>
    );
  }

  const v = q.data;
  const rows = v.requests.filter((r) =>
    tab === 'all' ? r.status !== 'CANCELLED' : r.status === tab,
  );

  return (
    <div className="space-y-4">
      {head}
      {inline && (
        <section className="rounded-2xl border border-subtle bg-card p-4">
          <h2 className="mb-3 text-sm font-bold">Pedir avaliação</h2>
          <AssessmentRequestForm
            groupId={g.id}
            members={members.data ?? []}
            onDone={() => setInline(false)}
          />
        </section>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <PanelStat label="Pedidas, no prazo" value={String(v.counts.pending)} />
        <PanelStat
          label="Atrasadas"
          value={String(v.counts.overdue)}
          tone={v.counts.overdue > 0 ? 'warn' : undefined}
        />
        <PanelStat label="Feitas em 30 dias" value={String(v.counts.doneLast30)} tone="ok" />
      </div>

      {v.requests.length === 0 ? (
        <EmptyState
          title="Nenhuma avaliação pedida"
          description="Peça peso, medidas, dobras, bioimpedância, testes ou uma métrica sua. A pessoa recebe em Para fazer, e o pedido se repete sozinho se você quiser."
        />
      ) : (
        <>
          <CountTabs
            label="Status"
            value={tab}
            onChange={setTab}
            tabs={[
              { key: 'all', label: 'Todas' },
              { key: 'PENDING', label: 'Pedidas', count: v.counts.pending },
              { key: 'OVERDUE', label: 'Atrasadas', count: v.counts.overdue },
              { key: 'DONE', label: 'Feitas' },
            ]}
          />
          <PanelTable
            label="Avaliações pedidas"
            minWidth={820}
            head={['Pessoa', 'Pedida por', 'O que', 'Prazo', 'Repete', 'Status', '']}
          >
            {rows.map((r) => (
              <Row
                key={r.id}
                r={r}
                groupId={g.id}
                onCancel={() => cancel.mutate(r.id)}
                cancelling={cancel.isPending && cancel.variables === r.id}
              />
            ))}
          </PanelTable>
          {rows.length === 0 && (
            <p className="text-sm text-muted-foreground">Nada com esse filtro.</p>
          )}
        </>
      )}
      <p className="text-xs text-muted-foreground">
        Nenhuma tela do painel compara corpo entre pessoas. O resultado de cada avaliação abre na
        ficha, só para quem a pessoa compartilha Corpo, e cada abertura entra no histórico de acesso
        dela.
      </p>
    </div>
  );
}

function Row({
  r,
  groupId,
  onCancel,
  cancelling,
}: {
  r: TeamAssessmentRequest;
  groupId: string;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const ficha = r.membershipId
    ? `${panelHref(groupId, 'members')}/${r.membershipId}?tab=body`
    : null;
  const what = [
    ...r.sections.map((s) => SECTION_LABEL[s]),
    ...r.customMetrics.map((m) => m.name),
  ].join(', ');
  return (
    <tr>
      <td className="px-3 py-2 font-semibold">
        {ficha ? (
          <Link href={ficha} className="hover:underline">
            {r.memberName}
          </Link>
        ) : (
          r.memberName
        )}
      </td>
      <td className="px-3 py-2">{r.isMine ? 'você' : firstName(r.requestedByName)}</td>
      <td className="max-w-[220px] truncate px-3 py-2 text-muted-foreground" title={what}>
        {what}
      </td>
      <td className="whitespace-nowrap px-3 py-2 tabular-nums">
        {r.status === 'DONE' && r.doneAt
          ? `feita ${assessmentDay(r.doneAt.slice(0, 10))}`
          : `até ${assessmentDay(r.dueOn)}`}
      </td>
      <td className="whitespace-nowrap px-3 py-2">{repeatLabel(r.repeatEveryDays)}</td>
      <td className="px-3 py-2">
        <StatusChip label={REQUEST_STATUS_LABEL[r.status]} tone={TONE[r.status]} />
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right">
        {r.status === 'DONE' && ficha && (
          <Link href={ficha} className="text-sm font-semibold text-primary hover:underline">
            Ver resultado
          </Link>
        )}
        {r.canCancel && (
          <Button variant="text" size="sm" disabled={cancelling} onClick={onCancel}>
            {cancelling ? 'Cancelando...' : 'Cancelar'}
          </Button>
        )}
      </td>
    </tr>
  );
}
