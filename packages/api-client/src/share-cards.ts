import type { TodaySummary } from './progress';
import type { WeekSummary } from './week';
import { weekActiveLine, weekRangeLabel, weekdayLetter } from './week';
import type { WorkoutSessionSummary } from './workout';
import { muscleGroupLabel } from './workout-cards';
import { feelingOf } from './workout-session-copy';

/**
 * Cards para o Instagram (#392, pranchas Al-IG1 a Al-IG5 e Al-S6). O card é um
 * SVG montado aqui, igual na web e no app: a web desenha num canvas e o app
 * exporta pelo `react-native-svg`, os dois em 1080×1920 e no aparelho. Nada
 * vai ao servidor e nada fica guardado.
 *
 * Privacidade: peso e medidas só entram com `showBody` ligado (padrão
 * desligado), o card nunca compara a pessoa com outra e não leva foto.
 */

export type ShareCardKind = 'week' | 'week_workout' | 'week_nutrition' | 'day' | 'workout';

/** Os 5 modelos, na ordem da Al-S6 (`t0` a `t4`). */
export const SHARE_CARDS: readonly { kind: ShareCardKind; name: string; sub: string }[] = [
  { kind: 'week', name: 'Semana completa', sub: 'treino, nutrição, corpo e sequência' },
  { kind: 'week_workout', name: 'Semana de treino', sub: 'treinos por dia, tempo e recordes' },
  { kind: 'week_nutrition', name: 'Semana de nutrição', sub: 'dias na faixa, proteína e água' },
  { kind: 'day', name: 'Meu dia', sub: 'calorias, macros, treino e metas de hoje' },
  { kind: 'workout', name: 'Treino concluído', sub: 'o último treino, com recordes' },
];

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1920;

export function isShareCardKind(v: unknown): v is ShareCardKind {
  return SHARE_CARDS.some((c) => c.kind === v);
}

/** A rota da tela "Criar card", aberta no card de onde veio. */
export function shareCardHref(
  kind: ShareCardKind,
  opts: { session?: string; date?: string } = {},
): string {
  const qs = new URLSearchParams({ card: kind });
  if (opts.session) qs.set('session', opts.session);
  if (opts.date) qs.set('date', opts.date);
  return `/share?${qs.toString()}`;
}

/** Os modelos que já têm dado: o do treino só com uma sessão concluída. */
export function availableShareCards(input: { hasWorkout: boolean }): ShareCardKind[] {
  return SHARE_CARDS.map((c) => c.kind).filter((k) => k !== 'workout' || input.hasWorkout);
}

/** Anterior e próximo, dando a volta, como as setas da Al-S6. */
export function stepShareCard(
  kinds: readonly ShareCardKind[],
  current: ShareCardKind,
  dir: 1 | -1,
): ShareCardKind {
  const i = Math.max(0, kinds.indexOf(current));
  return kinds[(i + dir + kinds.length) % kinds.length]!;
}

/** O texto da chave "Mostrar peso e medidas" (Al-S6). */
export function bodyToggleCaption(
  kind: ShareCardKind,
  showBody: boolean,
  week: Pick<WeekSummary, 'weight'> | null,
): string {
  if (kind !== 'week') return 'este card não leva peso nem medidas';
  if (!showBody) return 'o card esconde peso e medidas';
  const delta = week?.weight.deltaKg;
  return delta == null ? 'sem peso registrado na semana' : `aparece “${kgDelta(delta)}” no card`;
}

export type ShareNameChoice = 'none' | 'nickname' | 'name';

/** O nome no card (apelido ou nome, escolha da pessoa). Sem nome, nada. */
export function shareSignature(
  choice: ShareNameChoice,
  me: { name: string | null; nickname: string | null } | null,
): string | null {
  if (!me || choice === 'none') return null;
  const v = (choice === 'nickname' ? me.nickname : me.name)?.trim();
  return v ? v : null;
}

// ---------------------------------------------------------------------------
// Números

function thousands(n: number): string {
  return String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function cardInt(n: number): string {
  return `${n < 0 ? '−' : ''}${thousands(n)}`;
}

function oneDecimal(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1).replace('.', ',').replace(',0', '');
}

/** "8,1 t" acima de uma tonelada; "650 kg" abaixo. */
export function cardVolume(kg: number): string {
  if (kg <= 0) return '—';
  return kg >= 1000 ? `${oneDecimal(kg / 1000)} t` : `${thousands(kg)} kg`;
}

/** "2,6 L". */
export function cardLiters(ml: number): string {
  return `${oneDecimal(ml / 1000)} L`;
}

/** "3h33", "50 min". */
export function cardDuration(seconds: number): string {
  const min = Math.round(seconds / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

/** "−0,6 kg", "+1,2 kg". */
export function kgDelta(kg: number): string {
  if (Math.abs(kg) < 0.05) return '0 kg';
  return `${kg < 0 ? '−' : '+'}${oneDecimal(Math.abs(kg))} kg`;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "Qua, 4 nov" a partir de YYYY-MM-DD. */
export function cardDayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay();
  return `${WEEKDAYS[dow]}, ${d} ${MONTHS[m! - 1]}`;
}

/** "Seg, 2 nov · 18:54", no relógio do aparelho. */
export function cardDateTime(iso: string): string {
  const t = new Date(iso);
  const hh = String(t.getHours()).padStart(2, '0');
  const mm = String(t.getMinutes()).padStart(2, '0');
  return `${WEEKDAYS[t.getDay()]}, ${t.getDate()} ${MONTHS[t.getMonth()]} · ${hh}:${mm}`;
}

// ---------------------------------------------------------------------------
// Os dados de cada card

export interface ShareCardData {
  today?: TodaySummary | null;
  /** A semana do dia do card: o treino do dia sai das sessões dela. */
  week?: WeekSummary | null;
  /**
   * A semana de hoje, quando a tela veio de outra semana (`?date=`): o "Meu dia"
   * é sempre de hoje e lê o treino do dia daqui (review #510).
   */
  todayWeek?: WeekSummary | null;
  workout?: WorkoutSessionSummary | null;
  /** Recordes batidos na semana (`GET /workout/records`, `achievedAt`). */
  weekRecords?: number;
}

export interface ShareCardOptions {
  showBody: boolean;
  signature: string | null;
}

/** Recordes que ainda valem e foram batidos dentro da semana. */
export function recordsInWeek(
  records: readonly { achievedAt: string | null }[],
  week: Pick<WeekSummary, 'weekStart' | 'weekEnd'>,
): number {
  return records.filter((r) => {
    const d = r.achievedAt?.slice(0, 10);
    return d != null && d >= week.weekStart && d <= week.weekEnd;
  }).length;
}

// ---------------------------------------------------------------------------
// SVG

/**
 * As fontes do card. Na web, Sora e Manrope com o peso no atributo e as fontes
 * embutidas em `fontFaceCss`; no app, uma família por peso (`Sora_700Bold`),
 * as que o `expo-font` carregou.
 */
export interface ShareCardFonts {
  display: string;
  body: Record<600 | 700 | 800, string>;
  /** Escreve `font-weight` (web). No app o peso já vem na família. */
  weights: boolean;
  fontFaceCss?: string;
}

const C = {
  lime: '#2ce500',
  ink: '#0b1a05',
  tx: '#e5e2e1',
  tx2: '#baccaf',
  tx3: '#9aa593',
  prot: '#6ea3ff',
  carb: '#2ce500',
  fat: '#ffb4ab',
  water: '#60a5fa',
  steps: '#2dd4bf',
  bad: '#fb7185',
  warn: '#fbbf24',
  foot: 'rgba(229,226,225,.55)',
};

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Largura aproximada do texto, em px: o SVG não quebra nem mede sozinho. */
function approxWidth(text: string, size: number, display: boolean): number {
  return [...text].length * size * (display ? 0.56 : 0.52);
}

/** Corta com "…" até caber em `max` px. */
export function ellipsize(text: string, max: number, size: number, display = false): string {
  if (approxWidth(text, size, display) <= max) return text;
  const chars = [...text];
  while (chars.length > 1 && approxWidth(chars.join('') + '…', size, display) > max) chars.pop();
  return chars.join('').trimEnd() + '…';
}

/** Diminui a fonte até `min` para caber; depois corta. */
function fit(text: string, max: number, size: number, min: number, display = true) {
  let s = size;
  while (s > min && approxWidth(text, s, display) > max) s -= 2;
  return { text: ellipsize(text, max, s, display), size: s };
}

interface TextOpts {
  size: number;
  weight?: 600 | 700 | 800;
  display?: boolean;
  fill?: string;
  anchor?: 'start' | 'end' | 'middle';
  spacing?: number;
  opacity?: number;
  upper?: boolean;
}

class Svg {
  private out: string[] = [];
  constructor(readonly fonts: ShareCardFonts) {}

  raw(s: string) {
    this.out.push(s);
  }

  rect(x: number, y: number, w: number, h: number, r: number, fill: string, extra = '') {
    this.out.push(
      `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(Math.max(0, h))}" rx="${n(r)}" fill="${fill}"${extra}/>`,
    );
  }

  text(x: number, y: number, value: string, o: TextOpts) {
    const weight = o.weight ?? (o.display ? 700 : 700);
    const family = o.display ? this.fonts.display : this.fonts.body[weight];
    const attrs = [
      `x="${n(x)}"`,
      `y="${n(y)}"`,
      `font-family="${family}"`,
      `font-size="${n(o.size)}"`,
      this.fonts.weights ? `font-weight="${weight}"` : '',
      `fill="${o.fill ?? C.tx}"`,
      o.anchor && o.anchor !== 'start' ? `text-anchor="${o.anchor}"` : '',
      o.spacing ? `letter-spacing="${n(o.spacing)}"` : '',
      o.opacity != null ? `fill-opacity="${o.opacity}"` : '',
    ].filter(Boolean);
    const v = o.upper ? value.toLocaleUpperCase('pt-BR') : value;
    this.out.push(`<text ${attrs.join(' ')}>${escapeXml(v)}</text>`);
  }

  /** Rótulo em caixa alta, 11px/800 com espaçamento (a classe `.E`). */
  eyebrow(x: number, y: number, value: string, fill: string, size = 11, opacity?: number) {
    this.text(x, y, value, { size, weight: 800, fill, spacing: size * 0.14, upper: true, opacity });
  }

  toString(bg: string) {
    const style = this.fonts.fontFaceCss ? `<style>${this.fonts.fontFaceCss}</style>` : '';
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" viewBox="0 0 ${W} ${H}">` +
      style +
      bg +
      this.out.join('') +
      '</svg>'
    );
  }
}

const W = 360;
const H = 640;
const PAD = 26;
const INNER = W - PAD * 2;

function n(v: number): string {
  return String(Math.round(v * 10) / 10);
}

function darkBg(a: { x: number; y: number; color: string; o: number }, b: typeof a): string {
  return (
    `<defs>` +
    `<radialGradient id="g1" gradientUnits="userSpaceOnUse" cx="${a.x}" cy="${a.y}" r="330"><stop offset="0" stop-color="${a.color}" stop-opacity="${a.o}"/><stop offset="0.6" stop-color="${a.color}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="g2" gradientUnits="userSpaceOnUse" cx="${b.x}" cy="${b.y}" r="300"><stop offset="0" stop-color="${b.color}" stop-opacity="${b.o}"/><stop offset="0.6" stop-color="${b.color}" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    `<rect width="${W}" height="${H}" fill="#0b0b0b"/>` +
    `<rect width="${W}" height="${H}" fill="url(#g1)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#g2)"/>`
  );
}

const BG_GREEN = darkBg(
  { x: 306, y: 0, color: C.lime, o: 0.28 },
  { x: 0, y: 640, color: C.prot, o: 0.16 },
);
const BG_BLUE = darkBg(
  { x: 0, y: 0, color: C.prot, o: 0.22 },
  { x: 360, y: 640, color: C.lime, o: 0.2 },
);
const BG_LIME =
  `<defs><radialGradient id="g1" gradientUnits="userSpaceOnUse" cx="360" cy="0" r="320"><stop offset="0" stop-color="#7dff52"/><stop offset="0.6" stop-color="#7dff52" stop-opacity="0"/></radialGradient></defs>` +
  `<rect width="${W}" height="${H}" fill="${C.lime}"/><rect width="${W}" height="${H}" fill="url(#g1)"/>`;

/** Logotipo, data e o nome (se a pessoa escolheu) no topo. */
function header(svg: Svg, right: string, signature: string | null, onLime = false) {
  const ink = onLime ? C.ink : C.lime;
  svg.raw(
    `<rect x="${PAD}" y="32" width="18" height="18" rx="5" fill="${ink}" transform="rotate(-12 ${PAD + 9} 41)"/>`,
  );
  svg.text(PAD + 24, 47, 'fatia', {
    size: 18,
    display: true,
    fill: onLime ? C.ink : C.tx,
    spacing: -0.5,
  });
  const sub = onLime ? 'rgba(11,26,5,.7)' : C.tx2;
  svg.text(W - PAD, 46, right, { size: 12, fill: sub, anchor: 'end' });
  if (signature) {
    svg.text(W - PAD, 62, ellipsize(signature, 150, 12), {
      size: 12,
      weight: 800,
      fill: onLime ? C.ink : C.tx,
      anchor: 'end',
    });
  }
}

/** A marca do Fatia no pé de todo card. */
function footer(svg: Svg, onLime = false) {
  const fill = onLime ? 'rgba(11,26,5,.65)' : C.foot;
  const weight = onLime ? 800 : 700;
  svg.text(PAD, H - 28, 'fat.ia.br', { size: 11, weight, fill });
  svg.text(W - PAD, H - 28, 'feito no Fatia', { size: 11, weight, fill, anchor: 'end' });
}

function statBoxes(
  svg: Svg,
  y: number,
  items: { value: string; label: string; color?: string }[],
  o: { size?: number; onLime?: boolean } = {},
) {
  const gap = 8;
  const w = (INNER - gap * (items.length - 1)) / items.length;
  items.forEach((it, i) => {
    const x = PAD + i * (w + gap);
    svg.rect(x, y, w, 62, 16, o.onLime ? 'rgba(11,26,5,.1)' : 'rgba(255,255,255,.05)');
    const v = fit(it.value, w - 24, o.size ?? 24, 14);
    svg.text(x + 12, y + 32, v.text, {
      size: v.size,
      display: true,
      fill: o.onLime ? C.ink : (it.color ?? C.tx),
    });
    svg.text(x + 12, y + 50, ellipsize(it.label, w - 24, 11), {
      size: 11,
      weight: o.onLime ? 800 : 700,
      fill: o.onLime ? C.ink : C.tx2,
      opacity: o.onLime ? 0.65 : undefined,
    });
  });
}

// ---- IG1: Meu dia ----------------------------------------------------------

function dayCard(svg: Svg, data: ShareCardData) {
  const t = data.today!;
  const g = t.nutrition.goals;
  const kcal = t.nutrition.consumed.kcal;
  svg.eyebrow(PAD, 86, 'Meu dia', C.lime);
  const big = fit(cardInt(kcal), INNER, 72, 40);
  svg.text(PAD - 2, 155, big.text, { size: big.size, display: true, spacing: -big.size * 0.04 });
  let line = 'kcal no dia';
  if (g) {
    const range = `${cardInt(g.kcalMin)}–${cardInt(g.kcalMax)}`;
    const where = kcal < g.kcalMin ? 'abaixo da' : kcal > g.kcalMax ? 'acima da' : 'dentro da';
    line = `kcal · ${where} faixa de ${range}`;
  }
  svg.text(PAD, 182, line, { size: 14, fill: C.tx2 });

  // Macros.
  svg.rect(PAD, 207, INNER, 137, 20, 'rgba(255,255,255,.05)');
  const macros: [string, number, number | undefined, string][] = [
    ['Proteína', t.nutrition.consumed.proteinG, g?.proteinMaxG, C.prot],
    ['Carboidrato', t.nutrition.consumed.carbsG, g?.carbsMaxG, C.carb],
    ['Gordura', t.nutrition.consumed.fatG, g?.fatMaxG, C.fat],
  ];
  macros.forEach(([label, value, max, color], i) => {
    const y = 237 + i * 38;
    svg.text(PAD + 16, y, label, { size: 12, fill: C.tx2 });
    svg.text(W - PAD - 16, y, `${thousands(value)} g`, { size: 12, anchor: 'end' });
    const bw = INNER - 32;
    svg.rect(PAD + 16, y + 10, bw, 6, 3, 'rgba(255,255,255,.1)');
    const pct = max ? Math.min(1, value / max) : 0;
    if (pct > 0) svg.rect(PAD + 16, y + 10, bw * pct, 6, 3, color);
  });

  // Treino do dia e água/passos.
  const y0 = 360;
  const lw = (INNER - 10) * (1.3 / 2.3);
  const sessions = ((data.todayWeek ?? data.week)?.workouts.sessions ?? []).filter(
    (s) => s.date === t.date,
  );
  if (sessions.length > 0) {
    svg.rect(PAD, y0, lw, 88, 20, C.lime);
    svg.eyebrow(PAD + 16, y0 + 24, 'Treino', C.ink, 11, 0.7);
    const name = sessions
      .map((s) => s.planName ?? (s.cardioOnly ? 'Cardio' : 'Treino'))
      .join(' + ');
    const f = fit(name, lw - 32, 30, 16);
    svg.text(PAD + 16, y0 + 56, f.text, { size: f.size, display: true, fill: C.ink });
    const dur = sessions.reduce((a, s) => a + (s.durationSeconds ?? 0), 0);
    const vol = sessions.reduce((a, s) => a + s.volumeKg, 0);
    const parts = [dur > 0 ? cardDuration(dur) : null, vol > 0 ? cardVolume(vol) : null];
    svg.text(PAD + 16, y0 + 76, parts.filter(Boolean).join(' · ') || 'feito', {
      size: 12,
      fill: C.ink,
      opacity: 0.75,
    });
  } else {
    svg.rect(PAD, y0, lw, 88, 20, 'rgba(255,255,255,.05)');
    svg.eyebrow(PAD + 16, y0 + 24, 'Treino', C.tx2);
    svg.text(PAD + 16, y0 + 56, 'Descanso', { size: 26, display: true, fill: C.tx2 });
  }
  const rx = PAD + lw + 14;
  svg.text(rx, y0 + 26, cardLiters(t.water.todayMl), { size: 24, display: true, fill: C.water });
  svg.text(rx, y0 + 40, 'de água', { size: 11, fill: C.tx2 });
  svg.text(rx, y0 + 70, cardInt(t.steps.today), { size: 24, display: true, fill: C.steps });
  svg.text(rx, y0 + 84, 'passos', { size: 11, fill: C.tx2 });

  // Metas do dia.
  const goals = t.dailyGoals;
  if (goals.total > 0) {
    svg.eyebrow(PAD, 485, `Metas do dia · ${goals.met} de ${goals.total}`, C.tx2);
    let x = PAD;
    let y = 497;
    for (const item of goals.items.slice(0, 8)) {
      const label = ellipsize(item.label, 120, 12);
      const w = 20 + (item.met ? 12 : 0) + approxWidth(label, 12, false);
      if (x + w > W - PAD) {
        x = PAD;
        y += 34;
        if (y > 560) break;
      }
      svg.rect(x, y, w, 28, 14, item.met ? 'rgba(44,229,0,.16)' : 'rgba(255,255,255,.06)');
      svg.text(x + 10, y + 18, `${item.met ? '✓ ' : ''}${label}`, {
        size: 12,
        fill: item.met ? C.lime : C.tx2,
      });
      x += w + 6;
    }
  }
}

// ---- IG2: Treino concluído ---------------------------------------------------

function workoutCard(svg: Svg, data: ShareCardData) {
  const s = data.workout!;
  const ink = C.ink;
  svg.eyebrow(PAD, 96, 'Treino feito', ink, 11, 0.65);
  const title = s.planName ?? (s.circuit ? 'Circuito' : 'Treino');
  // Nome curto em uma linha grande; nome longo em até duas linhas menores.
  const lines = titleLines(title);
  lines.lines.forEach((line, i) => {
    svg.text(PAD - 3, 96 + lines.size * 0.86 + i * lines.size * 0.95, line, {
      size: lines.size,
      display: true,
      fill: ink,
      spacing: -lines.size * 0.04,
    });
  });
  let y = lines.lines.length > 1 ? 120 + lines.size * 1.95 : 196;
  const minutes = s.durationMinutes ?? 0;
  statBoxes(
    svg,
    y,
    [
      { value: `${minutes}′`, label: 'duração' },
      { value: cardVolume(s.volumeKg), label: 'volume' },
      { value: String(s.sets), label: 'séries' },
    ],
    { size: 28, onLime: true },
  );
  y += 78;

  const records = s.records.slice(0, 3);
  if (records.length > 0) {
    const h = 44 + records.length * 26;
    svg.rect(PAD, y, INNER, h, 20, ink);
    const n = s.records.length;
    svg.eyebrow(PAD + 16, y + 26, `🏆 ${n} ${n === 1 ? 'recorde novo' : 'recordes novos'}`, C.lime);
    records.forEach((r, i) => {
      const ry = y + 52 + i * 26;
      const value = recordValue(r);
      const vw = approxWidth(value, 14, false);
      svg.text(PAD + 16, ry, ellipsize(r.exerciseName, INNER - 40 - vw, 14), { size: 14 });
      svg.text(W - PAD - 16, ry, value, { size: 14, fill: C.lime, anchor: 'end' });
    });
    y += h + 16;
  }

  const groups = [...s.muscles.groups].sort((a, b) => b.sets - a.sets).slice(0, 4);
  const max = Math.max(1, ...groups.map((g) => g.sets));
  for (const g of groups) {
    if (y > 560) break;
    svg.text(PAD, y + 12, muscleGroupLabel(g.group), { size: 12, weight: 800, fill: ink });
    svg.text(W - PAD, y + 12, `${g.sets} ${g.sets === 1 ? 'série' : 'séries'}`, {
      size: 12,
      weight: 800,
      fill: ink,
      anchor: 'end',
    });
    svg.rect(PAD, y + 18, INNER, 8, 4, 'rgba(11,26,5,.15)');
    svg.rect(PAD, y + 18, INNER * (g.sets / max), 8, 4, ink);
    y += 36;
  }

  const feeling = feelingOf(s.overallFeeling ?? s.feeling);
  if (feeling) {
    svg.text(
      PAD,
      H - 48,
      `como foi: ${feeling.emoji} ${feeling.label.toLocaleLowerCase('pt-BR')}`,
      {
        size: 11,
        weight: 800,
        fill: 'rgba(11,26,5,.65)',
      },
    );
  }
}

/** O título do treino: uma linha até 56px; senão duas, até 34px, e corta. */
export function titleLines(title: string): { lines: string[]; size: number } {
  const one = fit(title, INNER, 96, 56);
  if (one.text === title) return { lines: [title], size: one.size };
  for (let size = 52; size >= 34; size -= 2) {
    const words = title.split(/\s+/);
    let first = '';
    while (words.length && approxWidth(`${first} ${words[0]}`.trim(), size, true) <= INNER) {
      first = `${first} ${words.shift()}`.trim();
    }
    const rest = words.join(' ');
    if (first && approxWidth(rest, size, true) <= INNER) return { lines: [first, rest], size };
    if (size === 34 && first) return { lines: [first, ellipsize(rest, INNER, size, true)], size };
  }
  return { lines: [ellipsize(title, INNER, 34, true)], size: 34 };
}

function recordValue(r: WorkoutSessionSummary['records'][number]): string {
  if (r.weightKg != null) {
    const kg = oneDecimal(r.weightKg);
    return r.reps ? `${kg} kg × ${r.reps}` : `${kg} kg`;
  }
  if (r.distanceMeters != null) return `${oneDecimal(r.distanceMeters / 1000)} km`;
  if (r.durationSeconds != null) return cardDuration(r.durationSeconds);
  return '';
}

// ---- IG3: Semana de treino ---------------------------------------------------

function weekWorkoutCard(svg: Svg, data: ShareCardData) {
  const w = data.week!;
  svg.eyebrow(PAD, 86, 'Minha semana de treino', C.lime);
  const count = String(w.workouts.completed);
  svg.text(PAD - 4, 186, count, { size: 110, display: true, spacing: -4 });
  const cw = approxWidth(count, 110, true) - 4;
  svg.text(PAD + cw + 6, 176, w.workouts.completed === 1 ? 'treino' : 'treinos', {
    size: 30,
    display: true,
    fill: C.tx2,
  });

  const gap = 6;
  const colW = (INNER - gap * 6) / 7;
  const perDay = w.days.map((d) => {
    const ss = w.workouts.sessions.filter((s) => s.date === d.date);
    return {
      date: d.date,
      future: d.future,
      seconds: ss.reduce((a, s) => a + (s.durationSeconds ?? 0), 0),
      cardioOnly: ss.length > 0 && ss.every((s) => s.cardioOnly),
      label: ss[0] ? (ss[0].planName ?? (ss[0].cardioOnly ? 'Cardio' : 'Treino')) : '',
      trained: ss.length > 0,
    };
  });
  const maxSec = Math.max(1, ...perDay.map((d) => d.seconds));
  perDay.forEach((d, i) => {
    const x = PAD + i * (colW + gap);
    const cx = x + colW / 2;
    if (d.label) {
      svg.text(cx, 226, ellipsize(d.label, colW + 4, 10), {
        size: 10,
        weight: 800,
        fill: C.tx2,
        anchor: 'middle',
      });
    }
    svg.rect(x, 234, colW, 150, 10, 'rgba(255,255,255,.06)');
    if (d.trained) {
      const h = Math.max(14, 150 * (d.seconds > 0 ? d.seconds / maxSec : 0.3));
      svg.rect(x, 234 + 150 - h, colW, h, 10, d.cardioOnly ? C.bad : C.lime);
    }
    svg.text(cx, 404, weekdayLetter(d.date), {
      size: 12,
      weight: 800,
      fill: d.trained ? C.tx : C.tx3,
      anchor: 'middle',
    });
  });
  svg.rect(PAD, 424, 10, 10, 3, C.lime);
  svg.text(PAD + 14, 433, 'força e circuito', { size: 11, fill: C.tx2 });
  svg.rect(PAD + 112, 424, 10, 10, 3, C.bad);
  svg.text(PAD + 126, 433, 'só cardio', { size: 11, fill: C.tx2 });

  const seconds = w.workouts.sessions.reduce((a, s) => a + (s.durationSeconds ?? 0), 0);
  const volume = w.workouts.sessions.reduce((a, s) => a + s.volumeKg, 0);
  statBoxes(svg, 456, [
    { value: seconds > 0 ? cardDuration(seconds) : '—', label: 'treinando' },
    { value: cardVolume(volume), label: 'levantadas' },
    { value: String(data.weekRecords ?? 0), label: 'recordes', color: C.lime },
  ]);
}

// ---- IG4: Semana de nutrição ---------------------------------------------

function weekNutritionCard(svg: Svg, data: ShareCardData) {
  const w = data.week!;
  const nu = w.nutrition;
  svg.eyebrow(PAD, 86, 'Minha semana de nutrição', C.prot);
  const on = String(nu.daysOnTrack);
  svg.raw(
    `<text x="${PAD - 3}" y="172" font-family="${svg.fonts.display}" font-size="96"${svg.fonts.weights ? ' font-weight="700"' : ''} fill="${C.tx}" letter-spacing="-3.8">${on}<tspan fill="${C.tx3}">/7</tspan></text>`,
  );
  svg.text(PAD, 206, 'dias dentro da faixa de calorias', { size: 14, fill: C.tx2 });

  const top = 238;
  const hBars = 150;
  const gap = 6;
  const colW = (INNER - gap * 6) / 7;
  const byDay = nu.byDay ?? w.days.map((d) => ({ date: d.date, kcal: 0 }));
  const range = nu.kcalRange ?? null;
  const scale = Math.max(1, ...byDay.map((d) => d.kcal), (range?.max ?? 0) * 1.15);
  byDay.forEach((d, i) => {
    const x = PAD + i * (colW + gap);
    if (d.kcal > 0) {
      const h = Math.max(8, hBars * (d.kcal / scale));
      const inRange = range ? d.kcal >= range.min && d.kcal <= range.max : true;
      svg.rect(x, top + hBars - h, colW, h, 8, inRange ? C.lime : C.warn);
    }
    svg.text(x + colW / 2, top + hBars + 18, weekdayLetter(d.date), {
      size: 12,
      weight: 800,
      fill: C.tx2,
      anchor: 'middle',
    });
  });
  if (range) {
    const yMax = top + hBars - hBars * (range.max / scale);
    const yMin = top + hBars - hBars * (range.min / scale);
    svg.rect(PAD, yMax, INNER, yMin - yMax, 0, 'rgba(255,255,255,.1)');
    const dash = ` stroke="rgba(255,255,255,.6)" stroke-width="1.5" stroke-dasharray="4 3"`;
    svg.raw(`<line x1="${PAD}" x2="${W - PAD}" y1="${n(yMax)}" y2="${n(yMax)}"${dash}/>`);
    svg.raw(`<line x1="${PAD}" x2="${W - PAD}" y1="${n(yMin)}" y2="${n(yMin)}"${dash}/>`);
    svg.text(PAD, yMax - 6, `faixa ${cardInt(range.min)}–${cardInt(range.max)} kcal`, {
      size: 10,
      weight: 800,
      fill: C.tx2,
    });
  }

  statBoxes(
    svg,
    428,
    [
      { value: `${thousands(nu.avgProteinG)} g`, label: 'proteína/dia', color: C.prot },
      { value: cardLiters(w.water?.avgDailyMl ?? 0), label: 'água/dia', color: C.water },
      { value: String(nu.mealsLogged ?? 0), label: 'refeições' },
    ],
    { size: 22 },
  );
  if (nu.topFood) {
    svg.rect(PAD, 506, INNER, 60, 16, 'rgba(255,255,255,.05)');
    svg.text(PAD + 14, 530, 'mais repetido da semana', { size: 11, fill: C.tx2 });
    svg.text(PAD + 14, 549, ellipsize(nu.topFood, INNER - 28, 14), { size: 14, weight: 800 });
  }
}

// ---- IG5: Semana completa ------------------------------------------------

function weekCard(svg: Svg, data: ShareCardData, opts: ShareCardOptions) {
  const w = data.week!;
  svg.eyebrow(PAD, 86, 'Minha semana', C.lime);
  const a = String(w.activeDays);
  svg.raw(
    `<text x="${PAD - 3}" y="182" font-family="${svg.fonts.display}" font-size="104"${svg.fonts.weights ? ' font-weight="700"' : ''} fill="${C.tx}" letter-spacing="-4">${a}<tspan fill="${C.tx3}" font-size="52">/${w.totalDays}</tspan></text>`,
  );
  svg.text(PAD, 210, weekActiveLine(w), { size: 14, fill: C.tx2 });

  const gap = 6;
  const sq = (INNER - gap * 6) / 7;
  w.days.forEach((d, i) => {
    const x = PAD + i * (sq + gap);
    svg.rect(x, 232, sq, sq, 12, d.active ? C.lime : 'rgba(255,255,255,.08)');
    if (d.active) {
      svg.text(x + sq / 2, 232 + sq / 2 + 5, '✓', {
        size: 14,
        weight: 800,
        fill: C.ink,
        anchor: 'middle',
      });
    }
    svg.text(x + sq / 2, 232 + sq + 18, weekdayLetter(d.date), {
      size: 11,
      weight: 800,
      fill: C.tx2,
      anchor: 'middle',
    });
  });

  const seconds = w.workouts.sessions.reduce((a2, s) => a2 + (s.durationSeconds ?? 0), 0);
  const nW = w.workouts.completed;
  const cells: { eyebrow: string; color: string; value: string; label: string }[] = [
    {
      eyebrow: 'Treino',
      color: C.lime,
      value: String(nW),
      label: `${nW === 1 ? 'treino' : 'treinos'}${seconds > 0 ? ` · ${cardDuration(seconds)}` : ''}`,
    },
    {
      eyebrow: 'Nutrição',
      color: C.prot,
      value: `${w.nutrition.daysOnTrack}/7`,
      label: 'dias na faixa',
    },
  ];
  // Corpo só com a chave ligada e um peso na semana; senão, os hábitos ou a água.
  if (opts.showBody && w.weight.deltaKg != null) {
    cells.push({
      eyebrow: 'Corpo',
      color: C.steps,
      value: kgDelta(w.weight.deltaKg),
      label: 'na semana',
    });
  } else if (w.habits.goal > 0) {
    cells.push({
      eyebrow: 'Hábitos',
      color: C.steps,
      value: `${w.habits.done}/${w.habits.goal}`,
      label: 'feitos na semana',
    });
  } else {
    const waterDays = w.days.filter((d) => d.water).length;
    cells.push({ eyebrow: 'Água', color: C.water, value: `${waterDays}/7`, label: 'dias na meta' });
  }
  cells.push({
    eyebrow: 'Sequência',
    color: C.warn,
    value: `${w.streak} 🔥`,
    label: w.streak === 1 ? 'dia seguido' : 'dias seguidos',
  });
  const cw = (INNER - 8) / 2;
  cells.forEach((c, i) => {
    const x = PAD + (i % 2) * (cw + 8);
    const y = 310 + Math.floor(i / 2) * 102;
    svg.rect(x, y, cw, 92, 18, 'rgba(255,255,255,.05)');
    svg.eyebrow(x + 14, y + 24, c.eyebrow, c.color, 10);
    const v = fit(c.value, cw - 28, 30, 18);
    svg.text(x + 14, y + 56, v.text, { size: v.size, display: true });
    svg.text(x + 14, y + 76, c.label, { size: 11, fill: C.tx2 });
  });
}

/** O card inteiro, em SVG de 1080×1920 (viewBox 360×640, a escala da prancha). */
export function buildShareCardSvg(
  kind: ShareCardKind,
  data: ShareCardData,
  opts: ShareCardOptions,
  fonts: ShareCardFonts,
): string | null {
  const svg = new Svg(fonts);
  const w = data.week;
  switch (kind) {
    case 'day': {
      if (!data.today) return null;
      header(svg, cardDayLabel(data.today.date), opts.signature);
      dayCard(svg, data);
      footer(svg);
      return svg.toString(BG_GREEN);
    }
    case 'workout': {
      if (!data.workout) return null;
      header(
        svg,
        cardDateTime(data.workout.completedAt ?? data.workout.startedAt),
        opts.signature,
        true,
      );
      workoutCard(svg, data);
      footer(svg, true);
      return svg.toString(BG_LIME);
    }
    case 'week_workout':
    case 'week_nutrition':
    case 'week': {
      if (!w) return null;
      header(svg, weekRangeLabel(w.weekStart, w.weekEnd), opts.signature);
      if (kind === 'week_workout') weekWorkoutCard(svg, data);
      else if (kind === 'week_nutrition') weekNutritionCard(svg, data);
      else weekCard(svg, data, opts);
      footer(svg);
      return svg.toString(kind === 'week_nutrition' ? BG_BLUE : BG_GREEN);
    }
  }
}

/**
 * Os dados da tela "Criar card", todos de rotas que já existem e que só leem
 * a conta de quem está logado: Hoje, a semana (`?date=`), o resumo do treino
 * (o da `session`, ou o último concluído) e os recordes.
 */
export async function fetchShareCardData(
  api: {
    today: () => Promise<TodaySummary>;
    week: (date?: string) => Promise<WeekSummary>;
    lastSessions: () => Promise<{ id: string; completedAt: string | null }[]>;
    summary: (id: string) => Promise<WorkoutSessionSummary>;
    records: () => Promise<{ achievedAt: string | null }[]>;
  },
  opts: { session?: string | null; date?: string | null },
): Promise<ShareCardData> {
  const [today, week, records] = await Promise.all([
    api.today().catch(() => null),
    api.week(opts.date ?? undefined).catch(() => null),
    api.records().catch(() => []),
  ]);
  let sessionId = opts.session ?? null;
  if (!sessionId) {
    const list = await api.lastSessions().catch(() => []);
    sessionId = list.find((s) => s.completedAt)?.id ?? null;
  }
  const workout = sessionId ? await api.summary(sessionId).catch(() => null) : null;
  // A semana pedida não tem hoje: busca a atual só para o "Meu dia".
  const todayWeek =
    today && week && (today.date < week.weekStart || today.date > week.weekEnd)
      ? await api.week().catch(() => null)
      : null;
  return {
    today,
    week,
    workout: workout?.completedAt ? workout : null,
    todayWeek,
    weekRecords: week ? recordsInWeek(records, week) : 0,
  };
}

/** O nome do arquivo do card: `fatia-semana-2026-11-23.png`. */
export function shareCardFileName(kind: ShareCardKind, date: string): string {
  const slug: Record<ShareCardKind, string> = {
    week: 'semana',
    week_workout: 'semana-treino',
    week_nutrition: 'semana-nutricao',
    day: 'dia',
    workout: 'treino',
  };
  return `fatia-${slug[kind]}-${date}.png`;
}
