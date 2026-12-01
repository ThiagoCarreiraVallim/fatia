/**
 * Os contratos da agenda da comunidade (#397). São os mesmos do
 * `@fatia/api-client` (`community-agenda.ts`): quem mexer num muda o outro.
 * Datas `YYYY-MM-DD` e minutos do dia são sempre no fuso da comunidade
 * (`timezone`); `startsAt`/`endsAt` são instantes ISO.
 */

export type OccurrenceKind = 'class' | 'event';
export type AgendaStatusView = 'DRAFT' | 'PUBLISHED' | 'CANCELED';

/** "N vão": nulo e sem fotos abaixo de 5 (Cm-24g). Nunca há lista de nomes. */
export interface GoingView {
  count: number | null;
  /** Só de quem ligou "Mostrar minha foto", só com 5 ou mais e só para membro. Sem nome. */
  avatars: { initials: string; avatarUrl: string | null }[];
}

export interface AgendaPreferencesView {
  /** "Mostrar minha foto para quem vai" (padrão desligado). */
  showPhoto: boolean;
  /** "Lembrar 1 h antes" (padrão ligado). */
  remind1h: boolean;
  /** A folha "Você vai!" já abriu uma vez (Cm-24b). */
  sheetSeen: boolean;
}

/** Uma ocorrência como o membro vê (Cm-23, Cm-24). */
export interface OccurrenceView {
  /** A chave da ocorrência: `c.<classId>.<YYYY-MM-DD>` ou `e.<eventId>`. */
  id: string;
  kind: OccurrenceKind;
  /** O id da aula fixa ou do evento. */
  sourceId: string;
  title: string;
  modality: string | null;
  date: string;
  startMinute: number;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  hostName: string | null;
  room: string | null;
  location: string | null;
  online: boolean;
  /** "Reservar no app da academia": só quando a equipe cadastrou. */
  bookingUrl: string | null;
  canceled: boolean;
  canceledReason: string | null;
  /** "Nova data" do evento cancelado. */
  rescheduledTo: string | null;
  /** "Editar esta" mudou horário, duração, professor ou sala. */
  edited: boolean;
  /** Quem pergunta marcou "Vou". */
  interested: boolean;
  going: GoingView;
  /** O treino que "Registrar a aula" criou, para o "Ver" (Cm-24f). */
  registeredSessionId: string | null;
}

export interface OccurrenceDetail extends OccurrenceView {
  groupId: string;
  groupName: string;
  timezone: string;
  description: string | null;
  /** O link de acesso do evento online. */
  onlineUrl: string | null;
  coverUrl: string | null;
  preferences: AgendaPreferencesView;
}

export interface AgendaView {
  groupId: string;
  timezone: string;
  from: string;
  to: string;
  /** Há aula ou evento publicado, em qualquer data (senão, Cm-23b). */
  hasAgenda: boolean;
  /** As modalidades das aulas e eventos publicados, para o filtro. */
  modalities: string[];
  occurrences: OccurrenceView[];
  /** "Próximos eventos" (Cm-23): os próximos 5 eventos publicados, de agora em diante. */
  upcomingEvents: OccurrenceView[];
  preferences: AgendaPreferencesView;
}

export interface InterestResult {
  interested: boolean;
  /** Primeiro "Vou" da pessoa nesta comunidade: o app abre a folha "Você vai!". */
  showSheet: boolean;
  going: GoingView;
  preferences: AgendaPreferencesView;
}

export interface RegisterSessionResult {
  sessionId: string;
  /** A ocorrência já tinha virado treino: devolve o mesmo, sem criar outro. */
  alreadyRegistered: boolean;
  title: string;
  durationMin: number;
}

/**
 * O cartão da agenda no Hoje (Al-H1b): `soon` antes de começar, `live`
 * durante, `to_register` depois do fim e sem treino, `registered` com treino.
 */
export interface TodayAgendaItem {
  groupId: string;
  groupName: string;
  timezone: string;
  state: 'soon' | 'live' | 'to_register' | 'registered';
  occurrence: OccurrenceView;
}

// ---------------------------------------------------------------- equipe

/** Uma ocorrência no calendário da equipe (Pn-39, Pn-39b, Pn-M5). */
export interface ManageOccurrence {
  id: string;
  kind: OccurrenceKind;
  sourceId: string;
  title: string;
  modality: string | null;
  date: string;
  startMinute: number;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  hostName: string | null;
  room: string | null;
  location: string | null;
  online: boolean;
  /** A situação da aula ou do evento (rascunho, publicado, cancelado inteiro). */
  status: AgendaStatusView;
  /** Esta ocorrência está cancelada (só ela, ou a aula inteira). */
  canceled: boolean;
  canceledReason: string | null;
  edited: boolean;
  /** Quantos marcaram "Vou"; nulo = menos de 5. Nunca quem. */
  going: number | null;
}

export interface ClassView {
  id: string;
  title: string;
  modality: string;
  weekdays: number[];
  startMinute: number;
  durationMin: number;
  hostName: string | null;
  room: string | null;
  description: string | null;
  bookingUrl: string | null;
  activeFrom: string;
  activeUntil: string | null;
  status: AgendaStatusView;
  canceledReason: string | null;
  /** Já saiu no mural ("Publicar no mural também"). */
  postedToFeed: boolean;
}

export interface EventView {
  id: string;
  title: string;
  modality: string | null;
  date: string;
  startMinute: number;
  startsAt: string;
  durationMin: number;
  location: string | null;
  online: boolean;
  onlineUrl: string | null;
  hostName: string | null;
  description: string | null;
  bookingUrl: string | null;
  coverFileId: string | null;
  coverUrl: string | null;
  status: AgendaStatusView;
  canceledReason: string | null;
  rescheduledTo: string | null;
  postedToFeed: boolean;
}

export interface ManageView {
  groupId: string;
  timezone: string;
  from: string;
  to: string;
  occurrences: ManageOccurrence[];
  /** Todas as aulas fixas e os eventos do período, com rascunhos, para os formulários. */
  classes: ClassView[];
  events: EventView[];
}

export interface CancelResult {
  /** Quantas pessoas recebem o aviso; nulo = menos de 5. */
  notified: number | null;
}
