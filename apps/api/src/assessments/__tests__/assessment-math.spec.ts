import {
  ASSESSMENT_FIELDS,
  bodyFatOf,
  compareAssessments,
  energyEstimate,
  filledSections,
  pollock7FatPercent,
  type AssessmentValues,
} from '../assessment-math';

const vazio = (): AssessmentValues =>
  Object.fromEntries(ASSESSMENT_FIELDS.map((f) => [f.key, null])) as unknown as AssessmentValues;

describe('Pollock 7 (Jackson-Pollock e Siri)', () => {
  it('mulher de 30 anos com 120 mm somados tem 23,8% de gordura', () => {
    expect(pollock7FatPercent({ sex: 'FEMALE', age: 30, sumMm: 120 })).toBe(23.8);
  });

  it('homem de 25 anos com 80 mm somados tem 11,1% de gordura', () => {
    expect(pollock7FatPercent({ sex: 'MALE', age: 25, sumMm: 80 })).toBe(11.1);
  });
});

describe('% de gordura da avaliação', () => {
  it('as dobras vencem a bioimpedância; sem dobras, vale a bioimpedância', () => {
    expect(bodyFatOf({ skinfoldFatPercent: 22, bioFatPercent: 25 })).toBe(22);
    expect(bodyFatOf({ skinfoldFatPercent: null, bioFatPercent: 25 })).toBe(25);
    expect(bodyFatOf({ skinfoldFatPercent: null, bioFatPercent: null })).toBeNull();
  });
});

describe('seções preenchidas (o contador N/5)', () => {
  it('conta só as seções com ao menos uma medida', () => {
    const v = { ...vazio(), weightKg: 70.2, waistCm: 78, jumpCm: 31 };
    expect(filledSections(v)).toEqual(['WEIGHT_HEIGHT', 'CIRCUMFERENCES', 'TESTS']);
  });
});

describe('comparar duas datas', () => {
  it('traz só as medidas que existem em alguma das duas, com a diferença B − A', () => {
    const a = { ...vazio(), weightKg: 71.8, waistCm: 80, bioFatPercent: 23.5 };
    const b = { ...vazio(), weightKg: 70.2, waistCm: 78, jumpCm: 31 };
    const rows = compareAssessments(
      { values: a, custom: [] },
      { values: b, custom: [{ name: 'Tórax', unit: 'cm', value: 92 }] },
    );
    expect(rows.map((r) => [r.key, r.a, r.b, r.diff])).toEqual([
      ['weightKg', 71.8, 70.2, -1.6],
      ['waistCm', 80, 78, -2],
      ['bioFatPercent', 23.5, null, null],
      ['jumpCm', null, 31, null],
      ['custom:Tórax|cm', null, 92, null],
    ]);
    expect(rows[0]).toMatchObject({ label: 'Peso', unit: 'kg', section: 'WEIGHT_HEIGHT' });
  });

  it('métrica própria com o mesmo nome e unidade vira uma linha só', () => {
    const rows = compareAssessments(
      { values: vazio(), custom: [{ name: 'Tórax', unit: 'cm', value: 94 }] },
      { values: vazio(), custom: [{ name: 'tórax ', unit: 'cm', value: 92 }] },
    );
    expect(rows).toEqual([
      expect.objectContaining({ label: 'Tórax', unit: 'cm', a: 94, b: 92, diff: -2 }),
    ]);
  });
});

describe('energia (Mifflin-St Jeor)', () => {
  it('TMB e gasto do dia a partir de peso, altura, sexo, idade e atividade', () => {
    expect(
      energyEstimate({
        weightKg: 70.2,
        heightCm: 165,
        sex: 'FEMALE',
        age: 30,
        activityLevel: 'LIGHT',
      }),
    ).toEqual({ bmrKcal: 1422, dailyKcal: 1955 });
  });

  it('sem sexo, idade, altura ou peso não estima', () => {
    expect(
      energyEstimate({ weightKg: 70, heightCm: null, sex: 'FEMALE', age: 30, activityLevel: null }),
    ).toBeNull();
  });

  it('sem nível de atividade, mostra só a TMB', () => {
    expect(
      energyEstimate({
        weightKg: 70.2,
        heightCm: 165,
        sex: 'FEMALE',
        age: 30,
        activityLevel: null,
      }),
    ).toEqual({ bmrKcal: 1422, dailyKcal: null });
  });
});
