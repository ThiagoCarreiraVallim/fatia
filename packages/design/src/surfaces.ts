/**
 * Materiais comuns ao NativeWind e ao Tailwind. O filete superior usa o tom
 * mais forte do contorno nas duas paletas. Sem transparência sobre a rolagem.
 */
export const surface = {
  edge: 'border border-border border-t-border-strong',
  card: 'rounded-card border border-border border-t-border-strong bg-card',
  icon: 'rounded-field border border-border-strong bg-muted',
  headerButton: 'h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full',
} as const;

export const calendar = {
  days: 7,
  target: 44,
  diameter: 38,
} as const;

/** A semana pode ocupar as margens da tela antes de encolher as áreas de toque. */
export function weekInset(width: number, margin: number) {
  return Math.min(margin, Math.max(0, (width - calendar.days * calendar.target) / 2));
}
