import { DOCKED_ACTION_HEIGHT, dockedActionBottom, keepMountedOnBlur } from '@fatia/api-client';

/**
 * As medidas do que fica embaixo das telas (#369), as mesmas do PWA: a barra
 * flutua 22 px acima da área segura e tem 68; a barra "treino em andamento"
 * tem 56 e fica 10 acima dela.
 */
export const NAV_BOTTOM = 22;
export const NAV_HEIGHT = 68;
export const ACTIVE_WORKOUT_BAR_HEIGHT = 56;
export const ACTIVE_WORKOUT_BAR_GAP = 10;

/** Linhas de 20 e 16, com respiro e a faixa de progresso sob o relógio. */
export function activeWorkoutHeight(fontScale: number) {
  return Math.max(ACTIVE_WORKOUT_BAR_HEIGHT, Math.ceil(36 * fontScale) + 16);
}

/**
 * A aba continua montada atrás dos formulários. Se perder o espaço das barras
 * ao abrir uma tarefa, o Android encurta a lista e desloca a última linha.
 */
export function screenBars(
  routeName: string,
  hasBar: boolean,
  chrome: { visible: boolean; activeSession: boolean },
) {
  const tab = keepMountedOnBlur(routeName);
  const navVisible = tab || chrome.visible;
  return { hasBar: !tab && hasBar, navVisible, workoutBar: navVisible && chrome.activeSession };
}

/** Respiro no fim da tela sem barra (tarefas de foco). */
const BREATHING_ROOM = 16;
/**
 * Respiro entre o fim do conteúdo e a barra flutuante: o último botão e o fim
 * da lista ficam ~32 px acima dela (pranchas: `padding-bottom` 124–132 px).
 */
const NAV_CLEARANCE = 32;

/** O `paddingBottom` das telas para nada ficar atrás das barras. */
export function screenBottomPadding(opts: {
  safeBottom: number;
  navVisible: boolean;
  workoutBar: boolean;
}): number {
  if (!opts.navVisible) return opts.safeBottom + BREATHING_ROOM;
  const workout = opts.workoutBar ? ACTIVE_WORKOUT_BAR_HEIGHT + ACTIVE_WORKOUT_BAR_GAP : 0;
  return opts.safeBottom + NAV_BOTTOM + NAV_HEIGHT + NAV_CLEARANCE + workout;
}

/** A reserva inicial já cobre um botão. Texto ampliado ou outra ação pedem mais espaço. */
export function footerExtraSpace(measuredHeight: number) {
  return Math.max(0, measuredHeight - DOCKED_ACTION_HEIGHT);
}

/** A janela pode encolher sozinha. Elevar só o que o teclado de fato encobriu. */
export function footerLift(
  overlap: number,
  safeBottom: number,
  dock: Parameters<typeof dockedActionBottom>[0],
  workoutExtra = 0,
) {
  const keyboardGap = dockedActionBottom({ navVisible: false, workoutBar: false });
  return Math.max(0, overlap + keyboardGap - safeBottom - dockedActionBottom(dock) - workoutExtra);
}
