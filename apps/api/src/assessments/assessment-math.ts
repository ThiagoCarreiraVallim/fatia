import type { ActivityLevel, AssessmentSection, BiologicalSex } from '@fatia/db';

/**
 * O que a avaliação física (#383) mede, e as contas dela. Funções puras: sem
 * Prisma, sem request. O catálogo tem um espelho de apresentação em
 * `packages/api-client/src/assessments.ts`; aqui ficam os limites que a API
 * confere e os rótulos da comparação e do PDF.
 */

export interface AssessmentField {
  key: AssessmentFieldKey;
  section: AssessmentSection;
  label: string;
  unit: string;
  /** Inteiro: flexões, segundos, bpm, mmHg, kcal. */
  integer: boolean;
  min: number;
  max: number;
}

export const ASSESSMENT_FIELD_KEYS = [
  'weightKg',
  'heightCm',
  'chestCm',
  'waistCm',
  'abdomenCm',
  'hipCm',
  'armCm',
  'thighCm',
  'calfCm',
  'skinfoldChestMm',
  'skinfoldMidaxillaryMm',
  'skinfoldTricepsMm',
  'skinfoldSubscapularMm',
  'skinfoldAbdominalMm',
  'skinfoldSuprailiacMm',
  'skinfoldThighMm',
  'skinfoldFatPercent',
  'bioFatPercent',
  'bioLeanMassKg',
  'bioWaterPercent',
  'bioVisceralFat',
  'bioBmrKcal',
  'jumpCm',
  'pushups',
  'plankSeconds',
  'restingHeartRate',
  'bloodPressureSys',
  'bloodPressureDia',
] as const;

export type AssessmentFieldKey = (typeof ASSESSMENT_FIELD_KEYS)[number];
export type AssessmentValues = Record<AssessmentFieldKey, number | null>;

/** Os campos que a pessoa digita: o % das dobras é calculado, nunca digitado. */
export type AssessmentInputKey = Exclude<AssessmentFieldKey, 'skinfoldFatPercent'>;

const f = (
  key: AssessmentFieldKey,
  section: AssessmentSection,
  label: string,
  unit: string,
  min: number,
  max: number,
  integer = false,
): AssessmentField => ({ key, section, label, unit, min, max, integer });

/** Na ordem das seções da tela (Al-G3) e da tabela da comparação (Al-G4). */
export const ASSESSMENT_FIELDS: readonly AssessmentField[] = [
  f('weightKg', 'WEIGHT_HEIGHT', 'Peso', 'kg', 20, 400),
  f('heightCm', 'WEIGHT_HEIGHT', 'Altura', 'cm', 100, 250),
  // Na ordem da prancha Al-G3: cintura, quadril, braço e coxa primeiro.
  f('waistCm', 'CIRCUMFERENCES', 'Cintura', 'cm', 30, 250),
  f('hipCm', 'CIRCUMFERENCES', 'Quadril', 'cm', 30, 250),
  f('armCm', 'CIRCUMFERENCES', 'Braço D', 'cm', 10, 100),
  f('thighCm', 'CIRCUMFERENCES', 'Coxa D', 'cm', 20, 150),
  f('chestCm', 'CIRCUMFERENCES', 'Tórax', 'cm', 30, 250),
  f('abdomenCm', 'CIRCUMFERENCES', 'Abdome', 'cm', 30, 250),
  f('calfCm', 'CIRCUMFERENCES', 'Panturrilha', 'cm', 15, 100),
  f('skinfoldChestMm', 'SKINFOLDS', 'Dobra peitoral', 'mm', 1, 80),
  f('skinfoldAbdominalMm', 'SKINFOLDS', 'Dobra abdominal', 'mm', 1, 80),
  f('skinfoldThighMm', 'SKINFOLDS', 'Dobra da coxa', 'mm', 1, 80),
  f('skinfoldTricepsMm', 'SKINFOLDS', 'Dobra tricipital', 'mm', 1, 80),
  f('skinfoldMidaxillaryMm', 'SKINFOLDS', 'Dobra axilar média', 'mm', 1, 80),
  f('skinfoldSubscapularMm', 'SKINFOLDS', 'Dobra subescapular', 'mm', 1, 80),
  f('skinfoldSuprailiacMm', 'SKINFOLDS', 'Dobra suprailíaca', 'mm', 1, 80),
  f('skinfoldFatPercent', 'SKINFOLDS', '% de gordura (dobras)', '%', 2, 70),
  f('bioFatPercent', 'BIOIMPEDANCE', '% de gordura (bioimpedância)', '%', 2, 70),
  f('bioLeanMassKg', 'BIOIMPEDANCE', 'Massa magra', 'kg', 10, 200),
  f('bioWaterPercent', 'BIOIMPEDANCE', 'Água', '%', 20, 80),
  f('bioVisceralFat', 'BIOIMPEDANCE', 'Gordura visceral', 'nível', 1, 60),
  f('bioBmrKcal', 'BIOIMPEDANCE', 'TMB (balança)', 'kcal', 500, 5000, true),
  f('bloodPressureSys', 'VITALS', 'Pressão máxima', 'mmHg', 60, 260, true),
  f('bloodPressureDia', 'VITALS', 'Pressão mínima', 'mmHg', 30, 160, true),
  f('restingHeartRate', 'VITALS', 'FC de repouso', 'bpm', 25, 220, true),
  f('jumpCm', 'TESTS', 'Salto vertical', 'cm', 1, 150),
  f('pushups', 'TESTS', 'Flexões em 1 minuto', 'repetições', 0, 300, true),
  f('plankSeconds', 'TESTS', 'Prancha', 's', 0, 3600, true),
];

export const ASSESSMENT_SECTIONS: readonly AssessmentSection[] = [
  'WEIGHT_HEIGHT',
  'CIRCUMFERENCES',
  'SKINFOLDS',
  'BIOIMPEDANCE',
  'VITALS',
  'TESTS',
];

export const SECTION_LABEL: Record<AssessmentSection, string> = {
  WEIGHT_HEIGHT: 'Básico',
  CIRCUMFERENCES: 'Circunferências',
  SKINFOLDS: 'Dobras cutâneas',
  BIOIMPEDANCE: 'Bioimpedância',
  VITALS: 'Pressão e FC',
  TESTS: 'Testes',
};

/** As sete dobras do Pollock 7, na soma. */
export const POLLOCK7_KEYS = [
  'skinfoldChestMm',
  'skinfoldMidaxillaryMm',
  'skinfoldTricepsMm',
  'skinfoldSubscapularMm',
  'skinfoldAbdominalMm',
  'skinfoldSuprailiacMm',
  'skinfoldThighMm',
] as const satisfies readonly AssessmentFieldKey[];

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * % de gordura pelo Pollock 7: densidade de Jackson e Pollock (1978, homens;
 * 1980, mulheres) e a fórmula de Siri. Vale para adultos; a tela diz que é
 * estimativa.
 */
export function pollock7FatPercent(p: { sex: BiologicalSex; age: number; sumMm: number }): number {
  const s = p.sumMm;
  const density =
    p.sex === 'MALE'
      ? 1.112 - 0.00043499 * s + 0.00000055 * s * s - 0.00028826 * p.age
      : 1.097 - 0.00046971 * s + 0.00000056 * s * s - 0.00012828 * p.age;
  return round1(495 / density - 450);
}

/** O % de gordura que a avaliação mostra: o das dobras, senão o da bioimpedância. */
export function bodyFatOf(a: {
  skinfoldFatPercent: number | null;
  bioFatPercent: number | null;
}): number | null {
  return a.skinfoldFatPercent ?? a.bioFatPercent ?? null;
}

/** As seções com ao menos uma medida, na ordem da tela. */
export function filledSections(v: Partial<AssessmentValues>): AssessmentSection[] {
  return ASSESSMENT_SECTIONS.filter((s) =>
    ASSESSMENT_FIELDS.some((fd) => fd.section === s && v[fd.key] != null),
  );
}

export interface CustomValue {
  name: string;
  unit: string;
  value: number;
}

export interface CompareRow {
  /** O campo, ou `custom:<nome>|<unidade>` para a métrica própria. */
  key: string;
  section: AssessmentSection | 'CUSTOM';
  label: string;
  unit: string;
  a: number | null;
  b: number | null;
  /** B − A; nulo quando falta um dos lados. */
  diff: number | null;
}

const customKey = (c: { name: string; unit: string }) =>
  `${c.name.trim().toLocaleLowerCase('pt-BR')}|${c.unit.trim().toLocaleLowerCase('pt-BR')}`;

/**
 * A tabela "medida, A, B e diferença" (Al-G4). Sempre da mesma pessoa: quem
 * chama passa duas avaliações do mesmo titular, e nada aqui sabe de outro.
 */
export function compareAssessments(
  a: { values: Partial<AssessmentValues>; custom: CustomValue[] },
  b: { values: Partial<AssessmentValues>; custom: CustomValue[] },
): CompareRow[] {
  const diff = (x: number | null, y: number | null) =>
    x === null || y === null ? null : Math.round((y - x) * 100) / 100;
  const rows: CompareRow[] = [];
  for (const fd of ASSESSMENT_FIELDS) {
    const va = a.values[fd.key] ?? null;
    const vb = b.values[fd.key] ?? null;
    if (va === null && vb === null) continue;
    rows.push({
      key: fd.key,
      section: fd.section,
      label: fd.label,
      unit: fd.unit,
      a: va,
      b: vb,
      diff: diff(va, vb),
    });
  }
  const custom = new Map<string, CompareRow>();
  for (const [side, list] of [
    ['a', a.custom],
    ['b', b.custom],
  ] as const) {
    for (const c of list) {
      const k = customKey(c);
      const row = custom.get(k) ?? {
        key: `custom:${c.name.trim()}|${c.unit.trim()}`,
        section: 'CUSTOM' as const,
        label: c.name.trim(),
        unit: c.unit.trim(),
        a: null,
        b: null,
        diff: null,
      };
      row[side] = c.value;
      custom.set(k, row);
    }
  }
  for (const row of custom.values()) {
    rows.push({ ...row, diff: diff(row.a, row.b) });
  }
  return rows;
}

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  ACTIVE: 1.725,
  VERY_ACTIVE: 1.9,
};

/**
 * Energia da ficha (Pn-05b): TMB pela Mifflin-St Jeor, a mesma da sugestão de
 * metas, e o gasto do dia pelo fator de atividade do perfil. Sem os quatro
 * dados do corpo, não estima.
 */
export function energyEstimate(p: {
  weightKg: number | null;
  heightCm: number | null;
  sex: BiologicalSex | null;
  age: number | null;
  activityLevel: ActivityLevel | null;
}): { bmrKcal: number; dailyKcal: number | null } | null {
  if (p.weightKg === null || p.heightCm === null || p.sex === null || p.age === null) return null;
  const bmrKcal = Math.round(
    10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'MALE' ? 5 : -161),
  );
  return {
    bmrKcal,
    dailyKcal: p.activityLevel ? Math.round(bmrKcal * ACTIVITY_FACTOR[p.activityLevel]) : null,
  };
}
