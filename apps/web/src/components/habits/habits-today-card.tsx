'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { habitsApi, habitsCountLabel } from '@fatia/api-client';
import { Icon } from '@/components/ui/icon';
import { HABITS_KEY, HabitRow, useHabitToggle } from './habits-screen';

/** Quantos hábitos do dia o cartão mostra; o resto fica na lista. */
const SHOWN = 3;

/**
 * "Hábitos x de y" no Hoje (#390, Al-S2): os de hoje que faltam com a marca de
 * um toque; o título abre a lista. Sem hábito, um convite curto à biblioteca.
 */
export function HabitsTodayCard() {
  const list = useQuery({ queryKey: HABITS_KEY, queryFn: habitsApi.today });
  const toggle = useHabitToggle();
  const data = list.data;
  if (!data) return null;

  const due = data.items.filter((h) => h.today.due);
  const shown = [...due.filter((h) => !h.today.done), ...due.filter((h) => h.today.done)].slice(
    0,
    SHOWN,
  );
  const empty = data.items.length === 0;

  return (
    <section aria-label="Hábitos" className="flex flex-col gap-2 rounded-card bg-card p-4">
      <Link href="/habits" className="-my-1 flex min-h-11 items-center justify-between">
        <span className="flex items-center gap-2">
          <Icon name="habit" size={18} className="text-brand" />
          <b className="text-[15px]">Hábitos</b>
        </span>
        <span className="flex items-center gap-1 text-xs text-faint">
          {!empty && habitsCountLabel(data)}
          <Icon name="chevR" size={16} />
        </span>
      </Link>
      {data.pending.length > 0 && (
        <span className="text-xs font-semibold text-primary-text">
          {data.pending.length === 1
            ? '1 hábito da equipe para aceitar'
            : `${data.pending.length} hábitos da equipe para aceitar`}
        </span>
      )}
      {empty ? (
        <Link href="/habits" className="flex min-h-11 items-center text-sm text-muted-foreground">
          Nenhum hábito ainda. Escolher na biblioteca
        </Link>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{data.message}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {shown.map((h) => (
            <HabitRow key={h.id} h={h} compact onToggle={(x) => toggle.mutate(x)} />
          ))}
        </ul>
      )}
    </section>
  );
}
