import { shiftDay, type TrainingWeek } from '@fatia/api-client';
import { mondayOf } from '@/components/ui/week-pager-math';

/**
 * A semana arrastada enquanto a resposta não chega (#542, o #479 do app): os
 * sete dias, sem treino marcado, para a faixa já ter as datas.
 */
export function emptyTrainingWeek(monday: string, today: string): TrainingWeek {
  return {
    start: monday,
    days: Array.from({ length: 7 }, (_, i) => {
      const date = shiftDay(monday, i);
      return { date, trained: false, active: false, today: date === today };
    }),
    done: 0,
    target: null,
  };
}

/**
 * A virada do dia com a aba Treino aberta: a faixa que mostrava a semana de
 * hoje vai para o novo hoje, mesmo quando a virada troca de semana; quem foi
 * para outra semana continua nela.
 */
export function followTodayWeek(anchor: string, previousToday: string, today: string): string {
  return mondayOf(anchor) === mondayOf(previousToday) ? today : anchor;
}
