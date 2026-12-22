'use client';

import { surface } from '@fatia/design';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Columns3,
  Crown,
  Plus,
  Search,
  SlidersHorizontal,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import {
  friendlyErrorMessage,
  MEMBER_TABS,
  SHARE_SCOPE_LABEL,
  accompanyOptions,
  filterPanelMembers,
  joinedViaLabel,
  memberTabCounts,
  memberViaOptions,
  orgApi,
  pageRangeLabel,
  paginate,
  panelApi,
  panelHref,
  panelSections,
  groupCan,
  seatsApi,
  type MemberBulkAction,
  type MemberTab,
  type PanelMember,
} from '@fatia/api-client';
import { usePanelVisit } from '@/components/org/panel-visit';
import { PanelActions } from '@/components/org/panel-actions';
import { useOrgGroup } from '@/components/org/org-shell';
import { headerButtonClass } from '@/components/layout/tab-header';
import { orgKeys } from '@/components/community/query-keys';
import { InvitePanel } from '@/components/org/invite-panel';
import { MemberPanel, memberSinceLabel, memberStatusLabel } from '@/components/org/member-panel';
import { useOptionalSidePanel, type SidePanelContent } from '@/components/org/side-panel';
import { usePanelMembers } from '@/components/org/use-panel-members';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 10;

type Coluna = 'via' | 'accompanied' | 'status' | 'shares' | 'seat';

const COLUNAS: { key: Coluna; label: string }[] = [
  { key: 'via', label: 'Entrou por' },
  { key: 'accompanied', label: 'Acompanha' },
  { key: 'status', label: 'Status' },
  { key: 'shares', label: 'Compartilha' },
  { key: 'seat', label: 'Assento' },
];

const TODAS: Coluna[] = COLUNAS.map((c) => c.key);

/** As colunas escolhidas ficam neste navegador; sem armazenamento, todas aparecem. */
function readCols(groupId: string): Coluna[] {
  if (typeof window === 'undefined') return TODAS;
  try {
    const raw = window.localStorage.getItem(`fatia:panel-members-cols:${groupId}`);
    const lidas = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(lidas)) return TODAS.filter((c) => lidas.includes(c));
  } catch {
    // sem armazenamento: todas as colunas
  }
  return TODAS;
}

function writeCols(groupId: string, cols: Coluna[]) {
  try {
    window.localStorage.setItem(`fatia:panel-members-cols:${groupId}`, JSON.stringify(cols));
  } catch {
    // o navegador recusou: vale só nesta visita
  }
}

function apiErrorMessage(err: unknown, fallback: string): string {
  return friendlyErrorMessage(err, fallback);
}

const initials = (nome: string) =>
  nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

/** Só membro ativo entra na seleção: as ações em massa valem para ele. */
const canSelect = (m: PanelMember) => m.status === 'ACTIVE' && m.role === 'MEMBER';
/** Ficha da pessoa (#402): membro ativo; a página só abre para dono e profissional. */
const hasMemberFile = (m: PanelMember) => m.status === 'ACTIVE' && m.role === 'MEMBER';

function ColumnsMenu({ cols, onChange }: { cols: Coluna[]; onChange: (c: Coluna[]) => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div
      className="relative"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setAberto(false);
      }}
    >
      <Button
        variant="outline"
        className="gap-1"
        aria-expanded={aberto}
        aria-haspopup="menu"
        onClick={() => setAberto(!aberto)}
      >
        <Columns3 size={16} aria-hidden /> Colunas
      </Button>
      {aberto && (
        <div
          role="menu"
          aria-label="Colunas"
          className="absolute right-0 z-30 mt-1 w-52 rounded-xl border border-border bg-popover p-1 shadow-lg"
        >
          {COLUNAS.map((c) => {
            const on = cols.includes(c.key);
            return (
              <button
                key={c.key}
                type="button"
                role="menuitemcheckbox"
                aria-checked={on}
                onClick={() => onChange(on ? cols.filter((x) => x !== c.key) : [...cols, c.key])}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-muted"
              >
                <span
                  aria-hidden
                  className={cn(
                    'h-4 w-4 rounded border',
                    on ? 'border-primary bg-primary' : 'border-border',
                  )}
                />
                {c.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Membros (Pn-04): abas, busca, "Entrou por", colunas, páginas, seleção com
 * ações em massa e a pessoa no painel lateral. Cada ação segue o papel
 * (#404): dono e admin distribuem alunos, só o dono mexe em assento, a
 * recepção vê nome e situação e aprova entradas, o profissional abre a ficha.
 */
export default function OrgMembersPage() {
  const g = useOrgGroup();
  const fatura = groupCan(g, 'billing.manage');
  const distribui = groupCan(g, 'member.assign');
  const aprova = groupCan(g, 'member.approve');
  const recusa = groupCan(g, 'member.remove');
  const abreFicha = groupCan(g, 'member.file');
  const qc = useQueryClient();
  const painel = useOptionalSidePanel();
  const params = useSearchParams();
  const inicial = params.get('filtro');
  // "Distribuir" da tela Equipe (#404): só quem esta pessoa acompanha.
  const [filters, setFilters] = usePanelVisit('members', {
    responsavel: params.get('responsavel'),
    aba: (inicial === 'pending' ? 'pending' : 'all') as MemberTab,
    busca: '',
    via: '',
    pagina: 1,
    filtersOpen: false,
  });
  const { responsavel, aba, busca, via, pagina, filtersOpen } = filters;
  const [sel, setSel] = useState<string[]>([]);
  const [cols, setCols] = useState<Coluna[]>(() => readCols(g.id));
  const [recusando, setRecusando] = useState<PanelMember | null>(null);
  const [emLinha, setEmLinha] = useState<SidePanelContent | null>(null);

  const membros = usePanelMembers(g.id);
  const assentos = useQuery({
    queryKey: orgKeys.seats(g.id),
    queryFn: () => seatsApi.get(g.id),
    enabled: fatura,
  });
  const contadores = useQuery({
    queryKey: orgKeys.panelCounts(g.id),
    queryFn: () => panelApi.counts(g.id),
  });

  const todos = membros.data ?? [];
  const lista = filterPanelMembers(todos, {
    tab: aba,
    q: busca,
    via: via || null,
    accompaniedBy: responsavel,
  });
  const nomeResponsavel = responsavel
    ? (todos.find((m) => m.membershipId === responsavel)?.name ?? null)
    : null;
  const pg = paginate(lista, pagina, PAGE_SIZE);
  const contagem = memberTabCounts(todos);
  const origens = memberViaOptions(todos);
  const acompanhantes = accompanyOptions(todos);
  const ativos = todos.filter((m) => m.status === 'ACTIVE').length;

  // A recepção recebe só nome e situação; o assento é do dono (#404).
  const showColumn = (c: Coluna) =>
    cols.includes(c) && (c !== 'seat' || fatura) && (c === 'status' || g.role !== 'RECEPTION');
  const updateColumns = (c: Coluna[]) => {
    setCols(c);
    writeCols(g.id, c);
  };
  const applyFilter = (change: Partial<typeof filters>) => {
    setFilters({ ...filters, ...change, pagina: 1 });
    setSel([]);
  };

  const openPanel = (c: SidePanelContent) => (painel ? painel.open(c) : setEmLinha(c));
  const closePanel = () => (painel ? painel.close() : setEmLinha(null));
  const openMember = (m: PanelMember) =>
    openPanel({
      title: m.name,
      subtitle: 'Membros · acompanhamento, assento e o que compartilha',
      body: <MemberPanel group={g} membershipId={m.membershipId} onClose={closePanel} />,
    });
  const canViewTeam = panelSections(g.role).some((s) => s.section === 'team');
  const inviteMember = () =>
    openPanel({
      title: `Convidar para a ${g.name}`,
      subtitle: 'Membros · convite por link ou e-mail',
      body: <InvitePanel group={g} onDone={closePanel} />,
    });

  const refreshMembers = () => void qc.invalidateQueries({ queryKey: orgKeys.all(g.id) });
  const fail = (fallback: string) => (err: unknown) => toast(apiErrorMessage(err, fallback));

  const aprovar = useMutation({
    mutationFn: (m: PanelMember) => orgApi.approve(g.id, m.membershipId, 'MEMBER'),
    onSuccess: (_r, m) => {
      toast(`${m.name} entrou na comunidade.`);
      refreshMembers();
    },
    onError: fail('Não deu para aprovar agora.'),
  });
  const recusar = useMutation({
    mutationFn: (m: PanelMember) => orgApi.removeMember(g.id, m.membershipId),
    onSuccess: () => {
      toast('Pedido recusado.');
      setRecusando(null);
      refreshMembers();
    },
    onError: fail('Não deu para recusar agora.'),
  });
  const lote = useMutation({
    mutationFn: (v: { action: MemberBulkAction; to?: string | null }) =>
      orgApi.bulkMembers(g.id, {
        action: v.action,
        membershipIds: sel,
        ...(v.action === 'accompany' ? { accompaniedByMembershipId: v.to ?? null } : {}),
      }),
    onSuccess: (_r, v) => {
      const n = sel.length;
      const pessoas = n === 1 ? '1 pessoa' : `${n} pessoas`;
      if (v.action === 'accompany') {
        const nome = acompanhantes.find((a) => a.membershipId === v.to)?.name;
        toast(nome ? `${pessoas} agora com ${nome}` : `${pessoas} sem acompanhamento`);
      } else {
        toast(
          v.action === 'seat'
            ? `Assento PRO dado para ${pessoas}`
            : `Assento PRO liberado de ${pessoas}`,
        );
      }
      setSel([]);
      refreshMembers();
    },
    onError: fail('Não deu para aplicar a ação agora.'),
  });

  const daPagina = pg.items.filter(canSelect).map((m) => m.membershipId);
  const todosMarcados = daPagina.length > 0 && daPagina.every((id) => sel.includes(id));
  const toggleMember = (id: string) =>
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const cards: { label: string; value: string; sub: string }[] = [
    { label: 'Ativos', value: String(ativos), sub: `de ${todos.length - contagem.left} membros` },
    { label: 'Aguardando', value: String(contagem.pending), sub: 'pedidos para entrar' },
    {
      label: 'Sem acompanhamento',
      value: String(contagem.unassigned),
      sub: 'membros ativos sem ninguém',
    },
    ...(fatura && assentos.data?.pool
      ? [
          {
            label: 'Assentos PRO',
            value: `${assentos.data.assigned}/${assentos.data.pool.seats}`,
            sub: `${Math.max(0, assentos.data.pool.seats - assentos.data.assigned)} livres`,
          },
        ]
      : []),
  ];

  return (
    <div className="min-w-0 space-y-2 md:space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="sr-only md:not-sr-only md:flex-1 md:font-display md:text-xl md:font-bold">
          Membros
        </h1>
        <PanelActions
          mobile={
            <button
              type="button"
              aria-label="Convidar"
              className={headerButtonClass('lime')}
              onClick={inviteMember}
            >
              <Plus size={20} aria-hidden />
            </button>
          }
        >
          {canViewTeam && (
            <Link
              href={panelHref(g.id, 'team')}
              className={buttonVariants({ variant: 'outline', size: 'bar' })}
            >
              <ShieldCheck aria-hidden /> Equipe
            </Link>
          )}
          <Button size="bar" onClick={inviteMember}>
            <Plus aria-hidden /> Convidar
          </Button>
        </PanelActions>
      </div>

      <div className="grid min-w-0 gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto] md:items-center md:gap-y-4">
        <div className="flex min-w-0 items-center gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar por nome</span>
            <Search
              size={16}
              aria-hidden
              className="pointer-events-none absolute left-[12px] top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={busca}
              onChange={(e) => applyFilter({ busca: e.target.value })}
              placeholder="Filtrar por nome"
              type="search"
              className="rounded-field bg-muted pl-[36px] md:h-11"
            />
          </label>
          <Button
            variant="outline"
            aria-label="Filtros e resumo"
            aria-controls="member-filters"
            aria-expanded={filtersOpen}
            onClick={() => setFilters({ ...filters, filtersOpen: !filtersOpen })}
            className={cn(
              'size-[44px] shrink-0 rounded-field p-0 md:hidden',
              (filtersOpen || via) && 'border-primary bg-primary-soft text-primary',
            )}
          >
            <SlidersHorizontal size={18} aria-hidden />
          </Button>
        </div>
        <div
          id="member-filters"
          className={cn('min-w-0 gap-2 md:contents', filtersOpen ? 'grid' : 'hidden')}
        >
          <ul
            aria-label="Resumo dos membros"
            className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2 md:col-span-full md:row-start-1"
          >
            {cards.map((c) => (
              <li
                key={c.label}
                className={cn(surface.card, 'min-w-0 p-3 [overflow-wrap:anywhere]')}
              >
                <p className="text-xs text-muted-foreground">{c.label}</p>
                <p className="font-display text-2xl font-bold">{c.value}</p>
                <p className="text-xs text-muted-foreground">{c.sub}</p>
              </li>
            ))}
          </ul>

          <select
            aria-label="Entrou por"
            value={via}
            onChange={(e) => applyFilter({ via: e.target.value })}
            className="h-11 min-w-0 max-w-full rounded-xl border border-input bg-background px-3 text-sm"
          >
            <option value="">Entrou por: todas</option>
            {origens.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <ColumnsMenu cols={cols} onChange={updateColumns} />
        </div>
      </div>
      <div
        role="group"
        aria-label="Filtrar membros"
        className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:px-0"
      >
        {MEMBER_TABS.map((t) => (
          <button
            key={t.tab}
            type="button"
            aria-pressed={aba === t.tab}
            onClick={() => applyFilter({ aba: t.tab })}
            className={cn(
              'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold',
              aba === t.tab ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
            )}
          >
            {t.label} <span className="text-xs opacity-80">{contagem[t.tab]}</span>
          </button>
        ))}
        <Link
          href={panelHref(g.id, 'activation')}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-muted px-4 text-sm font-semibold text-foreground hover:bg-muted/70"
        >
          Convite pendente{' '}
          <span className="text-xs opacity-80">{contadores.data?.pendingInvites ?? 0}</span>
        </Link>
      </div>

      {via && !filtersOpen && (
        <Button
          variant="outline"
          size="sm"
          className="h-auto min-h-11 max-w-full whitespace-normal md:hidden"
          onClick={() => applyFilter({ via: '' })}
          aria-label={`Limpar filtro de origem, ${via}`}
        >
          <span className="break-words">Entrou por: {via}</span>
          <X size={16} aria-hidden />
        </Button>
      )}
      {responsavel && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>
            Acompanhados por <b>{nomeResponsavel ?? 'esta pessoa'}</b>
          </span>
          <Button size="sm" variant="ghost" onClick={() => applyFilter({ responsavel: null })}>
            Ver todos
          </Button>
        </div>
      )}

      {distribui && sel.length > 0 && (
        <div
          role="region"
          aria-label="Ações em massa"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-primary/40 bg-primary/5 p-3"
        >
          <b className="text-sm">
            {sel.length === 1 ? '1 selecionado' : `${sel.length} selecionados`}
          </b>
          <select
            aria-label="Trocar responsável"
            value=""
            disabled={lote.isPending}
            onChange={(e) =>
              e.target.value &&
              lote.mutate({
                action: 'accompany',
                to: e.target.value === 'none' ? null : e.target.value,
              })
            }
            className="h-11 max-w-full rounded-xl border border-input bg-background px-3 text-sm"
          >
            <option value="">Trocar responsável…</option>
            {acompanhantes.map((a) => (
              <option key={a.membershipId} value={a.membershipId}>
                {a.name}
              </option>
            ))}
            <option value="none">Ninguém</option>
          </select>
          {fatura && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={lote.isPending}
                onClick={() => lote.mutate({ action: 'seat' })}
              >
                Dar assento
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={lote.isPending}
                onClick={() => lote.mutate({ action: 'unseat' })}
              >
                Tirar assento
              </Button>
            </>
          )}
          <span className="text-xs text-muted-foreground">
            as ações valem só para quem está ativo
          </span>
          <Button size="sm" variant="ghost" onClick={() => setSel([])}>
            Limpar
          </Button>
        </div>
      )}

      {membros.isPending && <Skeleton className="h-48 rounded-2xl bg-card" />}
      {membros.isError && (
        <EmptyState
          title="Não deu para carregar os membros"
          action={
            <Button variant="outline" onClick={() => membros.refetch()}>
              Tentar novamente
            </Button>
          }
        />
      )}
      {membros.data && lista.length === 0 && (
        <EmptyState
          icon={Users}
          title={aba === 'pending' ? 'Nenhum pedido aguardando' : 'Ninguém por aqui'}
          description={
            aba === 'all' && !busca && !via ? 'Convide pessoas pelo botão Convidar.' : undefined
          }
        />
      )}

      {pg.items.length > 0 && (
        <div className={cn(surface.card, 'min-w-0 overflow-x-auto')}>
          <table className="block w-full text-sm md:table">
            <thead className="block md:table-header-group">
              <tr className="flex min-h-11 items-center border-b border-subtle text-left text-xs text-muted-foreground md:table-row">
                {distribui && (
                  <th className="w-10 p-3">
                    <Checkbox
                      label="Selecionar todos desta página"
                      checked={todosMarcados}
                      onCheckedChange={(on) =>
                        setSel((s) =>
                          on
                            ? [...new Set([...s, ...daPagina])]
                            : s.filter((id) => !daPagina.includes(id)),
                        )
                      }
                      className={daPagina.length ? '' : 'invisible'}
                    />
                  </th>
                )}
                <th className="p-3 font-semibold">Pessoa</th>
                {showColumn('via') && (
                  <th className="hidden whitespace-nowrap p-3 font-semibold md:table-cell">
                    Entrou por
                  </th>
                )}
                {showColumn('accompanied') && (
                  <th className="hidden p-3 font-semibold md:table-cell">Acompanha</th>
                )}
                {showColumn('status') && (
                  <th className="sr-only md:not-sr-only md:p-3 md:font-semibold">Status</th>
                )}
                {showColumn('shares') && (
                  <th className="hidden p-3 font-semibold xl:table-cell">Compartilha</th>
                )}
                {showColumn('seat') && (
                  <th className="hidden p-3 font-semibold md:table-cell">Assento</th>
                )}
                <th className="p-3">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody className="block divide-y divide-subtle md:table-row-group">
              {pg.items.map((m) => {
                const pendente = m.status === 'INVITED';
                const marcado = sel.includes(m.membershipId);
                return (
                  <tr
                    key={m.membershipId}
                    className={cn(
                      'grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-1 px-2 py-2 md:table-row md:[&>td]:py-2',
                      marcado && 'bg-primary/5',
                    )}
                  >
                    {distribui && (
                      <td className="col-start-1 row-span-2 row-start-1 px-2 md:p-3">
                        {canSelect(m) && (
                          <Checkbox
                            label={`Selecionar ${m.name}`}
                            checked={marcado}
                            onCheckedChange={() => toggleMember(m.membershipId)}
                          />
                        )}
                      </td>
                    )}
                    <td className="col-start-2 row-start-1 min-w-0 md:min-w-44 md:p-3">
                      <button
                        type="button"
                        aria-label={`Abrir ${m.name}`}
                        onClick={() => openMember(m)}
                        className="flex min-h-11 w-full items-center gap-2 rounded-lg text-left [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span
                          aria-hidden
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold"
                        >
                          {initials(m.name)}
                        </span>
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                            {m.name}
                            {m.hasAiSeat && (
                              <Crown size={12} aria-hidden className="text-primary md:hidden" />
                            )}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {memberSinceLabel(m)}
                          </span>
                        </span>
                      </button>
                    </td>
                    {showColumn('via') && (
                      <td className="hidden p-3 md:table-cell">{joinedViaLabel(m)}</td>
                    )}
                    {showColumn('accompanied') && (
                      <td className="hidden p-3 md:table-cell">
                        {m.accompaniedBy ? (
                          <Badge variant="outline">{m.accompaniedBy.name}</Badge>
                        ) : m.role === 'MEMBER' && m.status !== 'LEFT' ? (
                          <Badge variant="outline" className="border-warning/50 text-warning">
                            Ninguém
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    {showColumn('status') && (
                      <td className="col-start-2 row-start-2 pl-11 text-xs text-muted-foreground md:p-3 md:text-sm md:text-foreground">
                        {pendente ? (
                          <Badge variant="outline">Aguardando</Badge>
                        ) : (
                          memberStatusLabel(m)
                        )}
                      </td>
                    )}
                    {showColumn('shares') && (
                      <td className="hidden p-3 text-xs text-muted-foreground xl:table-cell">
                        {(m.scopesGrantedToMe ?? []).map((s) => SHARE_SCOPE_LABEL[s]).join(', ') ||
                          '—'}
                      </td>
                    )}
                    {showColumn('seat') && (
                      <td className="hidden p-3 md:table-cell">
                        {m.hasAiSeat ? (
                          <Badge variant="secondary" className="gap-1">
                            <Crown size={12} aria-hidden /> PRO
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    <td
                      className={cn(
                        'min-w-0 md:p-3 md:text-right',
                        pendente && aprova
                          ? 'col-span-full row-start-3 pt-2'
                          : 'col-start-3 row-span-2 row-start-1',
                      )}
                    >
                      {pendente && aprova && (
                        <span className="flex flex-wrap gap-2 [&>button]:min-h-11 [&>button]:flex-1 md:inline-flex md:flex-nowrap">
                          <Button
                            size="sm"
                            disabled={aprovar.isPending}
                            onClick={() => aprovar.mutate(m)}
                          >
                            Aprovar
                          </Button>
                          {recusa && (
                            <Button size="sm" variant="outline" onClick={() => setRecusando(m)}>
                              Recusar
                            </Button>
                          )}
                        </span>
                      )}
                      {/* A ficha (#402) é de quem é membro, com ou sem nada compartilhado:
                          planos e agenda são da equipe, e o cadeado fica nas abas. */}
                      {abreFicha && hasMemberFile(m) && (
                        <Link
                          href={`${panelHref(g.id, 'members')}/${m.membershipId}`}
                          className="inline-flex min-h-11 items-center rounded-xl bg-primary-soft px-3 text-sm font-semibold text-primary hover:bg-muted"
                        >
                          Ficha
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {lista.length > PAGE_SIZE && (
        <nav aria-label="Páginas" className="flex flex-wrap items-center gap-2 [&>button]:min-h-11">
          <p className="min-w-28 flex-1 text-xs text-muted-foreground">{pageRangeLabel(pg)}</p>
          <Button
            size="sm"
            variant="outline"
            disabled={pg.page <= 1}
            onClick={() => setFilters({ ...filters, pagina: pg.page - 1 })}
          >
            Anterior
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pg.page >= pg.pages}
            onClick={() => setFilters({ ...filters, pagina: pg.page + 1 })}
          >
            Próxima
          </Button>
        </nav>
      )}

      {emLinha && (
        <section
          aria-label={emLinha.title}
          className="flex flex-col rounded-2xl border border-subtle bg-card"
        >
          <div className="flex items-center gap-2 border-b border-subtle p-3">
            <b className="flex-1 text-sm">{emLinha.title}</b>
            <Button size="sm" variant="ghost" onClick={() => setEmLinha(null)}>
              Fechar
            </Button>
          </div>
          {emLinha.body}
        </section>
      )}

      <ConfirmDialog
        open={recusando !== null}
        onOpenChange={(open) => !open && setRecusando(null)}
        title={`Recusar o pedido de ${recusando?.name ?? ''}?`}
        description="A pessoa pode pedir de novo depois, pelo código ou por um convite."
        confirmLabel="Recusar"
        pendingLabel="Recusando..."
        pending={recusar.isPending}
        onConfirm={() => recusando && recusar.mutate(recusando)}
      />
    </div>
  );
}
