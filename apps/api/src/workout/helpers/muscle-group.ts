import { z } from 'zod';

export const CANONICAL_MUSCLE_GROUPS = [
  'peito',
  'costas',
  'pernas',
  'ombro',
  'braço',
  'core',
  'cardio',
] as const;

export const MUSCLE_GROUP_MAX_LENGTH = 50;

/**
 * Chaves anatômicas (em inglês) usadas em primaryMuscles/secondaryMuscles.
 * DEVEM permanecer em inglês: casam com os `data-muscle` dos SVGs do diagrama
 * muscular (apps/web/public/muscle-*.svg) — é isso que faz a coloração funcionar.
 */
export const ANATOMICAL_MUSCLES = [
  'abdominals',
  'abductors',
  'adductors',
  'biceps',
  'calves',
  'chest',
  'forearms',
  'glutes',
  'hamstrings',
  'lats',
  'lower back',
  'middle back',
  'neck',
  'quadriceps',
  'shoulders',
  'traps',
  'triceps',
] as const;

export type AnatomicalMuscle = (typeof ANATOMICAL_MUSCLES)[number];

export type CanonicalMuscleGroup = (typeof CANONICAL_MUSCLE_GROUPS)[number];

/**
 * Cada músculo do diagrama no grupo do catálogo. É o que soma as séries por
 * grupo da semana (cards da aba Treino, #369): o exercício guarda o músculo
 * anatômico, e a pessoa pensa em "peito", "pernas".
 */
const GROUP_OF_MUSCLE: Record<AnatomicalMuscle, CanonicalMuscleGroup> = {
  chest: 'peito',
  lats: 'costas',
  'middle back': 'costas',
  'lower back': 'costas',
  traps: 'costas',
  quadriceps: 'pernas',
  hamstrings: 'pernas',
  glutes: 'pernas',
  calves: 'pernas',
  adductors: 'pernas',
  abductors: 'pernas',
  shoulders: 'ombro',
  neck: 'ombro',
  biceps: 'braço',
  triceps: 'braço',
  forearms: 'braço',
  abdominals: 'core',
};

/** Os grupos (sem repetir, na ordem em que aparecem) dos músculos dados. */
export function canonicalGroupsOf(muscles: readonly string[]): CanonicalMuscleGroup[] {
  const groups: CanonicalMuscleGroup[] = [];
  for (const m of muscles) {
    const g = GROUP_OF_MUSCLE[m as AnatomicalMuscle];
    if (g && !groups.includes(g)) groups.push(g);
  }
  return groups;
}

/**
 * Lista de músculos para primary/secondary: cada item ∈ ANATOMICAL_MUSCLES.
 *
 * É uma FÁBRICA, não uma constante. Reusar a mesma instância de schema Zod em
 * dois campos do mesmo input faz o conversor de JSON Schema deduplicar por
 * identidade de objeto e emitir `$ref` no segundo:
 *
 *     primaryMuscles:   { type: 'array', items: {...} }
 *     secondaryMuscles: { $ref: '#/properties/primaryMuscles' }
 *
 * É JSON Schema válido, mas cliente que não resolve `$ref` — o portal de
 * submissão do diretório, entre outros — enxerga o campo sem tipo. Uma
 * instância nova por campo mantém os dois inlinados.
 */
export const muscleListSchema = () =>
  z
    .array(z.enum(ANATOMICAL_MUSCLES))
    .describe('Lista de músculos em INGLÊS (chaves do diagrama): ' + ANATOMICAL_MUSCLES.join(', '));

/**
 * Outros nomes do mesmo grupo: em inglês, no plural e sem acento. O banco guarda o canônico em
 * português, mas quem chama o `/mcp` pode escrever "chest", e a busca devolvia zero.
 */
const GROUP_ALIASES: ReadonlyMap<string, CanonicalMuscleGroup> = new Map<
  string,
  CanonicalMuscleGroup
>([
  ...(Object.entries(GROUP_OF_MUSCLE) as [string, CanonicalMuscleGroup][]),
  ['pecs', 'peito'],
  ['peitoral', 'peito'],
  ['back', 'costas'],
  ['upper back', 'costas'],
  ['leg', 'pernas'],
  ['legs', 'pernas'],
  ['perna', 'pernas'],
  ['shoulder', 'ombro'],
  ['ombros', 'ombro'],
  ['arm', 'braço'],
  ['arms', 'braço'],
  ['braco', 'braço'],
  ['bracos', 'braço'],
  ['braços', 'braço'],
  ['abs', 'core'],
  ['abdomen', 'core'],
  ['abdômen', 'core'],
]);

/** O nome como o banco guarda: o canônico, ou o texto livre em minúsculas. */
function storedMuscleGroup(value: string): string {
  const name = value.trim().toLowerCase();
  return GROUP_ALIASES.get(name) ?? name;
}

/**
 * O filtro por grupo, para o `where` do Prisma. Inclui os outros nomes do grupo porque há
 * exercício criado antes desta tradução, gravado como veio ("chest").
 */
export function muscleGroupFilter(value: string): { in: string[] } {
  const stored = storedMuscleGroup(value);
  const aliases = [...GROUP_ALIASES].filter(([, group]) => group === stored).map(([name]) => name);
  return { in: [stored, ...aliases] };
}

/** Como as tools de filtro explicam o campo ao modelo. */
export const MUSCLE_GROUP_FILTER_HINT = `${CANONICAL_MUSCLE_GROUPS.join(' | ')} (English names such as chest or legs also work)`;

export const MUSCLE_GROUP_PATTERN = /^\p{L}+(?:[ -]\p{L}+)*$/u;

const normalize = (v: unknown): unknown => (typeof v === 'string' ? storedMuscleGroup(v) : v);

/**
 * O charset é conferido por `refine`, e não por `.regex()`: o `.regex()` vira `pattern` no JSON
 * Schema que o `/mcp` serve, e `\p{L}` só existe no regex de JavaScript com a flag `u`, que o
 * schema não carrega. Provedor que compila o `pattern` com outro motor recusa a chamada inteira
 * ao modelo — ver `tool-catalog.spec.ts`. O que o servidor aceita não muda.
 */
export const muscleGroupSchema = z.preprocess(
  normalize,
  z
    .string()
    .min(1, 'muscleGroup cannot be empty')
    .max(
      MUSCLE_GROUP_MAX_LENGTH,
      `muscleGroup must have at most ${MUSCLE_GROUP_MAX_LENGTH} characters`,
    )
    .refine((v) => MUSCLE_GROUP_PATTERN.test(v), {
      message: 'muscleGroup must contain only letters, spaces, and hyphens',
    }),
);
