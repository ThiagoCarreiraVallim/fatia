'use client';

import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays, Plus } from 'lucide-react';
import {
  ApiError,
  cancelConfirmCopy,
  communityAgendaAdminApi,
  formatMinute,
  occurrencePlaceLabel,
  shortDateLabel,
  todayIn,
  type ManageOccurrence,
  type MyGroup,
} from '@fatia/api-client';
import { orgKeys } from '@/components/community/query-keys';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

/** Pn-M5: a equipe só vê a contagem de "Vou" com 5 ou mais. */
function goingCount(o: ManageOccurrence): string {
  return o.canceled || o.going === null ? '—' : String(o.going);
}

/**
 * O "Cancelar" da Pn-M5, aberto logo abaixo da lista: o motivo (aparece
 * riscado na agenda) e quantos recebem o aviso. Aula fixa cancela só hoje.
 */
function CancelCard({
  groupId,
  occurrence: o,
  onDone,
  onBack,
}: {
  groupId: string;
  occurrence: ManageOccurrence;
  onDone: () => void;
  onBack: () => void;
}) {
  const titleId = useId();
  const reasonId = useId();
  const [reason, setReason] = useState('');
  const isClass = o.kind === 'class';
  const cancel = useMutation({
    mutationFn: () =>
      communityAgendaAdminApi.cancel(groupId, o.id, {
        reason: reason.trim(),
        ...(isClass ? { scope: 'one' as const } : {}),
      }),
    onSuccess: () => {
      toast(`${o.title} ${isClass ? 'cancelada hoje' : 'cancelado'}. Quem marcou Vou foi avisado.`);
      onDone();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para cancelar agora.')),
  });
  const title = isClass ? `Cancelar ${o.title} só hoje?` : `Cancelar ${o.title}?`;
  return (
    <form
      aria-labelledby={titleId}
      className="space-y-2.5 rounded-card bg-card p-4 shadow-[inset_0_0_0_1px_hsl(var(--danger)/0.4)]"
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.trim()) cancel.mutate();
      }}
    >
      <p id={titleId} className="font-semibold">
        {title}
      </p>
      <label htmlFor={reasonId} className="sr-only">
        Motivo
      </label>
      <Input
        id={reasonId}
        value={reason}
        maxLength={200}
        autoFocus
        placeholder="Motivo, ex.: tatame em manutenção"
        onChange={(e) => setReason(e.target.value)}
      />
      <p className="text-xs text-muted-foreground">{cancelConfirmCopy(o.going, o.kind)}</p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="secondary"
          className="h-11 flex-1 bg-surface-3"
          onClick={onBack}
        >
          Voltar
        </Button>
        <Button
          type="submit"
          variant="destructive"
          className="h-11 flex-1"
          disabled={!reason.trim() || cancel.isPending}
        >
          {isClass ? 'Cancelar aula' : 'Cancelar evento'}
        </Button>
      </div>
    </form>
  );
}

/**
 * A agenda de hoje no celular (Pn-M5, #525): as aulas e eventos publicados de
 * hoje, com "N vou" só a partir de 5 e "Cancelar" com confirmação. Mês, semana
 * e edição ficam no desktop (Pn-39*); "+" abre o mesmo formulário de lá.
 */
export function TodayAgenda({ group: g, onNew }: { group: MyGroup; onNew: () => void }) {
  const qc = useQueryClient();
  const headingId = useId();
  const today = todayIn(g.timezone);
  const [asking, setAsking] = useState<ManageOccurrence | null>(null);
  const q = useQuery({
    queryKey: orgKeys.agenda(g.id, today, today),
    queryFn: () => communityAgendaAdminApi.manage(g.id, { from: today, to: today }),
  });
  const rows = (q.data?.occurrences ?? [])
    .filter((o) => o.date === today && o.status !== 'DRAFT')
    .sort((a, b) => a.startMinute - b.startMinute);
  // A hora de quando a lista abriu: aula que já terminou não tem o que cancelar.
  const [now] = useState(() => Date.now());
  const done = () => {
    setAsking(null);
    void qc.invalidateQueries({ queryKey: [...orgKeys.all(g.id), 'agenda'] });
    void qc.invalidateQueries({ queryKey: ['community', 'agenda', g.id] });
  };

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 id={headingId} className="font-display text-lg font-bold">
            Agenda de hoje
          </h1>
          <p className="text-xs text-muted-foreground">{`${shortDateLabel(today)} · ${g.name}`}</p>
        </div>
        <Button size="icon" className="h-11 w-11" aria-label="Nova aula ou evento" onClick={onNew}>
          <Plus size={20} aria-hidden />
        </Button>
      </div>

      {q.isPending ? (
        <Skeleton className="h-72 rounded-card bg-card" />
      ) : q.isError ? (
        <EmptyState
          icon={CalendarDays}
          title="Não deu para abrir a agenda"
          description="Tente de novo em alguns instantes."
          action={
            <Button variant="outline" onClick={() => void q.refetch()}>
              Tentar de novo
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Nada na agenda hoje"
          description="Monte as aulas fixas pelo “+”, ou no computador, no mês e na semana."
        />
      ) : (
        <ul aria-label="Aulas e eventos de hoje" className="rounded-card bg-card px-3.5">
          {rows.map((o) => {
            const strike = o.canceled && 'text-faint line-through';
            const canCancel = !o.canceled && new Date(o.endsAt).getTime() > now;
            return (
              <li
                key={o.id}
                className="flex min-h-[72px] items-center gap-3 border-t border-border py-2 first:border-0"
              >
                <span className={cn('w-11 shrink-0 font-bold tabular-nums', strike)}>
                  {formatMinute(o.startMinute)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block break-words text-[14.5px] font-bold', strike)}>
                    {o.title}
                  </span>
                  <span className="block break-words text-xs text-muted-foreground">
                    {o.canceled
                      ? `cancelada hoje${o.canceledReason ? ` · ${o.canceledReason}` : ''}`
                      : occurrencePlaceLabel(o)}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className="text-[13px] font-bold tabular-nums">{goingCount(o)}</span>
                  <span className="text-xs text-muted-foreground">vou</span>
                </span>
                {canCancel && (
                  <Button
                    variant="secondary"
                    className="h-11 shrink-0 bg-surface-3 px-3.5 font-bold"
                    aria-label={`Cancelar ${o.title}`}
                    aria-expanded={asking?.id === o.id}
                    onClick={() => setAsking(o)}
                  >
                    Cancelar
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {asking && (
        <CancelCard
          key={asking.id}
          groupId={g.id}
          occurrence={asking}
          onDone={done}
          onBack={() => setAsking(null)}
        />
      )}

      <p className="text-xs text-muted-foreground">
        “Vou” é interesse. Reserva e presença ficam no app da academia.
      </p>
    </section>
  );
}
