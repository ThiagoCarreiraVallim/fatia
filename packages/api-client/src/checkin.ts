import { ApiError, apiFetch } from './http';

/**
 * Check-in por QR (#390, Al-S5 e Pn-20). O QR da recepção leva um link
 * `/checkin/<groupId>?t=<token>`: a câmera do app lê, e a do celular abre a web
 * (PWA) com login. O token vale 30 s.
 */

export type GymVisitSource = 'QR' | 'MANUAL';

export interface CheckinQr {
  token: string;
  url: string;
  expiresAt: string;
  ttlSeconds: number;
}

export interface CheckinResult {
  visitId: string;
  community: { id: string; name: string };
  at: string;
  time: string;
  nthInMonth: number;
  alreadyRegistered: boolean;
  source: GymVisitSource;
}

export interface ReceptionVisit {
  visitId: string;
  membershipId: string | null;
  name: string;
  avatarUrl: string | null;
  at: string;
  time: string;
  nthInMonth: number;
  source: GymVisitSource;
  registeredBy: string | null;
}

export interface ReceptionView {
  community: { id: string; name: string; timezone: string };
  today: number;
  month: number;
  perActiveMember: number | null;
  presentEstimate: number;
  byHour: { hour: number; count: number }[];
  peakHour: number | null;
  last: ReceptionVisit[];
}

export interface MyVisit {
  id: string;
  community: { id: string; name: string };
  at: string;
  date: string;
  time: string;
  source: GymVisitSource;
}

/** A tela pede um QR novo antes de o atual vencer, para a leitura no fim não falhar. */
export const CHECKIN_REFRESH_SECONDS = 25;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lê o conteúdo do QR: o link do check-in, em qualquer origem (a da produção,
 * a de teste). Nulo para qualquer outra coisa (QR de cardápio, de Wi-Fi).
 */
export function parseCheckinQr(raw: string): { groupId: string; token: string } | null {
  const text = raw.trim();
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const m = /^\/checkin\/([^/]+)\/?$/.exec(url.pathname);
  const token = url.searchParams.get('t');
  if (!m || !token || !UUID.test(m[1]!)) return null;
  return { groupId: m[1]!.toLowerCase(), token };
}

/** "9ª visita no mês" (Al-S5), "primeira visita" (Pn-20). */
export function nthVisitLabel(n: number, opts: { short?: boolean } = {}): string {
  if (n <= 1) return opts.short ? 'primeira visita' : '1ª no mês';
  return opts.short ? `${n}ª visita no mês` : `${n}ª no mês`;
}

/** "Visita registrada, Academia Demo · 18:04 · 9ª no mês". */
export function checkinResultLine(r: CheckinResult): string {
  return `${r.community.name} · ${r.time} · ${nthVisitLabel(r.nthInMonth)}`;
}

/** O aviso do Al-S5: a visita é registro da academia (ADR 052). */
export const CHECKIN_VISIBILITY_NOTE =
  'A visita é registro da academia: a equipe vê o dia e a hora, mesmo sem você compartilhar dados. Treino, corpo e alimentação continuam só com o que você libera.';

export const INVALID_QR_MESSAGE =
  'Este QR venceu ou não é desta academia. Leia o QR da recepção de novo.';

/** As horas do gráfico "Por hora · hoje" (Pn-20): 6h a 22h, mais as de fora com visita. */
export function receptionHours(
  byHour: ReceptionView['byHour'],
): { hour: number; label: string; count: number; peak: boolean }[] {
  // De 6h a 22h, e qualquer hora fora disso que teve visita (a academia 24 h).
  const window = byHour.filter((h) => (h.hour >= 6 && h.hour <= 22) || h.count > 0);
  const max = Math.max(0, ...window.map((h) => h.count));
  return window.map((h) => ({
    hour: h.hour,
    label: `${h.hour}h`,
    count: h.count,
    peak: max > 0 && h.count === max,
  }));
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

export const checkinApi = {
  /** A leitura do QR pelo membro. */
  checkin: (groupId: string, token: string) =>
    apiFetch<CheckinResult>(`/api/groups/${groupId}/checkin`, json('POST', { token })),
  mine: () => apiFetch<MyVisit[]>('/api/visits'),
  // Recepção
  qr: (groupId: string) => apiFetch<CheckinQr>(`/api/groups/${groupId}/checkin/qr`),
  reception: (groupId: string) =>
    apiFetch<ReceptionView>(`/api/groups/${groupId}/checkin/reception`),
  manual: (groupId: string, membershipId: string) =>
    apiFetch<CheckinResult>(
      `/api/groups/${groupId}/checkin/manual`,
      json('POST', { membershipId }),
    ),
};

// ------------------------------------------------ fluxo da leitura (web e app)

/**
 * O check-in por QR no app (#390, Al-S5), sem React: a câmera entrega o texto
 * lido e o fluxo decide. QR que não é do Fatia (cardápio, Wi-Fi) avisa e a
 * leitura continua; o do Fatia vai à API uma vez só, e a câmera para de ler
 * até a resposta.
 */

export const FOREIGN_QR_NOTICE = 'Este QR não é do Fatia. Aponte para o QR da recepção.';

export type CheckinState =
  | { step: 'scanning'; notice: string | null }
  | { step: 'sending'; groupId: string; token: string }
  | { step: 'done'; result: CheckinResult }
  | { step: 'failed'; message: string };

export type CheckinEvent =
  | { type: 'scanned'; raw: string }
  | { type: 'succeeded'; result: CheckinResult }
  | { type: 'failed'; error: unknown }
  | { type: 'rescan' };

export const CHECKIN_SCANNING: CheckinState = { step: 'scanning', notice: null };

export function checkinReducer(s: CheckinState, e: CheckinEvent): CheckinState {
  switch (e.type) {
    case 'scanned': {
      if (s.step !== 'scanning') return s;
      const qr = parseCheckinQr(e.raw);
      if (!qr) {
        // A câmera dispara a cada quadro: o mesmo aviso não re-renderiza a tela.
        return s.notice === FOREIGN_QR_NOTICE ? s : { step: 'scanning', notice: FOREIGN_QR_NOTICE };
      }
      return { step: 'sending', groupId: qr.groupId, token: qr.token };
    }
    case 'succeeded':
      return s.step === 'sending' ? { step: 'done', result: e.result } : s;
    case 'failed':
      return s.step === 'sending' ? { step: 'failed', message: checkinErrorMessage(e.error) } : s;
    case 'rescan':
      return CHECKIN_SCANNING;
  }
}

/** O texto do erro: 400 é o QR vencido ou de outra academia (a API não diz qual). */
export function checkinErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400) return INVALID_QR_MESSAGE;
    if (error.status === 404) return 'Você não é membro ativo desta academia no Fatia.';
    if (error.status === 429) return 'Muitas leituras seguidas. Espere um minuto e tente de novo.';
  }
  return 'Não deu para registrar a visita agora. Tente de novo.';
}

export function checkinResultTitle(r: Pick<CheckinResult, 'alreadyRegistered'>): string {
  return r.alreadyRegistered ? 'Você já registrou a visita de hoje' : 'Visita registrada';
}

/**
 * O QR aberto pela câmera do celular, fora do app (`/checkin/<id>?t=<token>`):
 * a mesma validação do QR lido aqui dentro.
 */
export function checkinFromLink(params: {
  id?: string | string[];
  t?: string | string[];
}): { groupId: string; token: string } | null {
  const { id, t } = params;
  if (typeof id !== 'string' || typeof t !== 'string') return null;
  return parseCheckinQr(
    `https://fatia.invalid/checkin/${encodeURIComponent(id)}?t=${encodeURIComponent(t)}`,
  );
}
