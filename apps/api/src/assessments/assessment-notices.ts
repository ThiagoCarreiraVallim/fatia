import { NotificationKind } from '@fatia/db';
import type { Notice } from '../notifications/notification.service';

/**
 * Os avisos da avaliação física (#383). Aparecem na tela bloqueada: levam o
 * primeiro nome e o prazo, nunca uma medida.
 */

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_LONG = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || 'A equipe';

/** "15 nov", de um YYYY-MM-DD. */
export function shortDay(ymd: string): string {
  const [, m, d] = ymd.split('-').map(Number);
  return `${d} ${MONTHS[m! - 1]}`;
}

/** "Avaliação física de novembro": o nome do pedido, pelo mês do prazo. */
export function requestTitle(dueOn: string): string {
  return `Avaliação física de ${MONTHS_LONG[Number(dueOn.slice(5, 7)) - 1]}`;
}

export function requestedNotice(p: {
  requestId: string;
  requesterName: string | null;
  dueOn: string;
}): Notice {
  return {
    kind: NotificationKind.ASSESSMENT_REQUESTED,
    title: `${firstName(p.requesterName)} pediu uma avaliação`,
    body: `Até ${shortDay(p.dueOn)}. Toque para fazer.`,
    url: `/progress/assessments/requests/${p.requestId}`,
  };
}

/** Para a pessoa: a equipe registrou junto e espera o aceite. */
export function recordedByTeamNotice(p: {
  assessmentId: string;
  authorName: string | null;
}): Notice {
  return {
    kind: NotificationKind.ASSESSMENT_REQUESTED,
    title: `${firstName(p.authorName)} registrou sua avaliação`,
    body: 'Confira e confirme para guardar no seu histórico.',
    url: `/progress/assessments/${p.assessmentId}`,
  };
}

/** Para quem pediu: o pedido foi feito. Sem número: o valor só sai com Corpo liberado. */
export function submittedNotice(p: {
  groupId: string;
  studentName: string;
  dueOn: string;
}): Notice {
  return {
    kind: NotificationKind.COMMUNITY,
    title: 'Avaliação enviada',
    body: `${firstName(p.studentName)} fez a ${requestTitle(p.dueOn).toLowerCase()}.`,
    url: `/org/${p.groupId}/assessments`,
  };
}
