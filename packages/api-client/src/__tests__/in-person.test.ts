import { describe, expect, it } from 'vitest';
import {
  classTimerState,
  sessionClockLabel,
  currentExerciseIndex,
  inPersonSubtitle,
  isKnownRoute,
  notificationTarget,
} from '../index';

describe('sessão presencial (#414)', () => {
  it('o subtítulo da Pn-32: plano, sessão e quem conduz', () => {
    expect(
      inPersonSubtitle({ planName: 'Inferior v2', sessionNumber: 2, professionalName: 'Helena' }),
    ).toBe('Inferior v2 · sessão 2 · com Helena');
  });

  it('o exercício atual é o primeiro sem todas as séries', () => {
    const exercises = [
      { exerciseId: 1, targetSets: 2 },
      { exerciseId: 2, targetSets: 3 },
    ] as Parameters<typeof currentExerciseIndex>[0]['exercises'];
    const set = (exerciseId: number) =>
      ({ key: String(Math.random()), exerciseId, weightKg: 10, reps: 10, at: '' }) as const;
    expect(currentExerciseIndex({ exercises, sets: [] })).toBe(0);
    expect(currentExerciseIndex({ exercises, sets: [set(1), set(1)] })).toBe(1);
    // Tudo feito: fica no último.
    expect(
      currentExerciseIndex({ exercises, sets: [set(1), set(1), set(2), set(2), set(2)] }),
    ).toBe(1);
  });

  it('o relógio da sessão', () => {
    expect(sessionClockLabel(23 * 60 + 41)).toBe('23:41');
    expect(sessionClockLabel(3600 + 65)).toBe('1:01:05');
  });

  it('timer de aula (Pn-32c): descanso, AMRAP, EMOM, Tabata e For Time', () => {
    expect(classTimerState('rest', 18)).toMatchObject({ display: '01:12', caption: 'restam' });
    expect(classTimerState('rest', 200)).toMatchObject({ display: '00:00', done: true });
    expect(classTimerState('amrap', 3 * 60 + 5)).toMatchObject({ label: 'Minuto 4 de 10' });
    expect(classTimerState('emom', 3 * 60 + 15)).toMatchObject({
      label: 'Minuto 4 de 10',
      display: '00:45',
    });
    expect(classTimerState('tabata', 5)).toMatchObject({
      label: 'Forte · round 1 de 8',
      display: '00:15',
    });
    expect(classTimerState('tabata', 25)).toMatchObject({ label: 'Descanso · round 1 de 8' });
    expect(classTimerState('fortime', 75)).toMatchObject({ display: '01:15' });
  });

  it('o toque no aviso abre o pedido de aceite', () => {
    expect(isKnownRoute('/in-person/abc')).toBe(true);
    expect(notificationTarget({ url: '/in-person/abc' })).toBe('/in-person/abc');
    expect(isKnownRoute('/org/g/members/m/in-person/s')).toBe(true);
  });
});
