export {
  activeDaysLabel,
  weekToday,
  weekStrip,
  previousWeekLine,
  weekCardAction,
  type WeekStripDay,
} from '@fatia/api-client';
import type { IconTone, WeekTheme } from '@fatia/api-client';
import type { IconName } from '@fatia/design';

/**
 * "Sua semana" no app (#390, Al-S1), sem React. Só frequência: dias ativos,
 * treinos, hábitos, visitas. Nunca peso, kcal ou o que a pessoa comeu.
 */

/** Debaixo de `dashboard`: o que já invalida o Hoje (água, treino) refaz a semana. */
export const WEEK_KEY = ['dashboard', 'week'] as const;

/** O ícone e o tom de cada linha por tema. */
export const THEME_VISUAL: Record<WeekTheme, { icon: IconName; tone: IconTone }> = {
  workout: { icon: 'dumbbell', tone: 'lime' },
  meal: { icon: 'apple', tone: 'blue' },
  water: { icon: 'drop', tone: 'water' },
  steps: { icon: 'steps', tone: 'amber' },
  habit: { icon: 'habit', tone: 'brand' },
  visit: { icon: 'pin', tone: 'neutral' },
};
