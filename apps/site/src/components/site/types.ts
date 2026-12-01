/** A palavra do menu de cada página (\`aria-current\`); vazio na 404 e fora do menu. */
export type NavWord = 'app' | 'equipes' | 'planos' | 'ajuda';

/** As telas do Fatia que o \`AppUI.astro\` desenha. */
export type AppScreen =
  | 'today'
  | 'meal'
  | 'chat'
  | 'photo'
  | 'workout'
  | 'streak'
  | 'mcp'
  | 'consent'
  | 'review'
  | 'session'
  | 'challenge'
  | 'editor'
  | 'swap'
  | 'ficha'
  | 'poll'
  | 'program'
  | 'plan'
  | 'invite'
  | 'nav-review'
  | 'nav-editor'
  | 'nav-challenge'
  | 'offer'
  | 'agent'
  | 'contact'
  | 'feed'
  | 'seat'
  | 'help'
  | 'risk';
