import {
  panelSections,
  type GroupRole,
  type PanelLink,
  type PanelSection,
} from '@fatia/api-client';

/**
 * Seções do painel que ainda não têm tela no app: a aba levaria ao "Unmatched
 * Route". "Ativação pendente" (#401), "Relatório" e "Origem dos convites"
 * (#400), "Equipe e permissões" (#404) e "Enviar para alunos" (#405) seguem
 * de fora; "Para revisar" e "Avaliações" entraram com o painel no celular (#414).
 */
export const MOBILE_MISSING_SECTIONS: readonly PanelSection[] = [
  'activation',
  'report',
  'origins',
  'team',
  // Programas (#403) entram com o painel no celular; Ofertas nunca: o app não
  // vende fora da loja.
  'programs',
  // Questionários (#391): o construtor é do painel na web; no celular, com a #414.
  // O aluno responde no app.
  'questionnaires',
  'offers',
  // Enviar para alunos (#405) entra no app com o painel no celular (Pn-M4, #414).
  'send',
  // Boas-vindas (#410): o editor é do painel na web; no celular, com a #414.
  // O aluno vê as páginas no app (onboarding e Sobre).
  'welcome',
  // Novidades e Integrações (#413): telas do painel na web; no celular, com a #414.
  'updates',
  'integrations',
  // Demonstração e Primeiros passos (#412): criar, apagar e o QR ficam no painel
  // da web; o app só abre o Hoje da Ana pelo link (`app/demo/[token]`). O resto
  // entra com o painel no celular (#414).
  'demo',
  // Hábitos da equipe (Pn-34) e Recepção e check-in (Pn-20), da #390: o painel na
  // web; no celular, com a #414. O aluno marca hábitos e lê o QR no app.
  'habits',
  'reception',
  // Automações (#409): telas do painel na web; no celular, com a #414.
  'automations',
  // O assistente da equipe (#411) é só da web por enquanto (#414).
  'assistant',
];

/** As abas do painel no app: as do papel, menos as que não têm tela aqui. */
export function mobilePanelSections(role: GroupRole): PanelLink[] {
  return panelSections(role).filter((s) => !MOBILE_MISSING_SECTIONS.includes(s.section));
}

/** Conservar a lista durante a consulta permite voltar ao nome e à rolagem. */
export function keepMemberList(groupId: string | undefined, path: string): boolean {
  return Boolean(groupId && path.startsWith(`/org/${groupId}/members/`));
}
