/**
 * Conteúdo da Central de ajuda (#415, prancha Site-Ajuda; absorve parte da #345).
 *
 * Seis categorias por público, cada pergunta com a resposta inteira, aberta na página (a taste
 * skill não usa acordeão). Tudo aqui descreve o que já existe no código ou em `docs/`; quando o
 * produto muda, a resposta muda junto. As telas de artigo e os vídeos curtos da prancha ficam
 * para depois (ver REDESIGN_PROGRESS, #415).
 *
 * A busca é só de texto, no navegador: as palavras digitadas têm de aparecer todas na pergunta ou
 * na resposta, sem diferença de acento ou maiúscula.
 */

export interface HelpArticle {
  question: string;
  answer: string;
}

export interface HelpCategory {
  /** Âncora da categoria na página (`/ajuda/#<id>`). */
  id: string;
  title: string;
  /** O título da seção na página. */
  heading: string;
  /** Para quem é, numa linha. */
  audience: string;
  articles: HelpArticle[];
}

export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: 'comecar',
    title: 'Começar',
    heading: 'Começar no app',
    audience: 'Conta, app e web',
    articles: [
      {
        question: 'Como crio minha conta?',
        answer:
          'Abra o app ou o Fatia na web e toque em Criar conta. Dá para entrar com Google ou Apple. O cadastro sugere metas de calorias e macros a partir do seu peso, altura e objetivo.',
      },
      {
        question: 'O Fatia é grátis?',
        answer:
          'Sim. Registrar refeições, treinos, água, peso e passos, as metas, o progresso e as comunidades são grátis. Só a IA hospedada (chat, foto do prato e ditado) é do PRO.',
      },
      {
        question: 'Uso no celular ou no computador?',
        answer:
          'Nos dois, com a mesma conta e os mesmos dados. O app é para o dia a dia; a web serve para o celular e para o painel da equipe no computador.',
      },
    ],
  },
  {
    id: 'nutricao',
    title: 'Nutrição',
    heading: 'Ajuda com refeição e nutrição',
    audience: 'Para quem registra refeições',
    articles: [
      {
        question: 'De onde vêm os alimentos?',
        answer:
          'São 597 alimentos da tabela brasileira de composição de alimentos, com medidas caseiras como concha e colher. Produto de mercado entra pelo código de barras, e você também cria alimentos próprios.',
      },
      {
        question: 'Como registro mais rápido?',
        answer:
          'Use os recentes e os favoritos, salve refeições que se repetem e copie uma refeição ou o dia inteiro. Nada disso precisa de IA.',
      },
      {
        question: 'Posso mudar minhas metas?',
        answer:
          'Pode. As metas de calorias e macros são uma faixa que você ajusta quando quiser; a água tem meta própria.',
      },
    ],
  },
  {
    id: 'treino',
    title: 'Treino',
    heading: 'Ajuda com o treino',
    audience: 'Para quem treina',
    articles: [
      {
        question: 'Como registro um treino?',
        answer:
          'Comece um plano ou um treino livre e marque cada série com carga e repetições. O app mostra o que você fez da última vez em cada exercício.',
      },
      {
        question: 'Quais exercícios existem?',
        answer:
          'O catálogo tem 873 exercícios com os músculos trabalhados e as instruções. Se você é de uma academia no Fatia, vê também os aparelhos e os vídeos dela.',
      },
      {
        question: 'Tem treino por tempo?',
        answer:
          'Tem: AMRAP, EMOM, Tabata e For Time, com o relógio na tela. Cardio também conta, com tempo e distância.',
      },
    ],
  },
  {
    id: 'pro',
    title: 'PRO e IA',
    heading: 'Ajuda com o PRO e a IA',
    audience: 'Assinatura e conectar sua IA',
    articles: [
      {
        question: 'O que o PRO faz?',
        answer:
          'Liga a IA do Fatia: o chat que registra e consulta por você, a foto do prato e o ditado. A IA mostra o que vai gravar e espera você confirmar.',
      },
      {
        question: 'Como cancelo o PRO?',
        answer:
          'Assinou na web: dá para cancelar em Você › Meu plano quando quiser, e o PRO vale até o fim do período pago. Assinou pela App Store ou pelo Google Play: cancele nas assinaturas da loja.',
      },
      {
        question: 'E se o pagamento atrasar?',
        answer:
          'O PRO continua por 7 dias de carência. Depois só a IA pausa: seus registros, o histórico e as metas ficam como estão.',
      },
      {
        question: 'Posso usar a minha própria IA?',
        answer:
          'Pode, de graça. Conecte o Fatia ao Claude ou a outro cliente compatível com MCP e registre conversando; a conta da IA é sua.',
      },
    ],
  },
  {
    id: 'comunidade',
    title: 'Comunidades e dados',
    heading: 'Ajuda com comunidade e dados',
    audience: 'Para quem entra numa academia ou comunidade',
    articles: [
      {
        question: 'Como entro numa comunidade?',
        answer:
          'Pelo convite, pelo link ou pelo código que a academia, o profissional ou o criador mandou. Ao entrar você escolhe o que a equipe pode ver.',
      },
      {
        question: 'O que a equipe vê de mim?',
        answer:
          'Só as categorias que você liberou, como treinos ou refeições, e você tira a permissão quando quiser. Cada leitura da equipe fica registrada.',
      },
      {
        question: 'O convite expirou. E agora?',
        answer:
          'Peça um link novo para quem convidou: a equipe gera outro no painel, em Convites. O código da comunidade também serve para entrar.',
      },
      {
        question: 'Os desafios comparam corpo?',
        answer:
          'Não. Desafios e rankings medem a constância de cada um com a própria meta, nunca peso, medida ou foto. A foto de check-in só a equipe que revisa vê.',
      },
      {
        question: 'Como exporto ou apago meus dados?',
        answer:
          'Em Você › Exportar meus dados você baixa tudo em JSON. Em Você › Apagar minha conta você apaga a conta e todos os dados, sem formulário.',
      },
    ],
  },
  {
    id: 'equipe',
    title: 'Painel da equipe',
    heading: 'Ajuda com o painel da academia',
    audience: 'Para academias, profissionais e criadores',
    articles: [
      {
        question: 'Como crio a comunidade?',
        answer:
          'Entre na sua conta e toque em Criar comunidade. Você escolhe o nome, a marca e o que o membro precisa compartilhar para entrar.',
      },
      {
        question: 'Como convido os alunos?',
        answer:
          'Por link, por e-mail ou por uma lista em CSV, no painel em Convites. Quem entra pelo convite passa pelas boas-vindas da comunidade.',
      },
      {
        question: 'Quanto custa a IA para os alunos?',
        answer:
          'A comunidade compra assentos de PRO e escolhe quem recebe, sem mínimo. Sem assento, os alunos usam tudo do plano grátis.',
      },
      {
        question: 'Dá para testar antes de convidar?',
        answer:
          'Dá. No painel, abra a Demonstração: uma comunidade com uma aluna fictícia, a Ana Exemplo, com treinos e refeições para você ver cada tela.',
      },
    ],
  },
];

/** Minúsculas, sem acento e com um espaço só entre as palavras. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesQuery(article: HelpArticle, query: string): boolean {
  const terms = normalize(query).split(' ').filter(Boolean);
  if (!terms.length) return true;
  const text = normalize(`${article.question} ${article.answer}`);
  return terms.every((t) => text.includes(t));
}

export function searchHelp(query: string): HelpArticle[] {
  return HELP_CATEGORIES.flatMap((c) => c.articles).filter((a) => matchesQuery(a, query));
}
