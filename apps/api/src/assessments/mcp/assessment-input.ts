import { z } from 'zod';
import { ASSESSMENT_FIELDS, type AssessmentInputKey } from '../assessment-math';

/**
 * As medidas da avaliação no schema das tools (#383), geradas do catálogo:
 * a mesma lista, os mesmos rótulos e a mesma faixa da API.
 */
export const ASSESSMENT_VALUES_SHAPE = Object.fromEntries(
  ASSESSMENT_FIELDS.filter((f) => f.key !== 'skinfoldFatPercent').map((f) => [
    f.key,
    (f.integer ? z.number().int() : z.number())
      .min(f.min)
      .max(f.max)
      .optional()
      .describe(`${f.label} (${f.unit})`),
  ]),
) as Record<AssessmentInputKey, z.ZodOptional<z.ZodNumber>>;

export const ASSESSMENT_TAKEN_ON = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .describe('Dia da avaliação, YYYY-MM-DD; padrão hoje');

export const ASSESSMENT_NOTES = z
  .string()
  .max(1000)
  .optional()
  .describe('Observações (ex.: "medida pela manhã, em jejum")');
