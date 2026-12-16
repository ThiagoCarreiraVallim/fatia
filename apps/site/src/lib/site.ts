import { planPrices } from './pricing';

/**
 * URLs do produto, resolvidas em build time.
 *
 * O site é estático, então não há env em runtime — os valores entram no HTML
 * durante o build. Em produção o Dockerfile recebe `PUBLIC_DOMAIN` como build
 * arg, vindo do `${DOMAIN}` do compose. O default é o domínio real, para o build
 * local não sair quebrado.
 */
const DOMAIN = import.meta.env.PUBLIC_DOMAIN ?? 'fat.ia.br';

export const site = {
  domain: DOMAIN,
  name: 'Fatia',
  /** Onde o usuário usa o produto. */
  appUrl: `https://app.${DOMAIN}`,
  /** Base da API. O endpoint MCP é este + `/mcp`. */
  apiUrl: `https://api.${DOMAIN}`,
  /** É esta URL que a pessoa cola no Claude ao adicionar o conector à mão. */
  mcpUrl: `https://api.${DOMAIN}/mcp`,
  /**
   * A listagem oficial do Fatia no diretório de conectores do Claude (#577): adiciona em um clique,
   * sem colar o `mcpUrl`. É o caminho principal da página de conectar; colar o endereço fica como
   * alternativa (e é o caminho de quem roda o próprio servidor).
   */
  claudePluginUrl: 'https://claude.ai/plugins/id/plugin_01NA6cH9HCresuZD4Vv7Yq98',
  /** Fluxo guiado de conexão dentro do app (#164), para onde a landing empurra quem já tem conta. */
  connectGuideUrl: `https://app.${DOMAIN}/profile/connect`,
  repoUrl: 'https://github.com/ThiagoCarreiraVallim/fatia',
  privacyUrl: `https://app.${DOMAIN}/privacy`,
  termsUrl: `https://app.${DOMAIN}/terms`,
  /**
   * Onde a pessoa apaga a conta sem o app (#387). `fat.ia.br/apagar-conta` é o link público que
   * o Google Play pede; a página dele explica e leva para cá, que pede login e confirma.
   */
  deleteAccountUrl: `https://app.${DOMAIN}/apagar-conta`,
  /**
   * Onde a assinatura da web começa (#386, Si-04). O site não tem sessão: a página /pro escolhe
   * período e forma de pagamento e manda para cá, que passa pelo login quando preciso e chega ao
   * Meu plano, que pede o CPF e abre o Asaas.
   */
  subscribeUrl: `https://app.${DOMAIN}/assinar`,
  /**
   * Preços do PRO na web, em centavos. Vêm do mesmo `BILLING_PRO_*_CENTS` que a API cobra (build
   * args do compose); o valor que vale é o que o Meu plano mostra antes de pagar.
   */
  proPrices: {
    monthlyCents: Number(import.meta.env.PUBLIC_PRO_MONTHLY_CENTS ?? 1990),
    yearlyCents: Number(import.meta.env.PUBLIC_PRO_YEARLY_CENTS ?? 17900),
  },
  /** Assento de PRO da comunidade (`BILLING_SEAT_MONTHLY_CENTS`) e dias do teste (`BILLING_PRO_TRIAL_DAYS`). */
  seatMonthlyCents: Number(import.meta.env.PUBLIC_SEAT_MONTHLY_CENTS ?? 1490),
  trialDays: Number(import.meta.env.PUBLIC_PRO_TRIAL_DAYS ?? 7),
  /** Onb-01b: criar conta (o padrão da tela) e entrar. */
  signupUrl: `https://app.${DOMAIN}/login`,
  loginUrl: `https://app.${DOMAIN}/login?modo=entrar`,
  /** Onb-C1 (#372): criar a comunidade passa pelo login e volta para a criação. */
  createCommunityUrl: `https://app.${DOMAIN}/login?next=%2Fcommunity%2Fnew`,
  /** Novidades do app (#387). */
  newsUrl: `https://app.${DOMAIN}/you/news`,
  /**
   * Para onde o formulário de demonstração de /academias manda o pedido (#415). A API libera CORS
   * só nesta rota e só para a origem do site.
   */
  demoRequestUrl: `https://api.${DOMAIN}/api/public/demo-requests`,
  /**
   * O que ainda não existe fica vazio e some da página (a taste skill não publica telefone, e-mail,
   * loja ou empresa que o produto não deu). Preencha no build antes do lançamento.
   */
  appStoreUrl: import.meta.env.PUBLIC_APP_STORE_URL ?? '',
  playStoreUrl: import.meta.env.PUBLIC_PLAY_STORE_URL ?? '',
  supportEmail: import.meta.env.PUBLIC_SUPPORT_EMAIL ?? '',
  /** Link `wa.me` do suporte (ADR 048: a conversa é no WhatsApp, fora do app). */
  supportWhatsappUrl: import.meta.env.PUBLIC_SUPPORT_WHATSAPP_URL ?? '',
  /** Razão social e CNPJ no rodapé: o site vende o PRO na web, e a lei pede os dois. */
  companyName: import.meta.env.PUBLIC_COMPANY_NAME ?? '',
  companyCnpj: import.meta.env.PUBLIC_COMPANY_CNPJ ?? '',
} as const;

/**
 * A ação principal do site (#533, #549). Sem loja publicada (o app ainda não está nas lojas), o
 * botão diz "Criar conta grátis" e leva à conta no navegador; com `PUBLIC_*_STORE_URL` no build,
 * volta sozinho a "Baixar grátis".
 */
export const hasStore = Boolean(site.appStoreUrl || site.playStoreUrl);
export const mainActionLabel = hasStore ? 'Baixar grátis' : 'Criar conta grátis';
/** Para onde a ação vai numa página sem os botões das lojas: o bloco das lojas da Home, ou o cadastro. */
export const mainActionHref = hasStore ? '/#baixar' : site.signupUrl;

/** Os preços prontos para escrever, iguais em todas as páginas. */
export const prices = planPrices({
  proMonthlyCents: site.proPrices.monthlyCents,
  proYearlyCents: site.proPrices.yearlyCents,
  seatMonthlyCents: site.seatMonthlyCents,
  trialDays: site.trialDays,
});

/**
 * Dias de carência quando o pagamento falha: a IA segue até lá e depois pausa; o registro nunca
 * some. O mesmo número da API (`CARENCIA_DIAS`, `apps/api/src/billing/ai-entitlement.ts`).
 */
export const GRACE_DAYS = 7;
