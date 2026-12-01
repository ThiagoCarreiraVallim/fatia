'use client';

import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  agendaHref,
  communityAgendaApi,
  todayAgendaCopy,
  type TodayAgendaItem,
} from '@fatia/api-client';
import { communityKeys } from '@/components/community/query-keys';
import { ChipIcon, stagger, todayCard } from '@/components/today/parts';
import { cn } from '@/lib/utils';
import { agendaError } from './agenda-ui';

/**
 * O cartão da agenda no Hoje (Al-H1b, `evSoon` e `evPast`): a aula de hoje em
 * que a pessoa marcou "Vou" e, depois do fim, "Registrar a aula" em 1 toque,
 * sem pedir séries. Some sem deixar buraco quando não há nada (ou a leitura falha).
 */
export function AgendaTodayCards() {
  const qc = useQueryClient();
  const today = useQuery({
    queryKey: communityKeys.agendaToday,
    queryFn: () => communityAgendaApi.today(),
    staleTime: 60_000,
  });
  const register = useMutation({
    mutationFn: (item: TodayAgendaItem) =>
      communityAgendaApi.registerSession(item.groupId, item.occurrence.id),
    onSuccess: (r) => {
      toast(`Aula registrada · ${r.durationMin} min`);
      void qc.invalidateQueries({ queryKey: communityKeys.agendaToday });
      void qc.invalidateQueries({ queryKey: ['workout'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast(agendaError(err, 'Não deu para registrar agora.')),
  });
  if (!today.data?.length) return null;
  return (
    <>
      {today.data.map((item) => {
        const c = todayAgendaCopy(item);
        const key = `${item.groupId}-${item.occurrence.id}`;
        if (c.action === 'register') {
          return (
            <section
              key={key}
              aria-label={item.occurrence.title}
              style={stagger(1)}
              className={cn(
                todayCard,
                'gap-2.5 px-4 py-3.5 shadow-[inset_0_0_0_1.5px_hsl(var(--primary))]',
              )}
            >
              <div className="flex items-center gap-3">
                <ChipIcon icon="cal" tone="lime" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{c.title}</p>
                  <p className="text-b2 text-muted-foreground">{c.eyebrow}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={register.isPending}
                onClick={() => register.mutate(item)}
                className="inline-flex h-[52px] w-full items-center justify-center rounded-field bg-primary text-[15px] font-bold text-primary-foreground disabled:opacity-60"
              >
                {c.line}
              </button>
            </section>
          );
        }
        const href =
          c.action === 'view_session' && item.occurrence.registeredSessionId
            ? `/workout/history/${item.occurrence.registeredSessionId}`
            : agendaHref(item.groupId, item.occurrence.id);
        return (
          <Link
            key={key}
            href={href}
            style={stagger(1)}
            className={cn(
              todayCard,
              'flex-row items-center gap-3 px-4 py-3.5 shadow-[inset_0_0_0_1.5px_hsl(var(--brand))]',
            )}
          >
            <ChipIcon
              icon={c.action === 'view_session' ? 'check' : 'cal'}
              tone={c.action === 'view_session' ? 'lime' : 'brand'}
            />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold uppercase text-faint">{c.eyebrow}</span>
              <span className="block font-bold">{c.title}</span>
              <span className="block text-b2 text-muted-foreground">{c.line}</span>
            </span>
            <span className="inline-flex h-[34px] items-center rounded-chip bg-muted px-3.5 text-[13px] font-bold">
              {c.actionLabel}
            </span>
          </Link>
        );
      })}
    </>
  );
}
