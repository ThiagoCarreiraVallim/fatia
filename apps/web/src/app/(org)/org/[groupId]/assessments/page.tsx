'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  ApiError,
  assessmentDay,
  initialsOf,
  panelHref,
  repeatLabel,
  teamAssessmentsApi,
  teamStatusLabel,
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

type Tab = 'all' | 'todo' | 'OVERDUE' | 'DONE';

const firstName = (n: string | null) => n?.trim().split(/\s+/)[0] ?? '—';
const weekAhead = () => {
  const d = new Date(Date.now() + 7 * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Avaliações da comunidade (Pn-17, #383): peça, registre junto e repita
 * sozinho. A tabela mostra o pedido e o status, nunca uma medida; o resultado
 * fica na ficha, só com Corpo compartilhado.
 */
export default function OrgAssessmentsPage() {
  const g = useOrgGroup();
  const qc = useQueryClient();
  const panel = useOptionalSidePanel();
  const [tab, setTab] = useState<Tab>('all');
  const [inline, setInline] = useState(false);
  // O "agora" do "Lembrado hoje": lido uma vez, fora do render.
  const [now] = useState(() => Date.now());
  const members = usePanelMembers(g.id);
  const q = useQuery({
    queryKey: assessmentOrgKeys.requests(g.id),
    queryFn: () => teamAssessmentsApi.listRequests(g.id),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['community', 'org', g.id] });
  const remind = useMutation({
    mutationFn: (id: string) => teamAssessmentsApi.remind(g.id, id),
    onSuccess: () => {
      toast.success('Lembrete enviado');
      return refresh();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'Não deu para lembrar.'),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => teamAssessmentsApi.cancel(g.id, id),
    onSuccess: refresh,
  });

  const openForm = () => {
    const close = () => {
      panel?.close();
      setInline(false);
    };
    const body = (
      <AssessmentRequestForm
        groupId={g.id}
        members={members.data ?? []}
        onDone={close}
        onCancel={close}
      />
    );
    if (panel) {
      panel.open({
        title: 'Pedir avaliação',
        subtitle: 'Avaliações · chega em Para você',
        body,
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
        <Button size="bar" onClick={openForm} disabled={!members.data}>
          <Plus aria-hidden /> Pedir avaliação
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
  const open = v.requests.filter((r) => r.status === 'PENDING' || r.status === 'OVERDUE');
  const dueThisWeek = open.filter((r) => r.dueOn <= weekAhead()).length;
  const overdue = v.requests.filter((r) => r.status === 'OVERDUE');
  const doneBySelf = v.requests.filter((r) => r.status === 'DONE' && r.doneBy === 'self').length;
  const rows = v.requests.filter((r) =>
    tab === 'all'
      ? r.status !== 'CANCELLED'
      : tab === 'todo'
        ? r.status === 'PENDING' || r.status === 'OVERDUE'
        : r.status === tab,
  );

  return (
    <div className="space-y-4">
      {head}
      {inline && (
        <section className="rounded-2xl border border-subtle bg-card">
          <AssessmentRequestForm
            groupId={g.id}
            members={members.data ?? []}
            onDone={() => setInline(false)}
            onCancel={() => setInline(false)}
          />
        </section>
      )}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2">
        <PanelStat
          label="Para fazer"
          value={String(open.length)}
          sub={`${dueThisWeek} ${dueThisWeek === 1 ? 'vence' : 'vencem'} esta semana`}
        />
        <PanelStat
          label="Atrasadas"
          value={String(v.counts.overdue)}
          tone={v.counts.overdue > 0 ? 'warn' : undefined}
          sub={
            overdue[0]
              ? `${overdue[0].memberName} · desde ${assessmentDay(overdue[0].dueOn)}`
              : 'nenhuma'
          }
        />
        <PanelStat
          label="Feitas no mês"
          value={String(v.counts.doneLast30)}
          sub={`${doneBySelf} ${doneBySelf === 1 ? 'feita' : 'feitas'} pelo próprio aluno`}
        />
        <PanelStat
          label="Repetem sozinhas"
          value={String(v.counts.repeating)}
          sub="pedido a cada 30, 60 ou 90 dias"
        />
      </div>

      {v.requests.length === 0 ? (
        <EmptyState
          title="Nenhuma avaliação pedida"
          description="Peça peso, medidas, dobras, bioimpedância, pressão, testes ou uma métrica sua. A pessoa recebe em Para fazer, e o pedido se repete sozinho se você quiser."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <CountTabs
              label="Status"
              value={tab}
              onChange={setTab}
              tabs={[
                { key: 'all', label: 'Todas' },
                { key: 'todo', label: 'Para fazer' },
                { key: 'OVERDUE', label: 'Atrasadas' },
                { key: 'DONE', label: 'Feitas' },
              ]}
            />
            <p className="ml-auto text-xs text-muted-foreground">
              Feitas abrem o resultado, com comparação e PDF
            </p>
          </div>
          <PanelTable
            label="Avaliações pedidas"
            minWidth={820}
            head={['Aluno', 'Pedida por', 'Prazo', 'Repete', 'Status', '']}
          >
            {rows.map((r) => (
              <Row
                key={r.id}
                r={r}
                groupId={g.id}
                onRemind={() => remind.mutate(r.id)}
                reminding={remind.isPending && remind.variables === r.id}
                onCancel={() => cancel.mutate(r.id)}
                cancelling={cancel.isPending && cancel.variables === r.id}
                now={now}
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
  onRemind,
  reminding,
  onCancel,
  cancelling,
  now,
}: {
  r: TeamAssessmentRequest;
  now: number;
  groupId: string;
  onRemind: () => void;
  reminding: boolean;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const ficha = r.membershipId
    ? `${panelHref(groupId, 'members')}/${r.membershipId}?tab=body`
    : null;
  const status = teamStatusLabel(r);
  const prazo =
    r.status === 'DONE' && r.doneAt
      ? `feita ${assessmentDay(r.doneAt.slice(0, 10))}${r.doneBy === 'self' ? ' · por ela' : ''}`
      : r.status === 'OVERDUE'
        ? `venceu ${assessmentDay(r.dueOn)}`
        : `até ${assessmentDay(r.dueOn)}`;
  const remindedToday = !!r.remindedAt && now - new Date(r.remindedAt).getTime() < 86_400_000;
  return (
    <tr>
      <td className="px-3 py-2">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-bold text-muted-foreground"
          >
            {initialsOf(r.memberName)}
          </span>
          {ficha ? (
            <Link href={ficha} className="font-semibold hover:underline">
              {r.memberName}
            </Link>
          ) : (
            <span className="font-semibold">{r.memberName}</span>
          )}
        </span>
      </td>
      <td className="px-3 py-2">{r.isMine ? 'você' : firstName(r.requestedByName)}</td>
      <td className="whitespace-nowrap px-3 py-2 tabular-nums">{prazo}</td>
      <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">
        {repeatLabel(r.repeatEveryDays)}
      </td>
      <td className="px-3 py-2">
        <StatusChip label={status.label} tone={status.tone} />
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right">
        <span className="inline-flex items-center gap-1">
          {r.status === 'DONE' && ficha && (
            <Button asChild variant="outline" size="sm">
              <Link href={ficha}>
                Ver resultado <ChevronRight size={14} aria-hidden />
              </Link>
            </Button>
          )}
          {r.status === 'OVERDUE' && (
            <Button
              variant="outline"
              size="sm"
              disabled={reminding || remindedToday}
              onClick={onRemind}
              title={remindedToday ? 'Já lembrado hoje' : undefined}
            >
              {reminding ? 'Lembrando...' : remindedToday ? 'Lembrado' : 'Lembrar'}
            </Button>
          )}
          {r.status === 'PENDING' && ficha && (
            <Button asChild variant="outline" size="sm">
              <Link href={ficha}>Registrar</Link>
            </Button>
          )}
          {r.canCancel && (
            <Button variant="text" size="sm" disabled={cancelling} onClick={onCancel}>
              {cancelling ? 'Cancelando...' : 'Cancelar'}
            </Button>
          )}
        </span>
      </td>
    </tr>
  );
}
