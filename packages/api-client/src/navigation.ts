/**
 * Navegação comum ao PWA e ao app: a mesma barra e o mesmo conteúdo de Você
 * nas duas pontas (ADR 040, revisada em 2026-11).
 *
 * Barra de baixo: cinco abas só de ícone — Hoje · Nutrição · Treino ·
 * Comunidade · Você — e, separado delas, o botão redondo da IA, que abre o
 * menu "O que vamos registrar?" (`ai-drawer.ts`). No desktop do PWA a barra
 * lateral mostra as mesmas cinco abas com o botão da IA no topo.
 *
 * O Hoje é a raiz. Toda outra tela tem a barra de topo com "voltar" e o título
 * pequeno, como no iOS, e voltar sobe pelo mapa de rotas (`ROUTES`) até a aba
 * dona da tela e daí ao Hoje — não pelo histórico, então um link aberto direto
 * também volta pelo caminho certo.
 */

export type NavPlatform = 'web' | 'mobile';
export type NavKey = 'today' | 'nutrition' | 'workout' | 'community' | 'you';

/**
 * Ícone de cada aba, pelo nome do design system (`@fatia/design`, `ICONS`).
 * `avatar` não é ícone: a aba Você mostra a inicial da pessoa.
 */
export type NavTabIcon = 'home' | 'apple' | 'dumbbell' | 'users' | 'avatar';

export interface NavTab {
  key: NavKey;
  /** A barra só mostra o ícone; o nome é do leitor de tela (`aria-label`). */
  label: string;
  href: string;
  icon: NavTabIcon;
}

export const PRIMARY_TABS: NavTab[] = [
  { key: 'today', label: 'Hoje', href: '/', icon: 'home' },
  { key: 'nutrition', label: 'Nutrição', href: '/nutrition', icon: 'apple' },
  { key: 'workout', label: 'Treino', href: '/workout', icon: 'dumbbell' },
  { key: 'community', label: 'Comunidade', href: '/community', icon: 'users' },
  { key: 'you', label: 'Você', href: '/you', icon: 'avatar' },
];

/**
 * O nome da rota da aba no navegador de abas do app (`app/(app)/_layout.tsx`):
 * o arquivo, sem extensão. `/` é `index`; `/nutrition`, `nutrition/index`.
 */
export function tabRouteName(href: string): string {
  const path = href.replace(/^\/+|\/+$/g, '');
  return path ? `${path}/index` : 'index';
}

const TAB_ROUTE_NAMES = new Set(PRIMARY_TABS.map((t) => tabRouteName(t.href)));

/**
 * Fora de foco, só as cinco abas continuam montadas (a troca é instantânea e a
 * rolagem fica onde estava). Detalhe e tarefa de foco desmontam ao sair, como
 * antes: câmera, cronômetro da sessão e tela acesa não seguem rodando escondidos.
 */
export function keepMountedOnBlur(routeName: string): boolean {
  return TAB_ROUTE_NAMES.has(routeName);
}

/**
 * O que cada linha de Você faz: `link` abre uma tela; `toggle` liga e desliga
 * ali mesmo ("Guardar fotos das refeições"); `action` dispara uma ação (trocar
 * a senha, exportar os dados). A tela decide o que cada `key` faz.
 */
export type MenuItemKind = 'link' | 'toggle' | 'action';

export type MenuKey =
  | 'progress'
  | 'personal-goals'
  | 'records'
  | 'assessments'
  | 'achievements'
  | 'nutrition-plan'
  | 'daily-goals'
  | 'nutrients'
  | 'foods'
  | 'plans'
  | 'history'
  | 'chat'
  | 'connect'
  | 'communities'
  | 'notifications'
  | 'reminders'
  | 'plan'
  | 'keep-photos'
  | 'units'
  | 'appearance'
  | 'news'
  | 'help'
  | 'blocked'
  | 'password'
  | 'export';

export interface MenuItem {
  key: MenuKey;
  label: string;
  /** Nome do ícone do design system (`@fatia/design`, `ICONS`). */
  icon: string;
  kind: MenuItemKind;
  /** Só nas linhas `link`. */
  href: string | null;
  /** Texto fixo à direita ou embaixo ("Claude, ChatGPT", "Arquivo com link, vale 24 h"). */
  detail?: string;
  /** Função do plano PRO que esta pessoa não tem: mostra cadeado e leva ao plano. */
  locked?: boolean;
}

interface MenuItemDef extends Omit<MenuItem, 'href'> {
  href: string | Record<NavPlatform, string> | null;
  /** Ausente = as duas pontas. */
  platforms?: NavPlatform[];
  /**
   * Só aparece quando a instância tem a IA hospedada; no Free (ADR 024) aparece
   * com cadeado e leva ao "Meu plano".
   */
  requires?: 'chat';
}

export interface MenuSection {
  title: string;
  items: MenuItem[];
}

const link = (
  key: MenuKey,
  label: string,
  icon: string,
  href: MenuItemDef['href'],
  extra: Partial<MenuItemDef> = {},
): MenuItemDef => ({ key, label, icon, kind: 'link', href, ...extra });

/**
 * As seções de Você, na ordem da prancha `Al-V1-Voce` (ADR 040, item 3). Só
 * entram as linhas cujo destino existe: Sua semana e cards, Avaliações,
 * Configurações da IA, Hábitos, Lembretes, a saúde do celular e
 * Objetivo e rotina chegam com as issues donas das telas (#382, #383, #385,
 * #389, #390, #371). Aparência fica em Conta pela ADR 041 e pela revisão da
 * ADR 040, mesmo sem estar desenhada na prancha.
 */
const MENU: { title: string; items: MenuItemDef[] }[] = [
  {
    title: 'Progresso',
    items: [
      link('progress', 'Progresso', 'trend', '/progress'),
      link('personal-goals', 'Metas pessoais', 'target', '/goals'),
      link('records', 'Recordes', 'trophy', '/progress/records'),
      // Avaliação física (#383, Al-G2).
      link('assessments', 'Avaliações', 'ruler', '/progress/assessments'),
      link('achievements', 'Conquistas', 'medal', '/progress/achievements'),
    ],
  },
  {
    title: 'Nutrição',
    items: [
      // Plano alimentar não é linha de Você: a prancha Al-V1 não tem, e o
      // cabeçalho de Nutrição já leva a ele.
      link('daily-goals', 'Metas do dia', 'target', '/nutrition/goals'),
      link('nutrients', 'Metas de nutrientes', 'apple', '/nutrition/nutrient-targets'),
      link('foods', 'Meus alimentos', 'apple', '/nutrition/foods'),
    ],
  },
  {
    title: 'Treino',
    items: [
      link('plans', 'Planos de treino', 'dumbbell', '/workout/plans'),
      link('history', 'Histórico', 'clock', '/workout/history'),
    ],
  },
  {
    title: 'IA',
    items: [
      link('chat', 'Conversas', 'chat', '/chat', { requires: 'chat' }),
      link('connect', 'Conectar sua IA', 'link', '/profile/connect', {
        detail: 'Claude, ChatGPT',
      }),
    ],
  },
  {
    title: 'Comunidade e equipe',
    items: [link('communities', 'Comunidades e o que compartilho', 'users', '/community')],
  },
  {
    title: 'Rotina e avisos',
    items: [
      // Os avisos são linhas de Você, não um sino no cabeçalho dela (ADR 040,
      // item 4). Lembretes (prancha Al-V2, #389) vêm antes das notificações.
      link('reminders', 'Lembretes', 'bell', '/you/reminders'),
      link('notifications', 'Notificações', 'phone', '/profile/notifications'),
    ],
  },
  {
    title: 'Conta',
    items: [
      link('plan', 'Meu plano', 'crown', '/plan'),
      {
        key: 'keep-photos',
        label: 'Guardar fotos das refeições',
        icon: 'image',
        kind: 'toggle',
        href: null,
      },
      link('units', 'Unidades', 'ruler', '/you/units'),
      link('appearance', 'Aparência', 'palette', '/profile/appearance'),
      link('news', 'Novidades', 'gift', '/you/news'),
      link('help', 'Ajuda e tutoriais', 'book', '/you/help'),
      // Bloqueio global (#394, prancha Cm-07): "Dá para desfazer em Você, na seção Conta."
      link('blocked', 'Pessoas bloqueadas', 'userx', '/you/blocked'),
      { key: 'password', label: 'Trocar senha', icon: 'lock', kind: 'action', href: null },
      {
        key: 'export',
        label: 'Exportar meus dados',
        icon: 'download',
        kind: 'action',
        href: null,
        detail: 'Arquivo com link, vale 24 h',
      },
    ],
  },
];

export function menuSections(opts: {
  platform: NavPlatform;
  chatAvailable: boolean;
  /** A instância tem o chat, mas ele é do PRO e a pessoa é Free. */
  chatLocked?: boolean;
}): MenuSection[] {
  return MENU.map((section) => ({
    title: section.title,
    items: section.items
      .filter((item) => !item.platforms || item.platforms.includes(opts.platform))
      .filter((item) => item.requires !== 'chat' || opts.chatAvailable)
      .map(({ platforms: _p, requires, ...item }) => {
        const href =
          item.href === null || typeof item.href === 'string'
            ? item.href
            : item.href[opts.platform];
        return requires === 'chat' && opts.chatLocked
          ? { ...item, href: '/plan?recurso=chat', locked: true }
          : { ...item, href };
      }),
  })).filter((section) => section.items.length > 0);
}

/**
 * Aba acesa para a rota. Cada aba acende em toda a sua subárvore (Meus
 * alimentos é Nutrição, Planos é Treino). Perfil, Progresso, Metas pessoais e
 * Meu plano moram em Você; o painel da equipe (`/org`) e a área do
 * profissional (`/students`) moram em Comunidade. O chat não é de aba nenhuma:
 * `null`.
 */
export function activeNavKey(pathname: string): NavKey | null {
  const path = pathname.split(/[?#]/)[0]!;
  if (path === '/' || path === '') return 'today';
  const under = (root: string) => new RegExp(`^/${root}(/|$)`).test(path);
  if (under('nutrition')) return 'nutrition';
  if (under('workout')) return 'workout';
  if (under('community') || under('org') || under('students')) return 'community';
  if (under('you') || under('profile') || under('progress') || under('goals') || under('plan')) {
    return 'you';
  }
  return null;
}

/**
 * Tarefas de foco: a barra de baixo some (ADR 040, item 6). Conversa aberta,
 * câmera, leitor de código, criar comunidade, onboarding e os editores do
 * painel. Os padrões casam a rota inteira, com os `:param`.
 */
const FOCUS_ROUTES = [
  '/chat',
  '/chat/:id',
  '/nutrition/photo',
  '/nutrition/scan',
  // Formulários de tela cheia sem a barra nas pranchas (Al-N6, Al-V9, Al-V8):
  // o botão de salvar/confirmar fica no fim, livre.
  '/nutrition/goals',
  '/you/edit',
  '/you/delete',
  // Criar card (Al-S6, #392): Stories, Salvar e Mais ficam no fim, sem a barra.
  '/share',
  '/you/email',
  '/community/new',
  // #372: a Marca (passo 2 de criar) tem "Salvar e abrir o painel" embaixo.
  '/community/new/:id',
  // Al-T19: o Novo plano fecha no X e tem o "Criar plano" embaixo, sem a barra.
  '/workout/plans/new',
  // Al-T12: o Bloco de treino fecha no X e tem o "Começar bloco" embaixo, sem a barra.
  '/workout/block',
  // #380: o Novo circuito (Al-T22) e a edição fecham no X, com "Salvar" e
  // "Começar agora" embaixo; o relógio (Al-T4, T4b, T4c) é foco, sem barra.
  '/workout/circuits/new',
  '/workout/circuits/:id',
  '/workout/circuit/:id',
  // Al-T17b: o Treino livre fecha no X e tem o "Iniciar treino" embaixo, sem a barra.
  '/workout/free',
  // Al-T9: o Como fazer tem o voltar e a estrela sobre o vídeo, sem barra.
  '/workout/exercise/:id',
  // Al-S7 (#391): uma pergunta por vez, com o "Próxima" embaixo, sem a barra.
  '/questionnaires/:id',
  '/onboarding',
  '/org/:id/content/plans/:templateId',
  // #406 (Pn-09e): editar a cópia de um aluno é editor, com "Salvar" embaixo.
  '/org/:id/members/:membershipId/plans/:offerId',
  // #407 (Pn-24c): a cópia do plano alimentar, idem.
  '/org/:id/members/:membershipId/nutrition-plans/:planId',
  '/org/:id/content/tips/:tipId',
  '/org/:id/exercises/:exerciseId',
  // #414 (Pn-32 a 32e): a sessão presencial é foco, com o próprio topo; o
  // aceite da aluna (Pn-32b) fecha no X.
  '/org/:id/members/:membershipId/in-person',
  '/org/:id/members/:membershipId/in-person/:sessionId',
  '/in-person/:id',
] as const;

export type NavBarMode = 'visible' | 'hidden';

/** A sessão de treino: em andamento (Al-T3) ou o "Treino feito" (Al-T5). */
const SESSION_ROUTE = '/workout/session/:id';
/** O relógio do circuito (Al-T4, T4b, T4c, T4d): o próprio cabeçalho, sem barra de topo. */
const CIRCUIT_RUN_ROUTE = '/workout/circuit/:id';
/** O questionário da equipe (Al-S7, #391): o próprio topo, sem a barra. */
const QUESTIONNAIRE_ROUTE = '/questionnaires/:id';
/** O Como fazer (Al-T9): o voltar e a estrela ficam sobre o vídeo. */
const EXERCISE_DETAIL_ROUTE = '/workout/exercise/:id';

/** O relógio do circuito de uma sessão (web e app). */
export function circuitRunPath(sessionId: string): string {
  return CIRCUIT_RUN_ROUTE.replace(':id', encodeURIComponent(sessionId));
}

/**
 * A barra aparece nesta tela? A sessão some sempre (aberta ou concluída); o
 * "Treino atual" dela só enquanto ela está em andamento. `activeSessionId`
 * ausente é "ainda não sei", e a barra fica escondida até saber.
 */
export function navBarMode(
  pathname: string,
  opts: { activeSessionId?: string | null } = {},
): NavBarMode {
  const path = segments(pathname);
  if (FOCUS_ROUTES.some((pattern) => match(pattern, path))) return 'hidden';
  // A sessão é foco aberta (Al-T3) e concluída: o "Treino feito" (Al-T5) não
  // tem barra, e o "Salvar" e o compartilhar dele são a saída.
  if (match(SESSION_ROUTE, path)) return 'hidden';
  // O "Treino atual" (#377) só esconde enquanto a sessão está em andamento.
  if (match('/workout/session/:id/edit', path)) {
    if (opts.activeSessionId === undefined) return 'hidden';
    return opts.activeSessionId === path[2] ? 'hidden' : 'visible';
  }
  return 'visible';
}

/**
 * O botão de ação preso embaixo da tela (pranchas Al-T6, Al-T7, Al-T19:
 * `bottom: 104px`). Fica 14 px acima da barra flutuante (22 + 68, a mesma conta
 * do `bottom-space` do app e do `BottomNav` do PWA) e da barra do treino em
 * andamento (56 + 10), para nunca ficar atrás delas. Medidas acima da área segura.
 */
const DOCK_NAV = 22 + 68;
const DOCK_WORKOUT_BAR = 56 + 10;
const DOCK_GAP = 14;
const DOCK_FOCUS_GAP = 22;
export const DOCKED_ACTION_HEIGHT = 56;

export function dockedActionBottom(opts: { navVisible: boolean; workoutBar: boolean }): number {
  if (!opts.navVisible) return DOCK_FOCUS_GAP;
  return DOCK_NAV + DOCK_GAP + (opts.workoutBar ? DOCK_WORKOUT_BAR : 0);
}

/** Quanto o fim do conteúdo reserva para o botão preso não cobrir o último item. */
export function dockedActionReserve(opts: { navVisible: boolean; workoutBar: boolean }): number {
  return dockedActionBottom(opts) + DOCKED_ACTION_HEIGHT + 24;
}

/** Uma tela no mapa: o título pequeno da barra de topo e para onde "voltar" leva. */
interface RouteDef {
  /** Segmentos com `:param` para os dinâmicos. */
  pattern: string;
  title: string;
  /** null nas 5 abas da barra (ADR 040): são telas de ver, sem seta de voltar. */
  parent: string | null;
  /** Fecha no X em vez da seta (criar algo em tela cheia, ex.: Al-T19). */
  dismiss?: boolean;
  /**
   * A prancha não mostra título na barra (Al-G1: só o voltar e o período). O título segue
   * para o leitor de tela e para o rótulo do "voltar" das filhas.
   */
  untitled?: boolean;
}

export const HOME_TITLE = 'Hoje';

/**
 * Todas as telas do PWA e do app. Telas dinâmicas têm título genérico; a
 * própria tela troca pelo nome (plano, conversa, comunidade) quando carrega.
 */
export const ROUTES: readonly RouteDef[] = [
  { pattern: '/', title: HOME_TITLE, parent: null },
  { pattern: '/nutrition', title: 'Nutrição', parent: null },
  { pattern: '/nutrition/foods', title: 'Meus alimentos', parent: '/nutrition' },
  { pattern: '/nutrition/goals', title: 'Metas do dia', parent: '/nutrition' },
  { pattern: '/nutrition/nutrient-targets', title: 'Metas de nutrientes', parent: '/nutrition' },
  { pattern: '/nutrition/plan', title: 'Plano alimentar', parent: '/nutrition' },
  { pattern: '/nutrition/scan', title: 'Escanear produto', parent: '/nutrition' },
  { pattern: '/nutrition/photo', title: 'Foto do prato', parent: '/nutrition' },
  { pattern: '/nutrition/meals/:id', title: 'Refeição', parent: '/nutrition' },
  { pattern: '/workout', title: 'Treino', parent: null },
  // Al-T10: a prancha chama de "Histórico".
  { pattern: '/workout/history', title: 'Histórico', parent: '/workout' },
  // Al-T11: uma sessão antiga, aberta do histórico; a tela troca o título pelo dia.
  { pattern: '/workout/history/:id', title: 'Treino', parent: '/workout/history' },
  // Al-T17b: o treino livre antes de começar ("Treino atual · livre").
  { pattern: '/workout/free', title: 'Treino atual', parent: '/workout', dismiss: true },
  { pattern: '/workout/plans', title: 'Planos e circuitos', parent: '/workout' },
  { pattern: '/workout/plans/new', title: 'Novo plano', parent: '/workout/plans', dismiss: true },
  { pattern: '/workout/plans/:id', title: 'Plano de treino', parent: '/workout/plans' },
  { pattern: '/workout/quick/:id', title: 'Treino rápido', parent: '/workout' },
  {
    pattern: '/workout/circuits/new',
    title: 'Novo circuito',
    parent: '/workout/plans',
    dismiss: true,
  },
  {
    pattern: '/workout/circuits/:id',
    title: 'Editar circuito',
    parent: '/workout/plans',
    dismiss: true,
  },
  { pattern: '/workout/circuit/:id', title: 'Circuito', parent: '/workout' },
  { pattern: '/workout/offers/:id', title: 'Plano recebido', parent: '/workout' },
  // Al-S7 (#391): o questionário da equipe; fecha no X e volta para o Hoje.
  { pattern: '/questionnaires/:id', title: 'Questionário', parent: '/', dismiss: true },
  // #414 (Pn-32b): a equipe pediu para registrar a sessão presencial na conta.
  { pattern: '/in-person/:id', title: 'Sessão presencial', parent: '/', dismiss: true },
  { pattern: '/workout/agenda', title: 'Agenda', parent: '/workout' },
  { pattern: '/workout/templates', title: 'Modelos das comunidades', parent: '/workout/plans' },
  { pattern: '/workout/block', title: 'Bloco de treino', parent: '/workout/plans', dismiss: true },
  { pattern: '/workout/session/:id', title: 'Treino', parent: '/workout/history' },
  { pattern: '/workout/session/:id/edit', title: 'Treino atual', parent: '/workout' },
  { pattern: '/workout/exercise/:id', title: 'Como fazer', parent: '/workout' },
  // Você: a quinta aba. Perfil, Progresso, Metas pessoais e Meu plano são dela.
  { pattern: '/you', title: 'Você', parent: null },
  { pattern: '/you/edit', title: 'Editar perfil', parent: '/you' },
  { pattern: '/you/units', title: 'Unidades', parent: '/you' },
  { pattern: '/you/reminders', title: 'Lembretes', parent: '/you' },
  { pattern: '/you/news', title: 'Novidades', parent: '/you' },
  { pattern: '/you/help', title: 'Ajuda e tutoriais', parent: '/you' },
  { pattern: '/you/delete', title: 'Apagar conta', parent: '/you' },
  { pattern: '/you/email', title: 'Trocar e-mail', parent: '/you' },
  { pattern: '/you/blocked', title: 'Pessoas bloqueadas', parent: '/you' },
  { pattern: '/progress', title: 'Progresso', parent: '/you', untitled: true },
  { pattern: '/progress/records', title: 'Recordes', parent: '/progress' },
  { pattern: '/progress/charts', title: 'Gráficos', parent: '/progress' },
  { pattern: '/progress/achievements', title: 'Conquistas', parent: '/progress' },
  { pattern: '/progress/consistency', title: 'Constância', parent: '/progress' },
  // Avaliação física (#383): a lista, nova, a pedida, comparar e uma avaliação.
  { pattern: '/progress/assessments', title: 'Avaliações', parent: '/progress' },
  {
    pattern: '/progress/assessments/new',
    title: 'Nova avaliação',
    parent: '/progress/assessments',
    dismiss: true,
  },
  {
    pattern: '/progress/assessments/compare',
    title: 'Comparar',
    parent: '/progress/assessments',
  },
  {
    pattern: '/progress/assessments/requests/:id',
    title: 'Avaliação pedida',
    parent: '/progress/assessments',
  },
  { pattern: '/progress/assessments/:id', title: 'Avaliação', parent: '/progress/assessments' },
  { pattern: '/goals', title: 'Metas', parent: '/you' },
  // Sua semana, hábitos e check-in (#390, Al-S1, S2 e S5).
  { pattern: '/week', title: 'Sua semana', parent: '/' },
  { pattern: '/habits', title: 'Hábitos', parent: '/' },
  { pattern: '/habits/new', title: 'Novo hábito', parent: '/habits', dismiss: true },
  { pattern: '/habits/:id', title: 'Hábito', parent: '/habits', dismiss: true },
  { pattern: '/checkin', title: 'Check-in', parent: '/', dismiss: true },
  { pattern: '/checkin/:id', title: 'Check-in', parent: '/', dismiss: true },
  // Cards para o Instagram (#392, Al-S6).
  { pattern: '/share', title: 'Criar card', parent: '/', dismiss: true },
  // O perfil virou Você (#387): `/profile` só redireciona para lá.
  { pattern: '/profile', title: 'Perfil', parent: '/you' },
  { pattern: '/profile/connect', title: 'Conectar sua IA', parent: '/you' },
  // Rota velha da web, só redireciona para `/profile/connect`.
  { pattern: '/profile/tokens', title: 'Conectar sua IA', parent: '/you' },
  { pattern: '/profile/notifications', title: 'Notificações', parent: '/you' },
  { pattern: '/profile/appearance', title: 'Aparência', parent: '/you' },
  // Galeria do design system: só fora de produção (notFound em produção), sem link.
  { pattern: '/design-system', title: 'Design system', parent: '/' },
  { pattern: '/plan', title: 'Meu plano', parent: '/you' },
  { pattern: '/chat', title: 'Chat', parent: '/' },
  // Só no app: na web as memórias são uma gaveta da conversa. Antes do `:id`.
  { pattern: '/chat/memories', title: 'Memórias', parent: '/chat' },
  { pattern: '/chat/:id', title: 'Chat', parent: '/' },
  { pattern: '/community', title: 'Comunidade', parent: null },
  // Antes de `/community/:id`: a primeira rota que casa é a que vale.
  { pattern: '/community/new', title: 'Criar comunidade', parent: '/community' },
  { pattern: '/community/new/:id', title: 'Marca', parent: '/community' },
  { pattern: '/community/:id', title: 'Comunidade', parent: '/community' },
  { pattern: '/community/:id/content', title: 'Conteúdo', parent: '/community/:id' },
  { pattern: '/community/:id/for-you', title: 'Para você', parent: '/community/:id' },
  // O mural é o próprio `/community/:id`, na web e no app; este caminho (que os
  // avisos do mural usam) só redireciona para lá.
  { pattern: '/community/:id/feed', title: 'Mural', parent: '/community/:id' },
  // O que era a tela principal da comunidade, atrás da engrenagem do mural.
  { pattern: '/community/:id/settings', title: 'Sobre a comunidade', parent: '/community/:id' },
  // Benefícios de parceiros (Cm-22, #393): entra e volta pelo Sobre.
  {
    pattern: '/community/:id/benefits',
    title: 'Benefícios',
    parent: '/community/:id/settings',
  },
  { pattern: '/community/:id/agenda', title: 'Agenda', parent: '/community/:id' },
  {
    pattern: '/community/:id/agenda/:occurrenceId',
    title: 'Aula ou evento',
    parent: '/community/:id/agenda',
  },
  { pattern: '/community/:id/challenges', title: 'Desafios', parent: '/community/:id' },
  {
    pattern: '/community/:id/challenges/:challengeId',
    title: 'Desafio',
    parent: '/community/:id/challenges',
  },
  // Check-in com foto (Cm-18, #395): só no app, em tela cheia, volta ao desafio.
  {
    pattern: '/community/:id/challenges/:challengeId/checkin',
    title: 'Check-in',
    parent: '/community/:id/challenges/:challengeId',
  },
  {
    pattern: '/community/:id/content/:templateId',
    title: 'Plano da academia',
    parent: '/community/:id/content',
  },
  // A dica e o guia da academia (Cm-15, Cm-16, #396) voltam para a aba Conteúdo.
  {
    pattern: '/community/:id/content/tips/:tipId',
    title: 'Dica',
    parent: '/community/:id/content',
  },
  {
    pattern: '/community/:id/content/exercises/:exerciseId',
    title: 'Guia da academia',
    parent: '/community/:id/content',
  },
  // O painel da equipe: voltar sai do painel para a comunidade, e a seção
  // dentro dele volta à Visão geral. `:id` no `parent` é o mesmo da rota.
  { pattern: '/org/:id', title: 'Painel', parent: '/community/:id' },
  { pattern: '/org/:id/review', title: 'Para revisar', parent: '/org/:id' },
  { pattern: '/org/:id/review/at-risk', title: 'Em risco', parent: '/org/:id' },
  { pattern: '/org/:id/review/what-you-see', title: 'O que você vê', parent: '/org/:id/review' },
  {
    pattern: '/org/:id/review/sessions/:sessionId',
    title: 'Sessão',
    parent: '/org/:id/review',
  },
  { pattern: '/org/:id/members', title: 'Membros', parent: '/org/:id' },
  { pattern: '/org/:id/members/:membershipId', title: 'Membro', parent: '/org/:id/members' },
  {
    pattern: '/org/:id/members/:membershipId/plans/:offerId',
    title: 'Cópia do plano',
    parent: '/org/:id/members/:membershipId',
  },
  {
    pattern: '/org/:id/members/:membershipId/nutrition-plans/:planId',
    title: 'Cópia do plano alimentar',
    parent: '/org/:id/members/:membershipId',
  },
  {
    pattern: '/org/:id/members/:membershipId/in-person',
    title: 'Sessão presencial',
    parent: '/org/:id/members/:membershipId',
  },
  {
    pattern: '/org/:id/members/:membershipId/in-person/:sessionId',
    title: 'Sessão presencial',
    parent: '/org/:id/members/:membershipId',
  },
  { pattern: '/org/:id/team', title: 'Equipe e permissões', parent: '/org/:id' },
  // Avaliação física (#383, Pn-17): os pedidos; o resultado abre na ficha.
  { pattern: '/org/:id/assessments', title: 'Avaliações', parent: '/org/:id' },
  { pattern: '/org/:id/invites', title: 'Convites', parent: '/org/:id' },
  { pattern: '/org/:id/activation', title: 'Ativação pendente', parent: '/org/:id' },
  { pattern: '/org/:id/origins', title: 'Origem dos convites', parent: '/org/:id' },
  { pattern: '/org/:id/report', title: 'Relatório', parent: '/org/:id' },
  { pattern: '/org/:id/seats', title: 'Assentos', parent: '/org/:id' },
  { pattern: '/org/:id/programs', title: 'Programas', parent: '/org/:id' },
  // Questionários (#391, Pn-29 e Pn-29b).
  { pattern: '/org/:id/questionnaires', title: 'Questionários', parent: '/org/:id' },
  { pattern: '/org/:id/automations', title: 'Automações', parent: '/org/:id' },
  {
    pattern: '/org/:id/questionnaires/:questionnaireId',
    title: 'Questionário',
    parent: '/org/:id/questionnaires',
  },
  { pattern: '/org/:id/offers', title: 'Ofertas', parent: '/org/:id' },
  { pattern: '/org/:id/settings', title: 'Configurações', parent: '/org/:id' },
  { pattern: '/org/:id/send', title: 'Enviar para alunos', parent: '/org/:id' },
  { pattern: '/org/:id/content', title: 'Planos e dicas', parent: '/org/:id' },
  {
    pattern: '/org/:id/content/plans/:templateId',
    title: 'Plano pronto',
    parent: '/org/:id/content',
  },
  { pattern: '/org/:id/content/tips/:tipId', title: 'Dica', parent: '/org/:id/content' },
  { pattern: '/org/:id/exercises', title: 'Exercícios', parent: '/org/:id' },
  { pattern: '/org/:id/exercises/:exerciseId', title: 'Exercício', parent: '/org/:id/exercises' },
  { pattern: '/org/:id/agenda', title: 'Agenda', parent: '/org/:id' },
  { pattern: '/org/:id/challenges', title: 'Desafios', parent: '/org/:id' },
  { pattern: '/org/:id/challenges/first', title: 'Primeiro desafio', parent: '/org/:id' },
  // Só no app (#372): as telas do guia que na web moram dentro de uma seção.
  { pattern: '/org/:id/first-challenge', title: 'Primeiro desafio', parent: '/org/:id' },
  { pattern: '/org/:id/invite-members', title: 'Convidar alunos', parent: '/org/:id' },
  { pattern: '/org/:id/what-you-see', title: 'O que você vê', parent: '/org/:id' },
  { pattern: '/org/:id/moderation', title: 'Moderação', parent: '/org/:id' },
  { pattern: '/org/:id/announcements', title: 'Comunicados e enquetes', parent: '/org/:id' },
  { pattern: '/org/:id/agent', title: 'Agente', parent: '/org/:id' },
  { pattern: '/org/:id/assistant', title: 'Assistente da equipe', parent: '/org/:id' },
  { pattern: '/org/:id/benefits', title: 'Benefícios', parent: '/org/:id' },
  { pattern: '/org/:id/welcome', title: 'Boas-vindas', parent: '/org/:id' },
  // Integrações sai de Configurações; Novidades, do rodapé do menu (#413).
  { pattern: '/org/:id/integrations', title: 'Integrações', parent: '/org/:id/settings' },
  { pattern: '/org/:id/updates', title: 'Novidades', parent: '/org/:id' },
  { pattern: '/org/:id/demo', title: 'Demonstração', parent: '/org/:id' },
  { pattern: '/org/:id/habits', title: 'Hábitos', parent: '/org/:id' },
  { pattern: '/org/:id/reception', title: 'Recepção e check-in', parent: '/org/:id' },
  { pattern: '/students', title: 'Membros', parent: '/' },
  { pattern: '/students/:id', title: 'Membro', parent: '/students' },
];

export interface RouteInfo {
  title: string;
  /** Para onde "voltar" leva; null no Hoje. */
  parent: string | null;
  /** Título da tela de destino do "voltar" (para o rótulo acessível). */
  parentTitle: string | null;
  /** O botão da esquerda é um X ("Fechar"), não a seta. Só aparece quando é. */
  dismiss?: true;
  /** O título não aparece na barra (só para leitor de tela). Só aparece quando é. */
  untitled?: true;
}

function segments(path: string): string[] {
  return path.split(/[?#]/)[0]!.split('/').filter(Boolean);
}

function match(pattern: string, path: string[]): boolean {
  const p = segments(pattern);
  return p.length === path.length && p.every((seg, i) => seg.startsWith(':') || seg === path[i]);
}

function find(path: string[]): RouteDef | undefined {
  return ROUTES.find((r) => match(r.pattern, path));
}

/** As 5 abas da barra de baixo (ADR 040): telas de ver, sem "voltar". */
export const TAB_ROOTS = ['/', '/nutrition', '/workout', '/community', '/you'] as const;

/**
 * Barra de topo (voltar, título e ações da tela): só nas telas empurradas. As
 * 5 abas abrem com o título grande da própria tela e os botões redondos à
 * direita (`TabHeader`, pranchas Al-H1, Al-N1, Al-T1, Al-V1, Cm-01), sem a
 * barra pequena em cima. A seta de voltar é outra coisa: só aparece com `parent`.
 */
export function hasTopBar(pathname: string): boolean {
  const path = '/' + segments(pathname).join('/');
  // A sessão tem o próprio cabeçalho (Al-T3), e o "Treino feito" (Al-T5)
  // nenhum: sem a barra e sem o voltar, nas duas pontas.
  if (match(SESSION_ROUTE, segments(pathname))) return false;
  if (match(CIRCUIT_RUN_ROUTE, segments(pathname))) return false;
  if (match(EXERCISE_DETAIL_ROUTE, segments(pathname))) return false;
  // O questionário (Al-S7, #391) tem o próprio topo: fechar, título e quem pediu.
  if (match(QUESTIONNAIRE_ROUTE, segments(pathname))) return false;
  // A sessão presencial (#414, Pn-32) e o pedido de aceite têm o próprio topo.
  if (
    ['/org/:id/members/:m/in-person', '/org/:id/members/:m/in-person/:s', '/in-person/:id'].some(
      (p) => match(p, segments(pathname)),
    )
  )
    return false;
  return !(TAB_ROOTS as readonly string[]).includes(path);
}

/** O caminho é de uma tela do mapa? Os `:param` casam qualquer segmento. */
export function isKnownRoute(pathname: string): boolean {
  return find(segments(pathname)) !== undefined;
}

/** Troca os `:param` do `parent` pelos valores que a rota casou com o mesmo nome. */
function fillParams(parent: string, pattern: string, path: string[]): string {
  const valores = new Map<string, string>();
  segments(pattern).forEach((seg, i) => {
    if (seg.startsWith(':')) valores.set(seg, path[i]!);
  });
  return parent.replace(/:[^/]+/g, (param) => valores.get(param) ?? param);
}

/**
 * Título e "voltar" da tela. Rota fora do mapa volta ao ancestral conhecido
 * mais próximo (no fim, o Hoje), nunca a lugar nenhum.
 */
export function routeInfo(pathname: string): RouteInfo {
  const path = segments(pathname);
  const def = find(path);
  let parent: string | null;
  let title: string;
  if (def) {
    parent = def.parent === null ? null : fillParams(def.parent, def.pattern, path);
    title = def.title;
  } else {
    title = '';
    parent = '/';
    for (let n = path.length - 1; n > 0; n--) {
      if (find(path.slice(0, n))) {
        parent = '/' + path.slice(0, n).join('/');
        break;
      }
    }
  }
  const parentTitle = parent === null ? null : (find(segments(parent))?.title ?? HOME_TITLE);
  return {
    title,
    parent,
    parentTitle,
    ...(def?.dismiss ? { dismiss: true as const } : {}),
    ...(def?.untitled ? { untitled: true as const } : {}),
  };
}
