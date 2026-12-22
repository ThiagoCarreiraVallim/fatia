import { apiFetch } from './http';

/**
 * A agenda da comunidade (#397, ADR 042): aulas fixas e eventos, o "Vou"
 * (interesse, nunca reserva), o lembrete e "Registrar a aula". Os tipos são os
 * mesmos de `apps/api/src/sharing/agenda/agenda.types.ts`.
 *
 * Datas `YYYY-MM-DD` e minutos do dia são do fuso da comunidade (`timezone`);
 * `startsAt`/`endsAt` são instantes ISO. A ocorrência é endereçada pela chave
 * `c.<classId>.<YYYY-MM-DD>` (aula fixa) ou `e.<eventId>` (evento).
 */

export type OccurrenceKind = 'class' | 'event';
export type AgendaStatus = 'DRAFT' | 'PUBLISHED' | 'CANCELED';

/** "N vão": nulo e sem fotos abaixo de 5. Nunca há lista de nomes. */
export interface AgendaGoing {
  count: number | null;
  avatars: { initials: string; avatarUrl: string | null }[];
}

export interface AgendaPreferences {
  showPhoto: boolean;
  remind1h: boolean;
  sheetSeen: boolean;
}

export interface AgendaOccurrence {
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
  bookingUrl: string | null;
  canceled: boolean;
  canceledReason: string | null;
  rescheduledTo: string | null;
  edited: boolean;
  interested: boolean;
  going: AgendaGoing;
  registeredSessionId: string | null;
}

export interface AgendaOccurrenceDetail extends AgendaOccurrence {
  groupId: string;
  groupName: string;
  timezone: string;
  description: string | null;
  onlineUrl: string | null;
  coverUrl: string | null;
  preferences: AgendaPreferences;
}

export interface AgendaView {
  groupId: string;
  timezone: string;
  from: string;
  to: string;
  hasAgenda: boolean;
  modalities: string[];
  occurrences: AgendaOccurrence[];
  upcomingEvents: AgendaOccurrence[];
  preferences: AgendaPreferences;
}

export interface AgendaInterestResult {
  interested: boolean;
  showSheet: boolean;
  going: AgendaGoing;
  preferences: AgendaPreferences;
}

export interface AgendaRegisterResult {
  sessionId: string;
  alreadyRegistered: boolean;
  title: string;
  durationMin: number;
}

export interface TodayAgendaItem {
  groupId: string;
  groupName: string;
  timezone: string;
  state: 'soon' | 'live' | 'to_register' | 'registered';
  occurrence: AgendaOccurrence;
}

// ---------------------------------------------------------------- equipe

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
  status: AgendaStatus;
  canceled: boolean;
  canceledReason: string | null;
  edited: boolean;
  /** Nulo = menos de 5. */
  going: number | null;
}

export interface AgendaClass {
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
  status: AgendaStatus;
  canceledReason: string | null;
  postedToFeed: boolean;
}

export interface AgendaEvent {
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
  status: AgendaStatus;
  canceledReason: string | null;
  rescheduledTo: string | null;
  postedToFeed: boolean;
}

export interface AgendaManageView {
  groupId: string;
  timezone: string;
  from: string;
  to: string;
  occurrences: ManageOccurrence[];
  classes: AgendaClass[];
  events: AgendaEvent[];
}

export interface AgendaClassInput {
  title?: string;
  modality?: string;
  weekdays?: number[];
  startMinute?: number;
  durationMin?: number;
  hostName?: string | null;
  room?: string | null;
  description?: string | null;
  bookingUrl?: string | null;
  activeFrom?: string;
  activeUntil?: string | null;
  publish?: boolean;
  postToFeed?: boolean;
}

export interface AgendaEventInput {
  title?: string;
  modality?: string | null;
  date?: string;
  startMinute?: number;
  durationMin?: number;
  location?: string | null;
  online?: boolean;
  onlineUrl?: string | null;
  hostName?: string | null;
  description?: string | null;
  bookingUrl?: string | null;
  coverFileId?: string | null;
  publish?: boolean;
  postToFeed?: boolean;
}

export interface AgendaCancelInput {
  reason: string;
  scope?: 'one' | 'all';
  rescheduledTo?: { date: string; startMinute: number } | null;
}

const base = (groupId: string) => `/api/groups/${groupId}/agenda`;
const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
const qs = (q: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};
const occ = (id: string) => encodeURIComponent(id);

export const communityAgendaApi = {
  list: (groupId: string, q: { from?: string; to?: string; modality?: string } = {}) =>
    apiFetch<AgendaView>(`${base(groupId)}${qs(q)}`),
  detail: (groupId: string, occurrenceId: string) =>
    apiFetch<AgendaOccurrenceDetail>(`${base(groupId)}/occurrences/${occ(occurrenceId)}`),
  setInterest: (groupId: string, occurrenceId: string) =>
    apiFetch<AgendaInterestResult>(`${base(groupId)}/${occ(occurrenceId)}/interest`, json('PUT')),
  clearInterest: (groupId: string, occurrenceId: string) =>
    apiFetch<AgendaInterestResult>(
      `${base(groupId)}/${occ(occurrenceId)}/interest`,
      json('DELETE'),
    ),
  registerSession: (groupId: string, occurrenceId: string) =>
    apiFetch<AgendaRegisterResult>(
      `${base(groupId)}/${occ(occurrenceId)}/register-session`,
      json('POST'),
    ),
  preferences: (groupId: string) => apiFetch<AgendaPreferences>(`${base(groupId)}/preferences`),
  setPreferences: (groupId: string, input: { showPhoto?: boolean; remind1h?: boolean }) =>
    apiFetch<AgendaPreferences>(`${base(groupId)}/preferences`, json('PUT', input)),
  /** O cartão do Hoje (Al-H1b), de todas as comunidades. */
  today: () => apiFetch<TodayAgendaItem[]>('/api/agenda/today'),
};

export const communityAgendaAdminApi = {
  manage: (groupId: string, q: { from?: string; to?: string } = {}) =>
    apiFetch<AgendaManageView>(`${base(groupId)}/manage${qs(q)}`),
  getClass: (groupId: string, id: string) =>
    apiFetch<AgendaClass>(`${base(groupId)}/classes/${id}`),
  createClass: (groupId: string, input: AgendaClassInput) =>
    apiFetch<AgendaClass>(`${base(groupId)}/classes`, json('POST', input)),
  updateClass: (groupId: string, id: string, input: AgendaClassInput) =>
    apiFetch<AgendaClass>(`${base(groupId)}/classes/${id}`, json('PATCH', input)),
  duplicateClass: (groupId: string, id: string) =>
    apiFetch<AgendaClass>(`${base(groupId)}/classes/${id}/duplicate`, json('POST')),
  deleteClass: (groupId: string, id: string) =>
    apiFetch<{ deleted: true }>(`${base(groupId)}/classes/${id}`, json('DELETE')),
  getEvent: (groupId: string, id: string) => apiFetch<AgendaEvent>(`${base(groupId)}/events/${id}`),
  createEvent: (groupId: string, input: AgendaEventInput) =>
    apiFetch<AgendaEvent>(`${base(groupId)}/events`, json('POST', input)),
  updateEvent: (groupId: string, id: string, input: AgendaEventInput) =>
    apiFetch<AgendaEvent>(`${base(groupId)}/events/${id}`, json('PATCH', input)),
  duplicateEvent: (groupId: string, id: string) =>
    apiFetch<AgendaEvent>(`${base(groupId)}/events/${id}/duplicate`, json('POST')),
  deleteEvent: (groupId: string, id: string) =>
    apiFetch<{ deleted: true }>(`${base(groupId)}/events/${id}`, json('DELETE')),
  /** "Editar esta" (só aula fixa). `null` volta ao valor da aula. */
  editOccurrence: (
    groupId: string,
    occurrenceId: string,
    input: {
      startMinute?: number | null;
      durationMin?: number | null;
      hostName?: string | null;
      room?: string | null;
    },
  ) => apiFetch<{ id: string }>(`${base(groupId)}/${occ(occurrenceId)}`, json('PATCH', input)),
  cancel: (groupId: string, occurrenceId: string, input: AgendaCancelInput) =>
    apiFetch<{ notified: number | null }>(
      `${base(groupId)}/${occ(occurrenceId)}/cancel`,
      json('POST', input),
    ),
  restore: (groupId: string, occurrenceId: string) =>
    apiFetch<{ id: string }>(`${base(groupId)}/${occ(occurrenceId)}/cancel`, json('DELETE')),
};

// ---------------------------------------------------------------- textos e regras de tela

/** Dias da semana ISO (1 = segunda … 7 = domingo). */
export const WEEKDAYS: { iso: number; short: string; long: string }[] = [
  { iso: 1, short: 'seg', long: 'segunda' },
  { iso: 2, short: 'ter', long: 'terça' },
  { iso: 3, short: 'qua', long: 'quarta' },
  { iso: 4, short: 'qui', long: 'quinta' },
  { iso: 5, short: 'sex', long: 'sexta' },
  { iso: 6, short: 'sáb', long: 'sábado' },
  { iso: 7, short: 'dom', long: 'domingo' },
];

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

/** 1140 → "19:00". */
export function formatMinute(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "19:00" ou "7h30" → minuto do dia; nulo se não for hora. */
export function parseClockInput(raw: string): number | null {
  const m = /^\s*(\d{1,2})\s*[:h]\s*(\d{2})?\s*$/i.exec(raw);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Dia da semana ISO de uma data local. */
export function isoWeekdayOf(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

/** Hoje no fuso `timezone`, `YYYY-MM-DD`. */
export function todayIn(timezone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** O seletor de dias da Cm-23: hoje e os próximos 6, com "Hoje" no primeiro. */
export function dayStrip(
  from: string,
  days = 7,
): { date: string; label: string; day: number; isToday: boolean }[] {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(from, i);
    return {
      date,
      label: i === 0 ? 'Hoje' : WEEKDAYS[isoWeekdayOf(date) - 1]!.short,
      day: Number(date.slice(8, 10)),
      isToday: i === 0,
    };
  });
}

// Voltar no dia seguinte não deve deslocar uma aula para outra data.
export function agendaSelection(
  days: readonly { date: string }[],
  filters: readonly string[],
  date: unknown,
  selected: unknown,
) {
  return {
    day: Math.max(
      0,
      days.findIndex((day) => day.date === date),
    ),
    modality: filters.find((filter) => filter === selected) ?? null,
  };
}

/** "quarta, 2 de dezembro". */
export function longDateLabel(ymd: string): string {
  const d = Number(ymd.slice(8, 10));
  const m = Number(ymd.slice(5, 7));
  return `${WEEKDAYS[isoWeekdayOf(ymd) - 1]!.long}, ${d} de ${MONTHS_LONG[m - 1]}`;
}

/** "sáb, 14 dez". */
export function shortDateLabel(ymd: string): string {
  const d = Number(ymd.slice(8, 10));
  const m = Number(ymd.slice(5, 7));
  return `${WEEKDAYS[isoWeekdayOf(ymd) - 1]!.short}, ${d} ${MONTHS[m - 1]}`;
}

/** "dezembro de 2026". */
export function monthLabel(ym: string): string {
  return `${MONTHS_LONG[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
}

/** As ocorrências do dia, com o filtro de modalidade ("Todas" = nulo). */
export function occurrencesOn<
  T extends { date: string; modality: string | null; kind?: OccurrenceKind },
>(list: readonly T[], date: string, modality: string | null): T[] {
  return list.filter(
    (o) =>
      o.date === date &&
      (!modality ||
        (modality === EVENTS_FILTER
          ? o.kind === 'event'
          : (o.modality ?? '').toLowerCase() === modality.toLowerCase())),
  );
}

/** O estado vazio do dia (Cm-23b, Cm-23c, Cm-23d), ou nulo quando há aula. */
export function agendaEmptyState(
  view: Pick<AgendaView, 'hasAgenda'>,
  dayCount: number,
  filteredCount: number,
  date: string,
  modality: string | null,
): { title: string; description: string } | null {
  if (!view.hasAgenda) {
    return {
      title: 'A academia ainda não publicou a agenda',
      description: 'Quando a equipe publicar as aulas e os eventos, eles aparecem aqui.',
    };
  }
  if (dayCount === 0) {
    return {
      title: `Sem aulas ${isoWeekdayOf(date) >= 6 ? 'no' : 'na'} ${WEEKDAYS[isoWeekdayOf(date) - 1]!.long}`,
      description: 'Escolha outro dia para ver a agenda.',
    };
  }
  if (filteredCount === 0 && modality) {
    return {
      title: `Nada de ${modality} neste dia`,
      description: 'Tente outro dia ou “Todas”.',
    };
  }
  return null;
}

/** "19:00 · 60 min". */
export function occurrenceTimeLabel(o: Pick<AgendaOccurrence, 'startMinute' | 'durationMin'>) {
  return `${formatMinute(o.startMinute)} · ${o.durationMin} min`;
}

/** "Bruno · Sala 2", "Parque Ibirapuera", "Online". */
export function occurrencePlaceLabel(
  o: Pick<AgendaOccurrence, 'hostName' | 'room' | 'location' | 'online'>,
): string {
  const onde = o.online ? 'Online' : (o.room ?? o.location);
  return [o.hostName, onde].filter(Boolean).join(' · ');
}

/**
 * O horário no fuso do aparelho, quando difere do da comunidade (decisão da
 * issue: a agenda fala no fuso da comunidade, e o do aparelho vem na segunda
 * linha). Nulo quando é igual.
 */
export function deviceTimeHint(
  startsAt: string,
  communityTz: string,
  deviceTz?: string,
): string | null {
  const tz = deviceTz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!tz || tz === communityTz) return null;
  const fmt = (zone: string) =>
    new Intl.DateTimeFormat('pt-BR', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(startsAt));
  const local = fmt(tz);
  if (local === fmt(communityTz)) return null;
  return `${local} no seu horário`;
}

/**
 * "N vão" do membro (Cm-24, Cm-24g): com 5 ou mais, o número; abaixo, só o
 * convite, sem número nem fotos.
 */
export function goingLabel(going: AgendaGoing, interested: boolean): string {
  if (going.count !== null) return `${going.count} vão`;
  return interested ? 'Você vai' : 'Seja um dos primeiros';
}

/** "N vão" da equipe (Pn-39b, Pn-M5): abaixo de 5, "menos de 5". Nunca quem. */
export function teamGoingLabel(going: number | null): string {
  return going === null ? 'menos de 5' : `${going} vão`;
}

/** A confirmação do cancelamento (Pn-39c, Pn-M5): quantos recebem o aviso. */
export function cancelConfirmCopy(going: number | null, kind: OccurrenceKind): string {
  const o = kind === 'class' ? 'nesta aula' : 'neste evento';
  return going === null
    ? `Avisamos por push quem marcou Vou ${o} (menos de 5 pessoas).`
    : `Avisamos por push as ${going} pessoas que marcaram Vou ${o}.`;
}

/** 540 → "9h"; 450 → "7h30" (Pn-39, Cm-23). */
export function formatHourShort(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/** "sáb, 15 nov · 9h – 10h" (Cm-24). */
export function occurrenceWhenLabel(
  o: Pick<AgendaOccurrence, 'date' | 'startMinute' | 'durationMin'>,
): string {
  const fim = (o.startMinute + o.durationMin) % 1440;
  return `${shortDateLabel(o.date)} · ${formatHourShort(o.startMinute)} – ${formatHourShort(fim)}`;
}

/** "15 nov · 9h · Sala 2" (Próximos eventos, Cm-23). */
export function upcomingEventLine(
  o: Pick<AgendaOccurrence, 'date' | 'startMinute' | 'location' | 'room' | 'online'>,
): string {
  const d = Number(o.date.slice(8, 10));
  const m = Number(o.date.slice(5, 7));
  const onde = o.online ? null : (o.location ?? o.room);
  return [`${d} ${MONTHS[m - 1]}`, formatHourShort(o.startMinute), onde]
    .filter(Boolean)
    .join(' · ');
}

/**
 * A cor de cada modalidade na lista (a barrinha da Cm-23), pela ordem do
 * filtro: um tom do design system por modalidade, repetindo depois do quinto.
 */
export const MODALITY_TONES = ['brand', 'water', 'danger', 'steps', 'protein'] as const;
export type ModalityTone = (typeof MODALITY_TONES)[number];
export function modalityTone(modalities: readonly string[], modality: string | null): ModalityTone {
  const i = modality ? modalities.findIndex((m) => m.toLowerCase() === modality.toLowerCase()) : -1;
  return MODALITY_TONES[(i < 0 ? 0 : i) % MODALITY_TONES.length]!;
}

/** O filtro "Eventos" da Cm-23: além das modalidades, só os eventos. */
export const EVENTS_FILTER = 'Eventos';

/** O aviso fixo do detalhe (Cm-24): "Vou" não é reserva. */
export const INTEREST_DISCLAIMER = 'Vou é só interesse. Não reserva vaga.';

/** "Registrar a aula" aparece depois do fim, uma vez por ocorrência (Cm-24e/f). */
export function registerState(
  o: Pick<AgendaOccurrence, 'endsAt' | 'canceled' | 'registeredSessionId'>,
  now: Date = new Date(),
): 'before' | 'can_register' | 'registered' | 'canceled' {
  if (o.registeredSessionId) return 'registered';
  if (o.canceled) return 'canceled';
  return new Date(o.endsAt) <= now ? 'can_register' : 'before';
}

/** "Agenda salva às 08:10 · Pode ter mudado" (Cm-23e). */
export function offlineAgendaLabel(savedAt: string | Date): string {
  const d = new Date(savedAt);
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `Sem conexão. Agenda salva às ${hora}. Pode ter mudado.`;
}

/** O caminho da ocorrência no app e na web (o mesmo do aviso). */
export function agendaHref(groupId: string, occurrenceId?: string): string {
  return `/community/${groupId}/agenda${occurrenceId ? `/${encodeURIComponent(occurrenceId)}` : ''}`;
}

/** O cartão do Hoje (Al-H1b): título, linha e ação. */
export function todayAgendaCopy(item: TodayAgendaItem): {
  eyebrow: string;
  title: string;
  line: string;
  action: 'open' | 'register' | 'view_session';
  actionLabel: string;
} {
  const o = item.occurrence;
  const base = `${formatMinute(o.startMinute)} · ${item.groupName}`;
  const title = `${o.title} · ${formatHourShort(o.startMinute)}`;
  switch (item.state) {
    case 'soon':
      return {
        eyebrow: 'Hoje na agenda',
        title,
        line: `${item.groupName} · você marcou Vou`,
        action: 'open',
        actionLabel: 'Ver',
      };
    case 'live':
      return {
        eyebrow: 'Acontecendo agora',
        title: o.title,
        line: base,
        action: 'open',
        actionLabel: 'Ver',
      };
    case 'to_register':
      return {
        eyebrow: 'Você marcou Vou. Foi?',
        title,
        line: `Registrar a aula · ${o.durationMin} min`,
        action: 'register',
        actionLabel: 'Registrar a aula',
      };
    case 'registered':
      return {
        eyebrow: 'Aula registrada',
        title: o.title,
        line: `Aula registrada · ${o.durationMin} min`,
        action: 'view_session',
        actionLabel: 'Ver',
      };
  }
}

// ---------------------------------------------------------------- calendário (.ics)

const icsDate = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/**
 * "Adicionar ao calendário" (Cm-24): um `.ics` de um evento só, em UTC (o
 * calendário converte para o fuso de quem abre). Sem dado de ninguém além da
 * aula: título, horário, local e o link do Fatia.
 */
export function buildIcs(o: AgendaOccurrenceDetail, link: string, now: Date = new Date()): string {
  const onde = o.online ? 'Online' : (o.location ?? o.room ?? '');
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Fatia//Agenda da comunidade//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${o.id}@fat.ia.br`,
    `DTSTAMP:${icsDate(now.toISOString())}`,
    `DTSTART:${icsDate(o.startsAt)}`,
    `DTEND:${icsDate(o.endsAt)}`,
    `SUMMARY:${icsText(`${o.title} · ${o.groupName}`)}`,
    ...(onde ? [`LOCATION:${icsText(onde)}`] : []),
    `DESCRIPTION:${icsText([o.description, link].filter(Boolean).join('\n\n'))}`,
    `URL:${link}`,
    ...(o.canceled ? ['STATUS:CANCELLED'] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return linhas.join('\r\n') + '\r\n';
}

/** O nome do arquivo `.ics`: só letras, números e hífen. */
export function icsFileName(o: Pick<AgendaOccurrence, 'title' | 'date'>): string {
  const slug = o.title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'aula'}-${o.date}.ics`;
}

/** O link do mapa (Cm-24): busca o local no mapa do aparelho, fora do Fatia. */
export function mapHref(location: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
}

// ---------------------------------------------------------------- painel: mês e semana

/** As semanas (segunda a domingo) que cobrem o mês `YYYY-MM` (Pn-39). */
export function agendaMonthGrid(ym: string): string[][] {
  const first = `${ym}-01`;
  const start = addDays(first, 1 - isoWeekdayOf(first));
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const end = addDays(last, 7 - isoWeekdayOf(last));
  const semanas: string[][] = [];
  for (let d = start; d <= end; d = addDays(d, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
  }
  return semanas;
}

/** A semana (segunda a domingo) que contém `ymd` (Pn-39b). */
export function weekOf(ymd: string): string[] {
  const start = addDays(ymd, 1 - isoWeekdayOf(ymd));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** O mês seguinte ou anterior de `YYYY-MM`. */
export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

/** "seg, qua e sex · 19:00". */
export function classScheduleLabel(c: Pick<AgendaClass, 'weekdays' | 'startMinute'>): string {
  const dias = c.weekdays.map((d) => WEEKDAYS[d - 1]!.short);
  const lista = dias.length > 1 ? `${dias.slice(0, -1).join(', ')} e ${dias.at(-1)}` : dias[0];
  return `${lista} · ${formatMinute(c.startMinute)}`;
}

export const AGENDA_STATUS_LABEL: Record<AgendaStatus, string> = {
  DRAFT: 'Rascunho',
  PUBLISHED: 'Publicado',
  CANCELED: 'Cancelado',
};
