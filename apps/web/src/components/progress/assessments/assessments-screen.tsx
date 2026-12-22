'use client';

import { surface } from '@fatia/design';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  assessmentDay,
  assessmentHighlights,
  assessmentKeys,
  assessmentsApi,
  authorLine,
  initialsOf,
  requestDueLine,
  requestHeadline,
  type Assessment,
  type AssessmentRequest,
} from '@fatia/api-client';
import { TopBarActions } from '@/components/layout/app-top-bar';
import { headerButtonClass } from '@/components/layout/tab-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/**
 * Avaliações (prancha Al-G2, #383): os pedidos da equipe com "Fazer", as que a
 * equipe registrou junto esperando o aceite, e a linha do tempo, da mais nova
 * para a mais antiga, com quem registrou, peso, % de gordura e cintura.
 */
export function AssessmentsScreen() {
  const list = useQuery({ queryKey: assessmentKeys.list(), queryFn: () => assessmentsApi.list() });
  const requests = useQuery({
    queryKey: assessmentKeys.requests(),
    queryFn: () => assessmentsApi.requests(),
  });
  const items = list.data?.assessments ?? [];

  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      <TopBarActions>
        <Link
          href="/progress/assessments/new"
          aria-label="Nova avaliação"
          className={headerButtonClass('lime')}
        >
          <Icon name="plus" />
        </Link>
      </TopBarActions>

      {(requests.data ?? []).map((r) => (
        <RequestBanner key={r.id} request={r} />
      ))}
      {(list.data?.toConfirm ?? []).map((a) => (
        <ConfirmBanner key={a.id} assessment={a} />
      ))}

      {list.isError && (
        <ErrorState
          message="Não deu para carregar as avaliações."
          onRetry={() => void list.refetch()}
        />
      )}
      {list.isLoading && <Skeleton className="h-[320px] rounded-card" />}

      {list.data && items.length === 0 && (
        <EmptyState
          dsIcon="ruler"
          title="Nenhuma avaliação ainda"
          description="Registre peso, medidas, dobras, bioimpedância ou testes. Tudo é opcional, e só você vê, a não ser que compartilhe Corpo com uma comunidade."
          action={
            <Button asChild size="lg">
              <Link href="/progress/assessments/new">Nova avaliação</Link>
            </Button>
          }
        />
      )}

      {items.length > 0 && (
        <Button
          asChild={items.length >= 2}
          variant="outline"
          size="lg"
          full
          disabled={items.length < 2}
        >
          {items.length >= 2 ? (
            <Link href="/progress/assessments/compare">
              <Icon name="layers" size={16} />
              Comparar duas datas
            </Link>
          ) : (
            <>
              <Icon name="layers" size={16} />
              Comparar duas datas
            </>
          )}
        </Button>
      )}

      {items.length > 0 && (
        <ol className="relative flex flex-col pl-[22px]" aria-label="Avaliações, da mais recente">
          <span
            aria-hidden
            className="absolute bottom-5 left-[6px] top-2.5 w-0.5 rounded-full bg-border"
          />
          {items.map((a, i) => (
            <li key={a.id} className="relative flex flex-col gap-2 pb-[18px]">
              <span
                aria-hidden
                className={cn(
                  'absolute -left-[20px] top-1.5 h-3 w-3 rounded-full shadow-[0_0_0_4px_hsl(var(--background))]',
                  i === 0 ? 'bg-primary' : 'bg-border-strong',
                )}
              />
              <div className="flex flex-wrap items-center justify-between gap-1">
                <b className="text-[15px]">{assessmentDay(a.takenOn)}</b>
                <span className="text-[13px] text-muted-foreground">{authorLine(a)}</span>
              </div>
              <Link
                href={`/progress/assessments/${a.id}`}
                aria-label={`Avaliação de ${assessmentDay(a.takenOn)}`}
                className={`flex flex-wrap justify-between gap-3 ${surface.card} px-4 py-3.5 hover:bg-surface-3`}
              >
                {assessmentHighlights(a).map((h) => (
                  <span key={h.key} className="flex flex-col gap-1">
                    <span className="font-display text-[22px] font-bold leading-tight tabular-nums">
                      {h.value}
                    </span>
                    <span className="text-[13px] text-muted-foreground">{h.label}</span>
                  </span>
                ))}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function RequestBanner({ request: r }: { request: AssessmentRequest }) {
  return (
    <Link
      href={`/progress/assessments/requests/${r.id}`}
      className="flex items-center gap-3 rounded-card border border-[hsl(var(--warning)/0.45)] bg-[hsl(var(--warning)/0.12)] p-4"
    >
      <span
        aria-hidden
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-info/25 text-[11px] font-bold text-info"
      >
        {initialsOf(r.requestedByName ?? r.groupName)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-bold">{requestHeadline(r)}</span>
        <span className="text-[13px] text-muted-foreground">{requestDueLine(r)}</span>
      </span>
      <span className="shrink-0 rounded-chip bg-primary px-3.5 py-2 text-[13px] font-bold text-primary-foreground">
        Fazer
      </span>
    </Link>
  );
}

function ConfirmBanner({ assessment: a }: { assessment: Assessment }) {
  const who = a.authorName?.trim().split(/\s+/)[0] ?? 'A equipe';
  return (
    <Link
      href={`/progress/assessments/${a.id}`}
      className="flex items-center gap-3 rounded-card border border-[hsl(var(--info)/0.45)] bg-[hsl(var(--info)/0.12)] p-4"
    >
      <Icon name="ruler" className="shrink-0 text-info" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-bold">{`${who} registrou sua avaliação`}</span>
        <span className="text-[13px] text-muted-foreground">
          {`${assessmentDay(a.takenOn)} · confira e confirme para guardar`}
        </span>
      </span>
      <span className="shrink-0 rounded-chip bg-primary px-3.5 py-2 text-[13px] font-bold text-primary-foreground">
        Ver
      </span>
    </Link>
  );
}
