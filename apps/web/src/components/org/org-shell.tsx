'use client';

import { PanelVisitProvider } from './panel-visit';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  BadgeDollarSign,
  CalendarDays,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  ClipboardList,
  CloudOff,
  Crown,
  Dumbbell,
  Eye,
  FileBarChart,
  DoorOpen,
  Gift,
  Layers,
  LayoutGrid,
  ListChecks,
  ListTodo,
  Link2,
  MailWarning,
  LogOut,
  Megaphone,
  MessageSquareText,
  PanelLeft,
  Plug,
  Ruler,
  QrCode,
  Search,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  ShieldOff,
  Trophy,
  User,
  Users,
  type LucideIcon,
  Repeat,
} from 'lucide-react';
import {
  activePanelSection,
  ApiError,
  canOpenPanel,
  groupsApi,
  panelApi,
  panelBreadcrumb,
  panelHref,
  panelFooterLabel,
  panelNav,
  panelNewsApi,
  panelFooterSections,
  type PanelLabelOptions,
  teamRoleLabel,
  usersApi,
  type GroupRole,
  type MyGroup,
  type PanelSection,
} from '@fatia/api-client';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { GroupAvatar } from '@/components/community/group-avatar';
import { useTopBarCurrentTitle } from '@/components/layout/app-top-bar';
import { signOutOfThisBrowser } from '@/components/profile/sign-out-button';
import { cn } from '@/lib/utils';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { orgKeys, panelNewsKey } from '@/components/community/query-keys';
import { DemoBanner, useFirstSteps } from './demo-panel';
import { PanelActionsContext } from './panel-actions';
import { PanelSearch } from './panel-search';
import { useRepeatGuide, useSetup } from './setup-guide';
import { readNavPrefs, writeNavPrefs, type NavPrefs } from './panel-prefs';
import { SidePanel, SidePanelProvider, useSidePanel } from './side-panel';

const OrgGroupContext = createContext<MyGroup | null>(null);

/** A comunidade do painel aberto, já conferida como da equipe. */
export function useOrgGroup(): MyGroup {
  const g = useContext(OrgGroupContext);
  if (!g) throw new Error('useOrgGroup fora do painel');
  return g;
}

const ICONE: Record<PanelSection, LucideIcon> = {
  overview: LayoutGrid,
  review: ListChecks,
  members: Users,
  team: ShieldCheck,
  reception: QrCode,
  invites: Link2,
  activation: MailWarning,
  report: FileBarChart,
  origins: Share2,
  assessments: Ruler,
  seats: Crown,
  send: Send,
  content: BookOpen,
  programs: Layers,
  questionnaires: ClipboardList,
  automations: Repeat,
  habits: ListTodo,
  exercises: Dumbbell,
  moderation: Megaphone,
  announcements: MessageSquareText,
  agenda: CalendarDays,
  challenges: Trophy,
  benefits: Gift,
  welcome: DoorOpen,
  offers: BadgeDollarSign,
  agent: Bot,
  assistant: Sparkles,
  demo: Eye,
  updates: Sparkles,
  integrations: Plug,
  settings: Settings,
};

const ROLE_SHORT: Record<GroupRole, string> = {
  OWNER: 'dono',
  ADMIN: 'admin',
  PROFESSIONAL: 'profissional',
  CREATOR: 'criador',
  RECEPTION: 'recepção',
  MEMBER: 'membro',
};

/**
 * A moldura do painel: confere que quem abriu é da equipe (dono ou
 * profissional) e desenha o painel base (#398) — menu lateral em grupos,
 * topo com migalha, busca ⌘K e o painel lateral. A API continua sendo o
 * portão de cada leitura.
 */
export function OrgShell({ children }: { children: ReactNode }) {
  const { groupId } = useParams<{ groupId: string }>();
  const group = useQuery({
    queryKey: orgKeys.group(groupId),
    queryFn: () => groupsApi.get(groupId),
    retry: false,
  });

  if (group.isLoading) {
    return (
      <div className="space-y-3 px-4 pt-4">
        <Skeleton className="h-10 w-48 rounded-xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    );
  }

  // Falha de rede ou da API não é "você não tem acesso": como no app, o erro
  // diz que falhou e oferece de novo; só o 404 (não é da comunidade) nega.
  const denied = group.isError && group.error instanceof ApiError && group.error.isNotFound;
  if (group.isError && !denied) {
    return (
      <div className="px-4 pt-8">
        <EmptyState
          icon={CloudOff}
          title="Não deu para abrir o painel"
          description="Tente de novo em alguns instantes."
          action={
            <Button variant="outline" onClick={() => void group.refetch()}>
              Tentar de novo
            </Button>
          }
        />
      </div>
    );
  }

  if (!group.data || !canOpenPanel(group.data)) {
    return (
      <div className="px-4 pt-8">
        <EmptyState
          icon={ShieldOff}
          title="Painel indisponível"
          description="O painel é de quem administra ou atende nesta comunidade."
          action={
            <Link href="/community" className={buttonVariants({ variant: 'outline' })}>
              Minhas comunidades
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <OrgGroupContext.Provider value={group.data}>
      <SidePanelProvider>
        <PanelVisitProvider key={group.data.membershipId}>
          <PanelFrame g={group.data}>{children}</PanelFrame>
        </PanelVisitProvider>
      </SidePanelProvider>
    </OrgGroupContext.Provider>
  );
}

function PanelFrame({ g, children }: { g: MyGroup; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // Os passos 1 e 2 bloqueiam (#372): sem a marca salva, o painel abre a Marca.
  // Só com o guia já buscado: o do cache pode ser de antes de salvar a marca.
  const setup = useSetup(g);
  const brandPending = Boolean(setup.data?.visible && setup.data.brandPending && !setup.isFetching);
  useEffect(() => {
    if (brandPending) router.replace(`/community/new/${g.id}`);
  }, [brandPending, g.id, router]);
  const painel = useSidePanel();
  const active = activePanelSection(pathname);
  // O grupo da seção aberta (#532); as do rodapé não têm grupo.
  const grupos = panelNav(g.role);
  const activeGroup = grupos.find((x) => x.items.some((i) => i.section === active))?.key ?? null;
  const [prefs, setPrefs] = useState<NavPrefs>(() => {
    const salvas = readNavPrefs(
      g.membershipId,
      grupos.map((x) => x.key),
    );
    return activeGroup ? { ...salvas, openGroup: activeGroup } : salvas;
  });
  // Ao navegar, o grupo da página abre e fecha os outros (ajuste durante o
  // render, sem efeito). Só na tela: a preferência salva muda quando a pessoa
  // mexe no menu.
  const [grupoVisto, setGrupoVisto] = useState(activeGroup);
  if (activeGroup !== grupoVisto) {
    setGrupoVisto(activeGroup);
    if (activeGroup && prefs.openGroup !== activeGroup) {
      setPrefs({ ...prefs, openGroup: activeGroup });
    }
  }
  const [busca, setBusca] = useState(false);
  const counts = useQuery({
    queryKey: orgKeys.panelCounts(g.id),
    queryFn: () => panelApi.counts(g.id),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setBusca(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const setPreferences = (p: NavPrefs) => {
    setPrefs(p);
    writeNavPrefs(g.membershipId, p);
  };
  const [actionsSlot, setActionsSlot] = useState<HTMLDivElement | null>(null);

  return (
    <PanelActionsContext.Provider value={{ slot: actionsSlot }}>
      <div className="md:flex md:h-dvh md:overflow-hidden md:bg-sunken">
        <Sidebar
          g={g}
          prefs={painel.content ? { ...prefs, collapsed: true } : prefs}
          onPrefs={setPreferences}
          counts={counts.data}
          active={active}
        />

        <MobileNav g={g} counts={counts.data} active={active} onSearch={() => setBusca(true)} />

        <div className="min-w-0 flex-1 md:flex md:p-2 md:pl-0">
          <main className="flex min-w-0 flex-1 flex-col md:overflow-hidden md:rounded-2xl md:bg-background md:shadow-[0_0_0_1px_hsl(var(--border))]">
            <header className="hidden min-h-[56px] shrink-0 items-center gap-2.5 border-b border-border pl-3 pr-4 md:flex">
              <button
                type="button"
                onClick={() => {
                  // Com o painel lateral aberto o menu está encolhido só por ele: abrir
                  // o menu fecha o painel, e a preferência fica como estava.
                  if (painel.content) return painel.close();
                  setPreferences({ ...prefs, collapsed: !prefs.collapsed });
                }}
                aria-label={prefs.collapsed || painel.content ? 'Abrir menu' : 'Recolher menu'}
                aria-pressed={prefs.collapsed || Boolean(painel.content)}
                className="flex size-[44px] items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <PanelLeft aria-hidden className="h-4 w-4" />
              </button>
              <span aria-hidden className="h-4 w-px bg-border" />
              <Breadcrumb g={g} pathname={pathname} />
              <div className="flex-1" />
              <button
                type="button"
                onClick={() => setBusca(true)}
                className={cn(
                  'hidden min-h-[44px] w-60 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border))] hover:text-foreground',
                  // Com o painel lateral aberto fica só o ícone (Pn-01b).
                  painel.content ? 'xl:hidden' : 'xl:flex',
                )}
              >
                <Search aria-hidden className="h-4 w-4" />
                Buscar membro ou tela
                <kbd className="ml-auto rounded px-1 text-[11px] font-bold shadow-[inset_0_0_0_1px_hsl(var(--border))]">
                  ⌘K
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => setBusca(true)}
                aria-label="Buscar (⌘K)"
                className={cn(
                  'flex size-[44px] shrink-0 items-center justify-center rounded-lg text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border))] hover:text-foreground',
                  !painel.content && 'xl:hidden',
                )}
              >
                <Search aria-hidden className="h-4 w-4" />
              </button>
              <div
                ref={setActionsSlot}
                role="group"
                aria-label="Ações da página"
                className={cn(
                  'flex min-w-0 flex-wrap items-center justify-end gap-2 py-1.5 empty:hidden [&>a]:min-h-[44px] [&>button]:min-h-[44px]',
                  // Com o painel lateral aberto abaixo do xl, a página fica com ~510 px e
                  // os botões passavam da borda (cortados). O painel é a tarefa da vez;
                  // fechando, as ações voltam (#535).
                  painel.content && 'hidden xl:flex',
                )}
              />
            </header>
            <div
              data-page-scroll
              className="min-w-0 flex-1 px-4 pb-16 pt-4 md:overflow-y-auto md:px-6 md:pb-8 md:pt-5"
            >
              {g.isDemo && <DemoBanner />}
              {children}
            </div>
          </main>
          <SidePanel />
        </div>

        <PanelSearch group={g} open={busca} onOpenChange={setBusca} />
      </div>
    </PanelActionsContext.Provider>
  );
}

function Breadcrumb({ g, pathname }: { g: MyGroup; pathname: string }) {
  const groupId = g.id;
  const migalha = panelBreadcrumb(pathname, usePanelLabelOptions(g));
  const titulo = useTopBarCurrentTitle();
  const section = activePanelSection(pathname);
  const raiz = pathname.replace(/\/$/, '') === panelHref(groupId, section);
  return (
    <nav aria-label="Você está em" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
        {/* O grupo sai antes de cortar a página: no 1024 as ações da página (#536) dividem o topo. */}
        {migalha.group && (
          <li className="hidden shrink-0 items-center gap-1 xl:flex">
            {migalha.group}
            <ChevronRight aria-hidden className="h-3.5 w-3.5" />
          </li>
        )}
        {raiz ? (
          <li className="truncate font-semibold text-foreground" aria-current="page">
            {migalha.label}
          </li>
        ) : (
          <>
            <li className="flex shrink-0 items-center gap-1">
              <Link href={panelHref(groupId, section)} className="hover:text-foreground">
                {migalha.label}
              </Link>
              <ChevronRight aria-hidden className="h-3.5 w-3.5" />
            </li>
            <li className="truncate font-semibold text-foreground" aria-current="page">
              {titulo ?? 'Detalhe'}
            </li>
          </>
        )}
      </ol>
    </nav>
  );
}

function NavCount({
  n,
  className,
  lime,
}: {
  n: number | null;
  className?: string;
  lime?: boolean;
}) {
  if (!n) return null;
  return (
    <span
      className={cn(
        'ml-auto rounded-full px-1.5 text-[11px] font-bold tabular-nums',
        lime ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
        className,
      )}
    >
      {n}
    </span>
  );
}

function NavItem({
  href,
  label,
  icon: Icon,
  count,
  current,
  collapsed,
  lime,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  count?: number | null;
  current?: boolean;
  collapsed: boolean;
  /** Contador em lima: as novidades não lidas. */
  lime?: boolean;
}) {
  return (
    <Link
      href={href}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? (count ? `${label}, ${count}` : label) : undefined}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'relative flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-lg text-[13.5px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        collapsed ? 'w-[44px] justify-center' : 'px-2.5',
        current
          ? 'bg-muted text-foreground'
          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
      )}
    >
      <Icon aria-hidden className={cn('h-4 w-4 shrink-0', current && 'text-primary-text')} />
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && <NavCount n={count ?? null} lime={lime} />}
      {collapsed && count ? (
        <span aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-primary" />
      ) : null}
    </Link>
  );
}

function Sidebar({
  g,
  prefs,
  onPrefs,
  counts,
  active,
}: {
  g: MyGroup;
  prefs: NavPrefs;
  onPrefs: (p: NavPrefs) => void;
  counts: Parameters<typeof panelNav>[1];
  active: PanelSection;
}) {
  const nav = panelNav(g.role, counts);
  const labelOpts = usePanelLabelOptions(g);
  const recolhido = prefs.collapsed;
  const novidades = usePanelNewsUnread();
  // Acordeão (#532): abrir um grupo fecha os outros; o aberto fecha de novo.
  const toggleGroup = (key: string) =>
    onPrefs({ ...prefs, openGroup: prefs.openGroup === key ? null : key });
  const rolagem = useRef<HTMLDivElement>(null);
  const bordas = useScrollEdges(rolagem);
  // A seção da página fica à vista na lista que rola, sem mexer no topo e no rodapé.
  useEffect(() => {
    const lista = rolagem.current;
    const item = lista?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!lista || !item) return;
    const r = item.getBoundingClientRect();
    const l = lista.getBoundingClientRect();
    if (r.top < l.top) lista.scrollTop -= l.top - r.top + 12;
    else if (r.bottom > l.bottom) lista.scrollTop += r.bottom - l.bottom + 12;
  }, [active, prefs.openGroup, recolhido]);

  return (
    <aside
      aria-label="Menu do painel"
      className={cn(
        'hidden shrink-0 flex-col gap-0.5 overflow-hidden px-2 py-2.5 transition-[width] duration-base motion-reduce:transition-none md:flex',
        recolhido ? 'w-14 items-center' : 'w-[248px]',
      )}
    >
      <div className={cn('flex h-12 shrink-0 items-center gap-2.5', !recolhido && 'px-1.5')}>
        <GroupAvatar name={g.name} url={g.avatarUrl} size={recolhido ? 32 : 30} />
        {!recolhido && (
          <span className="min-w-0 flex-1 leading-tight">
            <b className="block truncate text-sm">{g.name}</b>
            <span className="block truncate text-xs text-muted-foreground">
              {teamRoleLabel(g.role)}
            </span>
          </span>
        )}
      </div>

      {/* Só a lista rola, entre o topo e o rodapé fixos, sem a barra do navegador;
          o degradê aparece do lado em que ainda há mais itens. */}
      <div className="relative -mx-2 mb-2 flex min-h-0 flex-1 flex-col self-stretch">
        <div
          ref={rolagem}
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-2 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <nav
            aria-label="Seções do painel"
            className={cn('mt-1 flex flex-col gap-0.5', recolhido && 'items-center')}
          >
            {nav.map((grupo) => {
              const fechado = !recolhido && prefs.openGroup !== grupo.key;
              return (
                <div
                  key={grupo.key}
                  className={cn('flex flex-col gap-0.5', recolhido && 'items-center')}
                >
                  {recolhido ? (
                    <span aria-hidden className="mx-auto my-1.5 h-px w-6 bg-border" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleGroup(grupo.key)}
                      aria-expanded={!fechado}
                      className="mt-1 flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="flex-1 text-left">{grupo.label}</span>
                      {fechado && <NavCount n={grupo.count} />}
                      <ChevronDown
                        aria-hidden
                        className={cn(
                          'h-3.5 w-3.5 transition-transform duration-base motion-reduce:transition-none',
                          fechado && '-rotate-90',
                        )}
                      />
                    </button>
                  )}
                  {!fechado &&
                    grupo.items.map((it) => (
                      <NavItem
                        key={it.section}
                        href={panelHref(g.id, it.section)}
                        label={it.label}
                        icon={ICONE[it.section]}
                        count={it.count}
                        current={it.section === active}
                        collapsed={recolhido}
                      />
                    ))}
                </div>
              );
            })}
          </nav>
        </div>
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-sunken to-transparent transition-opacity duration-200',
            bordas.top ? 'opacity-100' : 'opacity-0',
          )}
        />
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-sunken to-transparent transition-opacity duration-200',
            bordas.bottom ? 'opacity-100' : 'opacity-0',
          )}
        />
      </div>

      {panelFooterSections(g).map((s) => (
        <NavItem
          key={s}
          href={panelHref(g.id, s)}
          label={panelFooterLabel(s, labelOpts)}
          icon={ICONE[s]}
          count={s === 'updates' ? novidades : null}
          lime={s === 'updates'}
          current={s === active}
          collapsed={recolhido}
        />
      ))}
      <NavItem
        href={`/community/${g.id}`}
        label="Ver como membro"
        icon={Eye}
        collapsed={recolhido}
      />
      <UserMenu g={g} collapsed={recolhido} />
    </aside>
  );
}

/**
 * Se a lista que rola tem mais conteúdo acima ou abaixo do que se vê: liga o
 * degradê de cada lado (#532). Recalcula ao rolar e quando a lista ou a
 * janela mudam de tamanho (abrir um grupo, recolher o menu).
 */
function useScrollEdges(ref: RefObject<HTMLElement | null>): { top: boolean; bottom: boolean } {
  const [edges, setEdges] = useState({ top: false, bottom: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const top = el.scrollTop > 1;
      const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      setEdges((e) => (e.top === top && e.bottom === bottom ? e : { top, bottom }));
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', update);
      ro?.disconnect();
    };
  }, [ref]);
  return edges;
}

/**
 * O nome do item da demo e a migalha (#412): "Primeiros passos" com a
 * comunidade ativa; dentro da demo, "Demonstração › Academia Exemplo".
 */
function usePanelLabelOptions(g: MyGroup): PanelLabelOptions {
  const steps = useFirstSteps(g);
  return g.isDemo ? { demoName: g.name } : { communityActive: Boolean(steps.data?.active) };
}

/** Quantas novidades do painel faltam ler (#413): o número lima do rodapé. */
function usePanelNewsUnread(): number | null {
  const news = useQuery({
    queryKey: panelNewsKey,
    queryFn: () => panelNewsApi.list(),
    staleTime: 5 * 60_000,
  });
  return news.data?.unreadCount || null;
}

function UserMenu({ g, collapsed }: { g: MyGroup; collapsed: boolean }) {
  const role = g.role;
  // "Repetir o guia" (#372): o checklist volta ao Início, mesmo completo.
  const repeatGuide = useRepeatGuide(g.id);
  const me = useQuery({ queryKey: ['users', 'me'], queryFn: () => usersApi.me() });
  const nome = me.data?.name ?? '';
  const iniciais =
    nome
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('') || '·';
  const sair = () => signOutOfThisBrowser();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Menu do perfil"
          className={cn(
            'mt-1 flex h-[54px] w-full shrink-0 items-center gap-2.5 border-t border-border pt-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            collapsed ? 'justify-center' : 'px-1.5',
          )}
        >
          <span
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-secondary text-xs font-bold"
          >
            {iniciais}
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1 leading-tight">
                <b className="block truncate text-[13.5px]">{nome}</b>
                <span className="block truncate text-xs text-muted-foreground">
                  {ROLE_SHORT[role]}
                  {me.data?.email ? ` · ${me.data.email}` : ''}
                </span>
              </span>
              <ChevronsUpDown aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuItem asChild>
          <Link href="/you">
            <User aria-hidden className="h-4 w-4" /> Meu perfil
          </Link>
        </DropdownMenuItem>
        {role === 'OWNER' && !g.isDemo && (
          <DropdownMenuItem onSelect={repeatGuide}>
            <Repeat aria-hidden className="h-4 w-4" /> Repetir o guia
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void sair()}>
          <LogOut aria-hidden className="h-4 w-4" /> Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** No celular: busca no topo e as seções em fichas roláveis, com os contadores. */
function MobileNav({
  g,
  counts,
  active,
  onSearch,
}: {
  g: MyGroup;
  counts: Parameters<typeof panelNav>[1];
  active: PanelSection;
  onSearch: () => void;
}) {
  const labelOpts = usePanelLabelOptions(g);
  const strip = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const list = strip.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !item) return;
    const reveal = () => {
      const bounds = list.getBoundingClientRect();
      const tab = item.getBoundingClientRect();
      if (tab.left < bounds.left) list.scrollLeft -= bounds.left - tab.left + 8;
      else if (tab.right > bounds.right) list.scrollLeft += tab.right - bounds.right + 8;
    };
    reveal();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(reveal);
    observer.observe(item);
    observer.observe(list);
    return () => observer.disconnect();
  }, [active, counts]);
  const itens = [
    ...panelNav(g.role, counts).flatMap((grupo) => grupo.items),
    ...panelFooterSections(g).map((s) => ({
      section: s,
      label: panelFooterLabel(s, labelOpts),
      count: null,
    })),
  ];
  return (
    <div className="sticky top-14 z-30 -mt-px flex min-w-0 items-center gap-1.5 border-b border-subtle bg-background pl-3 md:hidden">
      <button
        type="button"
        onClick={onSearch}
        aria-label="Buscar membro ou tela"
        className="flex size-[44px] shrink-0 items-center justify-center rounded-full border border-border-strong bg-card text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Search aria-hidden size={19} />
      </button>
      <nav
        ref={strip}
        aria-label="Seções do painel"
        className="flex min-w-0 gap-1.5 overflow-x-auto py-2 pl-1 pr-3"
      >
        {itens.map((s) => (
          <Link
            key={s.section}
            href={panelHref(g.id, s.section)}
            aria-current={s.section === active ? 'page' : undefined}
            className={cn(
              'flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold',
              s.section === active
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-foreground',
            )}
          >
            {s.label}
            {s.count ? (
              <span className="rounded-full bg-background/80 px-1.5 text-[11px] text-foreground">
                {s.count}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
    </div>
  );
}
