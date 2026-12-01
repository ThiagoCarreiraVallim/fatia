import { addDaysIso, dayBoundsInTz } from '../../progress/helpers/date-tz';
import { localClock } from '../../notifications/reminders/reminder-rules';
import { MIN_CELL } from '../../insights/aggregation.service';

/**
 * Regras puras da agenda da comunidade (#397, ADR 042): a chave de cada
 * ocorrência, a expansão das aulas fixas em dias, o fuso da comunidade e a
 * regra dos 5 do "N vão". Sem Prisma e sem Nest.
 */

/** Abaixo disto, nem número nem fotos (Cm-24g): ninguém é apontado. */
export const AGENDA_MIN_GOING = MIN_CELL;
/** O maior período que uma listagem devolve, em dias (o mês do painel com folga). */
export const AGENDA_MAX_RANGE_DAYS = 62;
/** O lembrete sai 1 h antes do começo (Cm-24b). */
export const REMINDER_LEAD_MS = 60 * 60_000;
/** "Registrar a aula" vale até 7 dias depois do fim: depois disso é registro à mão. */
export const REGISTER_WINDOW_MS = 7 * 24 * 60 * 60_000;

export const TITLE_MAX = 80;
export const MODALITY_MAX = 40;
export const NAME_MAX = 60;
export const ROOM_MAX = 60;
export const LOCATION_MAX = 200;
export const DESCRIPTION_MAX = 1000;
export const REASON_MAX = 200;
export const URL_MAX = 500;
export const DURATION_MIN = 5;
export const CLASS_DURATION_MAX = 720;
export const EVENT_DURATION_MAX = 1440;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const DATE = '\\d{4}-\\d{2}-\\d{2}';
const CLASS_KEY = new RegExp(`^c\\.(${UUID})\\.(${DATE})$`, 'i');
const EVENT_KEY = new RegExp(`^e\\.(${UUID})$`, 'i');
const YMD = new RegExp(`^${DATE}$`);

export type OccurrenceRef =
  { kind: 'class'; classId: string; date: string } | { kind: 'event'; eventId: string };

/** `c.<classId>.<YYYY-MM-DD>` para a aula fixa, `e.<eventId>` para o evento. */
export function occurrenceKey(ref: OccurrenceRef): string {
  return ref.kind === 'class' ? `c.${ref.classId}.${ref.date}` : `e.${ref.eventId}`;
}

/** Lê a chave da URL. Nulo = formato errado (a rota responde 400). */
export function parseOccurrenceKey(key: string): OccurrenceRef | null {
  const c = CLASS_KEY.exec(key);
  if (c && isYmd(c[2]!)) return { kind: 'class', classId: c[1]!.toLowerCase(), date: c[2]! };
  const e = EVENT_KEY.exec(key);
  if (e) return { kind: 'event', eventId: e[1]!.toLowerCase() };
  return null;
}

/** Data `YYYY-MM-DD` que existe no calendário (sem 31 de fevereiro). */
export function isYmd(value: string): boolean {
  if (!YMD.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Dia da semana ISO (1 = segunda … 7 = domingo) de uma data local. */
export function isoWeekday(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

/**
 * O instante do minuto `minute` do dia `ymd` no fuso `timezone`. No dia da
 * troca de horário de verão, a meia-noite e o horário pedido têm offsets
 * diferentes: uma correção pelo relógio de parede basta.
 */
export function localInstant(ymd: string, minute: number, timezone: string): Date {
  const guess = new Date(dayBoundsInTz(ymd, timezone).start.getTime() + minute * 60_000);
  const clock = localClock(guess, timezone);
  const got =
    clock.date === ymd
      ? clock.minute
      : clock.date < ymd
        ? clock.minute - 1440
        : clock.minute + 1440;
  const drift = got - minute;
  return drift === 0 ? guess : new Date(guess.getTime() - drift * 60_000);
}

/** Os dias de `from` a `to`, inclusive. */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDaysIso(d, 1)) out.push(d);
  return out;
}

export interface ClassRule {
  id: string;
  weekdays: number[];
  startMinute: number;
  durationMin: number;
  hostName: string | null;
  room: string | null;
  activeFrom: string;
  activeUntil: string | null;
}

export interface ClassException {
  date: string;
  canceled: boolean;
  reason: string | null;
  startMinute: number | null;
  durationMin: number | null;
  hostName: string | null;
  room: string | null;
}

/** Uma ocorrência de aula fixa já com a exceção do dia aplicada. */
export interface ClassOccurrence {
  date: string;
  startMinute: number;
  durationMin: number;
  hostName: string | null;
  room: string | null;
  canceled: boolean;
  reason: string | null;
  /** "Editar esta" mexeu no horário, na duração, no professor ou na sala. */
  edited: boolean;
}

/** A aula acontece neste dia (dia da semana e período ativo), antes das exceções? */
export function classRunsOn(rule: ClassRule, date: string): boolean {
  if (date < rule.activeFrom) return false;
  if (rule.activeUntil && date > rule.activeUntil) return false;
  return rule.weekdays.includes(isoWeekday(date));
}

/** A ocorrência de um dia, com a exceção aplicada. Nulo = a aula não acontece nesse dia. */
export function classOccurrenceOn(
  rule: ClassRule,
  date: string,
  exception?: ClassException | null,
): ClassOccurrence | null {
  if (!classRunsOn(rule, date)) return null;
  const ex = exception && exception.date === date ? exception : null;
  return {
    date,
    startMinute: ex?.startMinute ?? rule.startMinute,
    durationMin: ex?.durationMin ?? rule.durationMin,
    hostName: ex?.hostName ?? rule.hostName,
    room: ex?.room ?? rule.room,
    canceled: ex?.canceled ?? false,
    reason: ex?.canceled ? ex.reason : null,
    edited: Boolean(
      ex && (ex.startMinute !== null || ex.durationMin !== null || ex.hostName || ex.room),
    ),
  };
}

/** As ocorrências de uma aula de `from` a `to` (datas locais, inclusive). */
export function expandClass(
  rule: ClassRule,
  exceptions: readonly ClassException[],
  from: string,
  to: string,
): ClassOccurrence[] {
  const porDia = new Map(exceptions.map((e) => [e.date, e]));
  const inicio = from < rule.activeFrom ? rule.activeFrom : from;
  const fim = rule.activeUntil && rule.activeUntil < to ? rule.activeUntil : to;
  if (inicio > fim) return [];
  return daysBetween(inicio, fim)
    .map((d) => classOccurrenceOn(rule, d, porDia.get(d)))
    .filter((o): o is ClassOccurrence => o !== null);
}

/**
 * "N vão" (Cm-24, Cm-24g, Pn-39b): só com 5 ou mais interessados aparece o
 * número; as fotos, só de quem ligou "Mostrar minha foto" e também só com 5 ou
 * mais. Abaixo disso, nem número nem fotos: a resposta não traz nada.
 */
export function goingView<T>(
  count: number,
  photos: readonly T[],
): { count: number | null; avatars: T[] } {
  if (count < AGENDA_MIN_GOING) return { count: null, avatars: [] };
  return { count, avatars: photos.slice(0, 8) };
}

/** Texto de "Hoje às 19:00" ou "Sáb, 14 dez · 09:00", no fuso da comunidade. */
export function whenLabel(startsAt: Date, timezone: string, now: Date): string {
  const hora = new Intl.DateTimeFormat('pt-BR', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(startsAt);
  const dia = localClock(startsAt, timezone).date;
  const hoje = localClock(now, timezone).date;
  if (dia === hoje) return `hoje às ${hora}`;
  if (dia === addDaysIso(hoje, 1)) return `amanhã às ${hora}`;
  const data = new Intl.DateTimeFormat('pt-BR', {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(startsAt)
    .replace(/\./g, '');
  return `${data} às ${hora}`;
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_BUT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f]/g;

/** Limpa texto de uma linha: sem controle C0, espaços comprimidos, nulo se vazio. */
export function cleanLine(raw: string | null | undefined, max: number): string | null {
  if (raw == null) return null;
  const v = raw.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim();
  if (!v) return null;
  return v.slice(0, max);
}

/** Texto de várias linhas: normaliza `\r\n`, tira controle (menos a quebra), nulo se vazio. */
export function cleanText(raw: string | null | undefined, max: number): string | null {
  if (raw == null) return null;
  const v = raw.replace(/\r\n?/g, '\n').replace(CONTROL_BUT_NEWLINE, '').trim();
  if (!v) return null;
  return v.slice(0, max);
}

/** Só `https://` (ou `http://localhost` em dev não importa aqui): link que abre fora do Fatia. */
export function cleanUrl(raw: string | null | undefined): string | null | 'invalid' {
  const v = raw?.trim();
  if (!v) return null;
  if (v.length > URL_MAX) return 'invalid';
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:') return 'invalid';
    return u.toString();
  } catch {
    return 'invalid';
  }
}
