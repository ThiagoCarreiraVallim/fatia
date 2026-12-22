'use client';

import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Crown, Lock, Plus } from 'lucide-react';
import {
  ApiError,
  fileFollowLine,
  fileTabs,
  lockedCopy,
  memberFileApi,
  panelHref,
  type FileTabKey,
  type MemberFile as MemberFileData,
  type ShareScope,
} from '@fatia/api-client';
import { ParentLink, useTopBarTitle } from '@/components/layout/app-top-bar';
import { usePanelVisit } from '@/components/org/panel-visit';
import { PanelActions } from '@/components/org/panel-actions';
import { useOptionalSidePanel } from '@/components/org/side-panel';
import { ScopeReading } from '@/components/sharing/member-reading';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { AddPlanForm } from './add-plan-form';
import { FileAgenda } from './file-agenda';
import { FileBody } from './file-body';
import { FilePlans } from './file-plans';
import { FileSummary } from './file-summary';
import { fileKeys } from './keys';

/** O nome da categoria no cadeado ("Ana não compartilha Corpo"). */
const LOCK_LABEL: Partial<Record<FileTabKey, string>> = {
  workout: 'Treino',
  nutrition: 'Alimentação',
  photos: 'Fotos das refeições',
  body: 'Corpo',
  habits: 'Hábitos e metas',
};

const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

function Locked({ name, label }: { name: string; label: string }) {
  const c = lockedCopy(name, label);
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/30 p-6 text-center">
      <Lock size={20} aria-hidden className="mx-auto text-muted-foreground" />
      <p className="mt-3 text-sm font-bold text-foreground">{c.title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{c.body}</p>
    </div>
  );
}

/** As categorias liberadas de uma aba, cada uma uma leitura própria na trilha. */
function ScopesTab({
  file,
  scopes,
  extra,
}: {
  file: MemberFileData;
  scopes: ShareScope[];
  extra?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      {scopes
        .filter((s) => file.grantedToMe.includes(s))
        .map((s) => (
          <ScopeReading key={s} membershipId={file.membershipId} scope={s} />
        ))}
      {extra}
    </div>
  );
}

/**
 * A ficha da pessoa (#402, Pn-05). Um lugar só para a equipe: resumo, planos,
 * as categorias que ela compartilha e a agenda planejada. Cada categoria aberta
 * entra no histórico de acesso que ela vê.
 */
export function MemberFile({ groupId, membershipId }: { groupId: string; membershipId: string }) {
  const panel = useOptionalSidePanel();
  // "Abrir na ficha" de uma resposta de questionário (#391) cai em Planos, já aberta;
  // "Ver resultado" da tabela de avaliações (Pn-17, #383) abre direto em Corpo.
  const params = useSearchParams();
  const resposta = params.get('resposta');
  const [tab, setTab] = usePanelVisit<FileTabKey>(
    `file:${membershipId}`,
    resposta ? 'plans' : params.get('tab') === 'body' ? 'body' : 'summary',
  );
  const [inlineAdd, setInlineAdd] = useState(false);
  const tabList = useRef<HTMLDivElement>(null);
  const now = useMemo(() => new Date(), []);
  const q = useQuery({
    queryKey: fileKeys.file(groupId, membershipId),
    queryFn: () => memberFileApi.file(groupId, membershipId),
  });
  useTopBarTitle(q.data?.name);

  if (q.isPending) return <Skeleton className="h-60 rounded-2xl bg-card" />;
  if (q.isError) {
    const sumiu = q.error instanceof ApiError && (q.error.isNotFound || q.error.status === 403);
    return (
      <EmptyState
        title={sumiu ? 'Ficha indisponível' : 'Não deu para abrir a ficha'}
        description={
          sumiu
            ? 'A pessoa saiu da comunidade, o endereço está errado, ou seu papel não abre fichas.'
            : 'Tente de novo em instantes.'
        }
      />
    );
  }

  const file = q.data;
  const first = firstNameOf(file.name);
  const tabs = fileTabs(file.grantedToMe);
  const current = tabs.find((t) => t.key === tab) ?? tabs[0]!;
  const activeCount = file.plans.workout.filter((p) => p.status !== 'ENDED').length;

  const openAdd = () => {
    const close = () => {
      panel?.close();
      setInlineAdd(false);
    };
    if (panel) {
      panel.open({
        title: `Adicionar plano para a ${first}`,
        subtitle: 'treino da biblioteca',
        body: (
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <AddPlanForm file={file} firstName={first} onDone={close} />
          </div>
        ),
      });
    } else {
      setInlineAdd(true);
    }
  };

  return (
    <div className="min-w-0 space-y-3 md:space-y-4">
      <header className="flex flex-wrap items-start gap-3">
        <ParentLink
          href={panelHref(groupId, 'members')}
          aria-label="Voltar para Membros"
          className="hidden size-11 items-center justify-center rounded-full border border-border-strong bg-card hover:bg-muted md:flex"
        >
          <ArrowLeft size={18} aria-hidden />
        </ParentLink>
        <div
          aria-hidden
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-sm font-bold text-primary"
        >
          {initials(file.name)}
        </div>
        {/* Largura mínima: no celular o botão desce para a linha de baixo em vez de espremer o nome. */}
        <div className="min-w-0 flex-[1_1_12rem] [overflow-wrap:anywhere]">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl font-bold text-foreground">{file.name}</h1>
            {file.proByGroup && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                <Crown size={12} aria-hidden />
                PRO pela academia
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{fileFollowLine(file)}</p>
        </div>
        {file.canSendPlans && (
          <PanelActions>
            <Button size="bar" onClick={openAdd}>
              <Plus aria-hidden /> Adicionar plano
            </Button>
          </PanelActions>
        )}
      </header>

      {inlineAdd && (
        <section className="rounded-2xl border border-subtle bg-card p-4">
          <h2 className="mb-3 text-sm font-bold text-foreground">{`Adicionar plano para a ${first}`}</h2>
          <AddPlanForm file={file} firstName={first} onDone={() => setInlineAdd(false)} />
        </section>
      )}

      <div className="-mx-4 overflow-x-auto px-4">
        <div
          ref={tabList}
          role="tablist"
          aria-label="Seções da ficha"
          className="flex min-w-max gap-1"
        >
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              data-section={t.key}
              aria-selected={t.key === current.key}
              onClick={() => setTab(t.key)}
              className={cn(
                'flex min-h-11 scroll-mt-52 items-center gap-1.5 rounded-xl px-3 text-sm font-bold',
                t.key === current.key
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              {t.locked && <Lock size={12} role="img" aria-label="não compartilhado" />}
              {t.label}
              {t.key === 'plans' && activeCount > 0 && (
                <span className="rounded-full bg-background/30 px-1.5 text-[10px]">
                  {activeCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground">
        Cada categoria que você abre entra no histórico de acesso dela.
      </p>

      <div role="tabpanel" aria-label={current.label}>
        {current.key === 'body' ? (
          // Corpo e avaliações (#383): o pedido aparece mesmo sem Corpo (Pn-05c).
          <FileBody file={file} firstName={first} />
        ) : current.locked ? (
          <Locked name={file.name} label={LOCK_LABEL[current.key] ?? current.label} />
        ) : current.key === 'summary' ? (
          <FileSummary
            file={file}
            firstName={first}
            now={now}
            onTab={(key) => {
              setTab(key);
              const control = tabList.current?.querySelector<HTMLButtonElement>(
                `[data-section="${key}"]`,
              );
              control?.focus({ preventScroll: true });
              control?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
            }}
          />
        ) : current.key === 'plans' ? (
          <FilePlans file={file} firstName={first} onAdd={openAdd} openResponseId={resposta} />
        ) : current.key === 'agenda' ? (
          <FileAgenda file={file} />
        ) : current.key === 'workout' ? (
          <ScopesTab
            file={file}
            scopes={['WORKOUT']}
            extra={
              <p className="text-[11px] text-muted-foreground">
                Detalhe da sessão e recordes do mês chegam com a tela de sessão (#399).
              </p>
            }
          />
        ) : current.key === 'nutrition' ? (
          <ScopesTab file={file} scopes={['NUTRITION']} />
        ) : current.key === 'photos' ? (
          <ScopesTab file={file} scopes={['MEAL_PHOTOS']} />
        ) : (
          <ScopesTab file={file} scopes={['HABITS', 'GOALS']} />
        )}
      </div>
    </div>
  );
}
