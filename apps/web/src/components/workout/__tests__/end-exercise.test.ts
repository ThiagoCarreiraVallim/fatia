import { describe, expect, it } from 'vitest';
import type { ExerciseGroup, SessionSet } from '@fatia/api-client';
import { endExerciseLabel, isExerciseComplete } from '../format';

function group(done: number, extra: Partial<ExerciseGroup> = {}): ExerciseGroup {
  return {
    exerciseId: 1,
    exerciseName: 'Supino reto',
    isCardio: false,
    targetSets: 4,
    isPlanned: true,
    sets: Array.from({ length: done }, () => ({ exerciseId: 1 }) as SessionSet),
    ...extra,
  };
}

/** "Encerrar exercício" no menu ⋯ da sessão (#542, o #473 do app). */
describe('encerrar exercício (#542)', () => {
  it('sem série feita é pular', () => {
    expect(endExerciseLabel(group(0))).toBe('Pular exercício');
    expect(endExerciseLabel(group(0, { isCardio: true }))).toBe('Pular exercício');
  });

  it('no plano, diz quantas séries ficam de fora', () => {
    expect(endExerciseLabel(group(2))).toBe('Encerrar exercício (2 séries ficam de fora)');
    expect(endExerciseLabel(group(3))).toBe('Encerrar exercício (1 série fica de fora)');
  });

  it('fora do plano não há meta: só "Encerrar exercício"', () => {
    expect(endExerciseLabel(group(2, { targetSets: undefined, isPlanned: false }))).toBe(
      'Encerrar exercício',
    );
  });

  it('encerrado conta como feito', () => {
    expect(isExerciseComplete(group(1))).toBe(false);
    expect(isExerciseComplete(group(1, { ended: true }))).toBe(true);
    expect(isExerciseComplete(group(0, { isCardio: true, ended: true }))).toBe(true);
  });
});
