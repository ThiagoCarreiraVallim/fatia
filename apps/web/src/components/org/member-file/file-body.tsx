'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CalendarDays, Download, Lock, Plus, Ruler } from 'lucide-react';
import {
  SECTION_LABEL,
  assessmentDay,
  formatInteger,
  formatMeasure,
  lockedCopy,
  assessmentMonthTitle,
  compareDiffLabel,
  compareDiffTone,
  type AssessmentComparison,
  signedDelta,
  teamAssessmentsApi,
  type Assessment,
  type MemberFile,
  type TeamAssessmentRequest,
} from '@fatia/api-client';
import { assessmentOrgKeys } from '@/components/org/assessments/keys';
import { AssessmentRequestForm } from '@/components/org/assessments/request-form';
import { useOptionalSidePanel } from '@/components/org/side-panel';
import { usePanelMembers } from '@/components/org/use-panel-members';
import { AssessmentForm } from '@/components/progress/assessments/assessment-form';
import { MeasureChart } from '@/components/progress/assessments/measure-chart';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const first = (n: string | null | undefined) => n?.trim().split(/\s+/)[0] ?? '';

/** No máximo 8 pontos no gráfico: as pesagens diárias viram uma amostra legível. */
function sample<T>(list: T[], max = 8): T[] {
  if (list.length <= max) return list;
  const step = (list.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => list[Math.round(i * step)]!);
}

/**
 * A aba "Corpo e avaliações" da ficha (Pn-05b e Pn-05c, #383).
 *
 * O pedido (feita em, pedida por, prazo) é da equipe e aparece sempre. Com
 * Corpo liberado para quem olha: peso e variação, energia (TMB pela
 * Mifflin-St Jeor e gasto do dia), as medidas entre duas datas, o histórico
 * e o PDF. Sem Corpo: só o estado do pedido, sem valor nem resumo, e o botão
 * de pedir. Cada leitura do resultado entra no histórico de acesso dela.
 */
export function FileBody({ file, firstName }: { file: MemberFile; firstName: string }) {
  const panel = useOptionalSidePanel();
  const members = usePanelMembers(file.groupId);
  const [inline, setInline] = useState<'request' | 'record' | null>(null);
  const canBody = file.grantedToMe.includes('BODY');
  const requests = useQuery({
    queryKey: assessmentOrgKeys.requests(file.groupId, file.membershipId),
    queryFn: () => teamAssessmentsApi.listRequests(file.groupId, file.membershipId),
  });
  const body = useQuery({
    queryKey: assessmentOrgKeys.student(file.groupId, file.membershipId),
    queryFn: () => teamAssessmentsApi.student(file.membershipId),
    enabled: canBody,
  });
  const open = requests.data?.requests.find(
    (r) => r.status === 'PENDING' || r.status === 'OVERDUE',
  );

  const close = () => {
    panel?.close();
    setInline(null);
  };
  const openRequest = () => {
    const form = (
      <AssessmentRequestForm
        groupId={file.groupId}
        members={members.data ?? []}
        preselected={[file.membershipId]}
        onDone={close}
        onCancel={close}
      />
    );
    if (panel) {
      panel.open({
        title: 'Pedir avaliação',
        subtitle: 'Avaliações · chega em Para você',
        body: form,
      });
    } else setInline('request');
  };
  const recordForm = (
    <AssessmentForm
      team={{ membershipId: file.membershipId, firstName, onDone: close }}
      request={
        open
          ? {
              id: open.id,
              sections: open.sections,
              customMetrics: open.customMetrics,
              requestedByName: open.requestedByName,
              dueOn: open.dueOn,
            }
          : undefined
      }
    />
  );
  const openRecord = () => {
    if (panel) {
      panel.open({
        title: `Registrar avaliação com a ${firstName}`,
        subtitle: 'ela confirma no app',
        body: <div className="min-h-0 flex-1 overflow-y-auto">{recordForm}</div>,
      });
    } else setInline('record');
  };

  const actions = (
    <div className="flex flex-wrap gap-2">
      {canBody && (
        <Button variant="outline" size="sm" onClick={openRecord}>
          <Plus size={14} aria-hidden /> Registrar avaliação
        </Button>
      )}
      <Button size="sm" onClick={openRequest} disabled={!members.data}>
        <Ruler size={14} aria-hidden /> Pedir avaliação
      </Button>
    </div>
  );

  return (
    <div className="space-y-4">
      {inline && (
        <section className="rounded-2xl border border-subtle bg-card p-4">
          {inline === 'request' ? (
            <AssessmentRequestForm
              groupId={file.groupId}
              members={members.data ?? []}
              preselected={[file.membershipId]}
              onDone={close}
              onCancel={close}
            />
          ) : (
            recordForm
          )}
        </section>
      )}

      {!canBody ? (
        <>
          <div className="rounded-2xl border border-dashed border-border bg-card/30 p-6 text-center">
            <Lock size={20} aria-hidden className="mx-auto text-muted-foreground" />
            <p className="mt-3 text-sm font-bold text-foreground">
              {lockedCopy(file.name, 'Corpo').title}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {`Peso, medidas e avaliações ficam só com a ${firstName}.`}
            </p>
          </div>
          <RequestStates
            requests={requests.data?.requests ?? []}
            firstName={firstName}
            action={actions}
            loading={requests.isPending}
          />
        </>
      ) : (
        <SharedBody
          file={file}
          firstName={firstName}
          actions={actions}
          data={body.data}
          loading={body.isPending}
          failed={body.isError}
          requests={requests.data?.requests ?? []}
        />
      )}
    </div>
  );
}

/** Pn-05c: "Avaliação de novembro · feita em 11 nov", sem valor nenhum. */
function RequestStates({
  requests,
  firstName,
  action,
  loading,
}: {
  requests: TeamAssessmentRequest[];
  firstName: string;
  action: React.ReactNode;
  loading: boolean;
}) {
  if (loading) return <Skeleton className="h-20 rounded-2xl bg-card" />;
  const shown = requests.filter((r) => r.status !== 'CANCELLED').slice(0, 5);
  return (
    <section className="rounded-2xl border border-subtle bg-card">
      {shown.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3 p-4">
          <Ruler size={18} aria-hidden className="text-muted-foreground" />
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            Nenhuma avaliação pedida ainda.
          </p>
          {action}
        </div>
      ) : (
        <ul className="divide-y divide-subtle">
          {shown.map((r, i) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 p-4">
              <Ruler size={18} aria-hidden className="text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">
                  {`${r.title} · ${
                    r.status === 'DONE' && r.doneAt
                      ? `feita em ${assessmentDay(r.doneAt.slice(0, 10))}`
                      : r.status === 'OVERDUE'
                        ? `atrasada desde ${assessmentDay(r.dueOn)}`
                        : `pedida até ${assessmentDay(r.dueOn)}`
                  }`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {`Pedida por ${r.isMine ? 'você' : first(r.requestedByName)}. O resultado fica só com a ${firstName} enquanto ela não compartilhar Corpo.`}
                </p>
              </div>
              {i === 0 && action}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SharedBody({
  file,
  firstName,
  actions,
  data,
  loading,
  failed,
  requests,
}: {
  file: MemberFile;
  firstName: string;
  actions: React.ReactNode;
  data: Awaited<ReturnType<typeof teamAssessmentsApi.student>> | undefined;
  loading: boolean;
  failed: boolean;
  requests: TeamAssessmentRequest[];
}) {
  const list = data?.assessments ?? [];
  const [pick, setPick] = useState<{ a: string; b: string } | null>(null);
  const pair = pick ?? (list.length >= 2 ? { a: list[1]!.id, b: list[0]!.id } : null);
  const cmp = useQuery({
    queryKey: assessmentOrgKeys.compare(
      file.groupId,
      file.membershipId,
      pair?.a ?? '',
      pair?.b ?? '',
    ),
    queryFn: () => teamAssessmentsApi.compare(file.membershipId, pair!.a, pair!.b),
    enabled: !!pair,
  });
  const pdf = useMutation({
    mutationFn: async () => {
      const w = window.open('', '_blank');
      const { url } = await teamAssessmentsApi.comparePdf(file.membershipId, pair!.a, pair!.b);
      if (w) w.location.assign(url);
      else window.location.assign(url);
    },
  });

  if (loading) return <Skeleton className="h-72 rounded-2xl bg-card" />;
  if (failed || !data) {
    return <Banner tone="danger" title="Não deu para abrir as avaliações. Tente de novo." />;
  }

  const byId = new Map(list.map((a) => [a.id, a]));
  const chip = (id: string) => {
    const a = byId.get(id);
    if (!a) return '';
    const who = a.requestedByName
      ? `Solicitação de ${first(a.requestedByName)}`
      : a.author === 'self'
        ? `pela ${firstName}`
        : first(a.authorName);
    return `${assessmentDay(a.takenOn)} · ${who}`;
  };
  const compareWith = (id: string) => {
    const latest = list[0]!.id;
    if (id === latest) setPick({ a: list[1]!.id, b: latest });
    else setPick({ a: id, b: latest });
  };
  const weightPoints = sample(
    data.weight.points.map((p) => ({ id: p.date, takenOn: p.date, value: p.weightKg })),
  );
  const pending = requests.filter((r) => r.status === 'PENDING' || r.status === 'OVERDUE');

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {pair ? (
          <>
            <span className="text-xs text-muted-foreground">Comparar</span>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[hsl(var(--primary)/0.5)] bg-[hsl(var(--primary)/0.08)] px-2.5 text-xs font-semibold text-primary">
              <CalendarDays size={14} aria-hidden /> {chip(pair.a)}
            </span>
            <span aria-hidden className="text-muted-foreground">
              →
            </span>
            <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[hsl(var(--primary)/0.5)] bg-[hsl(var(--primary)/0.08)] px-2.5 text-xs font-semibold text-primary">
              <CalendarDays size={14} aria-hidden /> {chip(pair.b)}
            </span>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            Com duas avaliações, dá para comparar as datas e gerar o PDF.
          </span>
        )}
        <span className="flex-1" />
        {pair && (
          <Button variant="outline" size="sm" disabled={pdf.isPending} onClick={() => pdf.mutate()}>
            <Download size={14} aria-hidden />{' '}
            {pdf.isPending ? 'Gerando...' : `PDF para a ${firstName}`}
          </Button>
        )}
        {actions}
      </div>
      {pdf.isError && <Banner tone="danger" title="Não deu para gerar o PDF." />}

      {pending.map((r) => (
        <p key={r.id} className="text-xs text-muted-foreground">
          {`${r.title}: pedida por ${r.isMine ? 'você' : first(r.requestedByName)}, até ${assessmentDay(r.dueOn)}${r.performer === 'TEAM' ? ' · a equipe faz junto' : ''}.`}
        </p>
      ))}
      {data.toConfirm.map((a) => (
        <Banner
          key={a.id}
          tone="info"
          title={`Avaliação de ${assessmentDay(a.takenOn)} esperando a ${firstName} confirmar`}
        >
          Registrada {a.byViewer ? 'por você' : `por ${first(a.authorName)}`}. Só entra no histórico
          dela com o aceite no app.
        </Banner>
      ))}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-subtle bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-bold">Peso · kg</h2>
            <span className="text-xs text-muted-foreground">
              {`só da ${firstName} · nunca comparado com outras pessoas`}
            </span>
          </div>
          <MeasureChart points={weightPoints} unit="kg" className="mt-2" viewWidth={600} />
        </section>
        <div className="flex flex-col gap-4">
          <section className="rounded-2xl border border-subtle bg-card p-4">
            <p className="text-[13px] text-muted-foreground">Em 2 meses</p>
            <p
              className={cn(
                'font-display text-[26px] font-bold tabular-nums',
                data.weight.deltaKg < 0 && 'text-primary',
              )}
            >
              {data.weight.currentKg === null ? '—' : signedDelta(data.weight.deltaKg, 'kg')}
            </p>
            <p className="text-xs text-muted-foreground">
              {data.weight.currentKg === null
                ? 'Sem pesagem no período.'
                : (bodyLine(cmp.data) ?? `agora ${formatMeasure(data.weight.currentKg)} kg`)}
            </p>
          </section>
          <section className="rounded-2xl border border-subtle bg-card p-4">
            <p className="text-[13px] text-muted-foreground">Energia · estimativa</p>
            {data.energy ? (
              <dl className="mt-2 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">TMB (em repouso)</dt>
                  <dd className="font-bold tabular-nums">{`${formatInteger(data.energy.bmrKcal)} kcal`}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Gasto do dia</dt>
                  <dd className="font-bold tabular-nums">
                    {data.energy.dailyKcal === null
                      ? '—'
                      : `${formatInteger(data.energy.dailyKcal)} kcal`}
                  </dd>
                </div>
                <p className="text-xs text-muted-foreground">fórmula de Mifflin-St Jeor</p>
              </dl>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                {`Falta peso, altura, sexo ou data de nascimento no perfil da ${firstName}.`}
              </p>
            )}
          </section>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-2">
          <h2 className="font-bold">Medidas</h2>
          {!pair ? (
            <p className="rounded-2xl border border-subtle bg-card p-4 text-sm text-muted-foreground">
              {list.length === 0
                ? 'Nenhuma avaliação ainda.'
                : 'Uma avaliação só: falta a segunda para comparar.'}
            </p>
          ) : cmp.data ? (
            <MeasuresTable cmp={cmp.data} />
          ) : (
            <Skeleton className="h-48 rounded-2xl bg-card" />
          )}
        </section>
        <section className="space-y-2">
          <h2 className="font-bold">Todas as avaliações</h2>
          <AllAssessments list={list} pair={pair} firstName={firstName} onCompare={compareWith} />
        </section>
      </div>
    </>
  );
}

function AllAssessments({
  list,
  pair,
  firstName,
  onCompare,
}: {
  list: Assessment[];
  pair: { a: string; b: string } | null;
  firstName: string;
  onCompare: (id: string) => void;
}) {
  if (list.length === 0) {
    return (
      <p className="rounded-2xl border border-subtle bg-card p-4 text-sm text-muted-foreground">
        Nenhuma avaliação ainda.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-subtle overflow-hidden rounded-2xl border border-subtle bg-card">
      {list.map((a) => {
        const on = pair && (pair.a === a.id || pair.b === a.id);
        return (
          <li key={a.id} className="flex items-center gap-3 px-3 py-2.5">
            <span className="w-14 shrink-0 text-sm font-bold">{assessmentDay(a.takenOn)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">
                {assessmentMonthTitle(a.takenOn)}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {a.sections.map((s) => SECTION_LABEL[s].toLowerCase()).join(', ')}
                {a.author === 'self' ? ' · feita no app' : ` · com ${first(a.authorName)}`}
              </span>
            </span>
            <span className="hidden w-20 shrink-0 text-sm sm:block">
              {a.requestedByName ? first(a.requestedByName) : `a ${firstName}`}
            </span>
            {on ? (
              <span className="rounded-md border border-[hsl(var(--primary)/0.5)] px-2 py-0.5 text-xs font-semibold text-primary">
                comparando
              </span>
            ) : (
              list.length >= 2 && (
                <Button variant="text" size="sm" onClick={() => onCompare(a.id)}>
                  Comparar
                </Button>
              )
            )}
          </li>
        );
      })}
    </ul>
  );
}

const PILL: Record<'ok' | 'warn' | 'neutral', string> = {
  ok: 'border-[hsl(var(--success)/0.5)] text-success',
  warn: 'border-[hsl(var(--warning)/0.5)] text-warning',
  neutral: 'border-border text-muted-foreground',
};

/** "Medidas" de Pn-05b: medida, as duas datas e a diferença com unidade. */
function MeasuresTable({ cmp }: { cmp: AssessmentComparison }) {
  if (cmp.rows.length === 0) {
    return (
      <p className="rounded-2xl border border-subtle bg-card p-4 text-sm text-muted-foreground">
        Nenhuma medida nas duas datas.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-subtle bg-card">
      <table aria-label="Medidas entre as duas datas" className="w-full min-w-[420px] text-sm">
        <thead>
          <tr className="border-b border-subtle text-left text-[13px] text-muted-foreground">
            <th scope="col" className="px-3 py-2.5 font-medium">
              Medida
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              {assessmentDay(cmp.a.takenOn)}
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              {assessmentDay(cmp.b.takenOn)}
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Diferença
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-subtle">
          {cmp.rows.map((r) => (
            <tr key={r.key}>
              <td className="px-3 py-2.5 font-semibold">{r.label}</td>
              <td className="px-3 py-2.5 tabular-nums text-muted-foreground">
                {r.a === null ? '—' : `${formatMeasure(r.a)} ${r.unit}`}
              </td>
              <td className="px-3 py-2.5 tabular-nums">
                {r.b === null ? '—' : `${formatMeasure(r.b)} ${r.unit}`}
              </td>
              <td className="px-3 py-2.5">
                <span
                  className={cn(
                    'inline-flex rounded-md border px-1.5 py-0.5 text-xs font-semibold tabular-nums',
                    PILL[compareDiffTone(r)],
                  )}
                >
                  {r.b !== null && r.a === null ? 'novo' : compareDiffLabel(r)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "cintura −4 cm · massa magra +0,3 kg" (Pn-05b): o que mudou entre as duas datas. */
function bodyLine(cmp: AssessmentComparison | undefined): string | null {
  if (!cmp) return null;
  const parts = ['waistCm', 'bioLeanMassKg']
    .map((k) => cmp.rows.find((r) => r.key === k && r.diff !== null))
    .filter((r): r is NonNullable<typeof r> => !!r)
    .map((r) => `${r.label.toLowerCase()} ${compareDiffLabel(r)}`);
  return parts.length ? parts.join(' · ') : null;
}
