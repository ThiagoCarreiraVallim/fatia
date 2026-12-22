import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assessmentDay,
  assessmentHighlights,
  assessmentInputFrom,
  assessmentsApi,
  authorLine,
  compareDiffLabel,
  filledFormSections,
  measureError,
  measureSeries,
  parseMeasure,
  requestDueLine,
  requestHeadline,
  requestCopy,
  requestedProgress,
  sectionSummary,
  compareDiffShort,
  compareDiffTone,
  teamStatusLabel,
  teamAssessmentsApi,
  ASSESSMENT_FIELDS,
  type Assessment,
} from '../assessments';
import { activePanelSection, panelHref, panelSections } from '../community-panel';
import { configureApiClient, resetApiClient } from '../http';

const cintura = ASSESSMENT_FIELDS.find((f) => f.key === 'waistCm')!;
const flexoes = ASSESSMENT_FIELDS.find((f) => f.key === 'pushups')!;

describe('textos do pedido sem presumir gênero', () => {
  it('usa só o primeiro nome', () => {
    expect(requestCopy('Bruno Lima')).toEqual({
      from: 'Solicitação de Bruno',
      items: 'Pedidos de Bruno',
      sees: 'Bruno vê só o que você enviar aqui, enquanto você compartilhar Corpo.',
      send: 'Enviar para Bruno',
    });
  });

  it('sem nome, fala da equipe', () => {
    expect(requestCopy(null)).toEqual({
      from: 'Solicitação da equipe',
      items: 'Pedidos da equipe',
      sees: 'A equipe vê só o que você enviar aqui, enquanto você compartilhar Corpo.',
      send: 'Enviar para a equipe',
    });
  });
});

describe('medidas digitáveis', () => {
  it('aceita vírgula ou ponto; vazio é nulo; texto é NaN', () => {
    expect(parseMeasure('70,2')).toBe(70.2);
    expect(parseMeasure(' 70.2 ')).toBe(70.2);
    expect(parseMeasure('')).toBeNull();
    expect(parseMeasure('setenta')).toBeNaN();
  });

  it('diz o que está errado em cada campo', () => {
    expect(measureError(cintura, '78')).toBeNull();
    expect(measureError(cintura, '5')).toBe('Entre 30 e 250 cm.');
    expect(measureError(flexoes, '12,5')).toBe('Use um número inteiro.');
    expect(measureError(cintura, 'abc')).toBe('Use só números, como 70,2.');
  });

  it('o corpo do POST leva só o preenchido; o contador conta seções', () => {
    const form = { weightKg: '70,2', waistCm: '78', jumpCm: '31', hipCm: '' };
    const { input, errors, empty } = assessmentInputFrom(form, { m1: '92', m2: '' });
    expect(input).toEqual({
      weightKg: 70.2,
      waistCm: 78,
      jumpCm: 31,
      custom: [{ metricId: 'm1', value: 92 }],
    });
    expect(errors).toEqual({});
    expect(empty).toBe(false);
    expect(filledFormSections(form)).toEqual(['WEIGHT_HEIGHT', 'CIRCUMFERENCES', 'TESTS']);
    expect(sectionSummary('WEIGHT_HEIGHT', { weightKg: '70,2', heightCm: '168' })).toBe(
      '70,2 kg · 168 cm',
    );
    expect(sectionSummary('SKINFOLDS', {})).toBe('Pollock 7 · calcula o %');
    expect(assessmentInputFrom({}).empty).toBe(true);
  });

  it('N/3 do pedido: seções pedidas e métricas próprias preenchidas', () => {
    const r = {
      sections: ['WEIGHT_HEIGHT', 'SKINFOLDS'] as const,
      customMetrics: [{ id: 'm1', name: 'Tórax', unit: 'cm' }],
    };
    expect(
      requestedProgress({ ...r, sections: [...r.sections] }, { weightKg: '70' }, { m1: '92' }),
    ).toEqual({
      done: 2,
      total: 3,
    });
  });
});

describe('textos de Al-G2', () => {
  it('prazo, repetição e autor', () => {
    expect(assessmentDay('2026-10-12')).toBe('12 out');
    expect(requestDueLine({ dueOn: '2026-11-06', repeatEveryDays: 30, status: 'PENDING' })).toBe(
      'Até sex, 6 nov · a cada 30 dias',
    );
    expect(requestDueLine({ dueOn: '2026-11-07', repeatEveryDays: null, status: 'OVERDUE' })).toBe(
      'Atrasada desde 7 nov',
    );
    expect(requestHeadline({ requestedByName: 'Helena Prado' })).toBe('Helena pediu uma avaliação');
    expect(authorLine({ author: 'self', authorName: null })).toBe('por você');
    expect(authorLine({ author: 'team', authorName: 'Helena Prado' })).toBe('por Helena');
  });

  it('o cartão mostra peso, % de gordura e cintura, com travessão no que falta', () => {
    const values = Object.fromEntries(ASSESSMENT_FIELDS.map((f) => [f.key, null]));
    expect(
      assessmentHighlights({
        values: { ...values, weightKg: 70.6, waistCm: 78 } as never,
        bodyFatPercent: 22,
      }),
    ).toEqual([
      { key: 'weight', value: '70,6', label: 'kg' },
      { key: 'fat', value: '22%', label: 'gordura' },
      { key: 'waist', value: '78', label: 'cintura' },
    ]);
    expect(compareDiffLabel({ diff: -2.5, unit: 'kg' })).toBe('−2,5 kg');
    expect(compareDiffLabel({ diff: 1, unit: 'cm' })).toBe('+1 cm');
    expect(compareDiffLabel({ diff: null, unit: 'cm' })).toBe('—');
    // Al-G4: a cintura que cai é verde; o braço que cai, âmbar.
    expect(compareDiffShort({ diff: -2.8 })).toBe('−2,8');
    expect(compareDiffTone({ key: 'waistCm', diff: -6 })).toBe('ok');
    expect(compareDiffTone({ key: 'armCm', diff: -1 })).toBe('warn');
    expect(compareDiffTone({ key: 'armCm', diff: 1.5 })).toBe('ok');
    expect(teamStatusLabel({ status: 'PENDING', performer: 'TEAM' }).label).toBe('agendada');
    expect(teamStatusLabel({ status: 'PENDING', performer: 'MEMBER' }).label).toBe('pendente');
  });

  it('a série de uma medida vai da mais antiga para a mais nova, sem buracos', () => {
    const a = (id: string, takenOn: string, weightKg: number | null) =>
      ({
        id,
        takenOn,
        values: { weightKg },
        bodyFatPercent: null,
        custom: [],
      }) as unknown as Assessment;
    expect(
      measureSeries(
        [a('n', '2026-11-11', 70.2), a('o', '2026-10-12', null), a('s', '2026-09-12', 71.8)],
        'weightKg',
      ),
    ).toEqual([
      { id: 's', takenOn: '2026-09-12', value: 71.8 },
      { id: 'n', takenOn: '2026-11-11', value: 70.2 },
    ]);
  });
});

describe('rotas', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock
      .mockReset()
      .mockImplementation(() =>
        Promise.resolve(
          new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
        ),
      );
    configureApiClient({ resolveUrl: (path) => path, fetch: fetchMock as unknown as typeof fetch });
  });
  afterEach(() => resetApiClient());

  const chamada = (i = 0) => {
    const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit | undefined];
    return `${init?.method ?? 'GET'} ${url}`;
  };

  it('aluno e equipe batem nas rotas da API', async () => {
    await assessmentsApi.compare('a1', 'b1');
    await assessmentsApi.submit('r1', { weightKg: 70 });
    await teamAssessmentsApi.listRequests('g1', 'm1');
    await teamAssessmentsApi.comparePdf('m1', 'a1', 'b1');
    expect([0, 1, 2, 3].map(chamada)).toEqual([
      expect.stringMatching(/^GET .*\/api\/assessments\/compare\?a=a1&b=b1$/),
      expect.stringMatching(/^POST .*\/api\/assessments\/requests\/r1\/submit$/),
      expect.stringMatching(/^GET .*\/api\/groups\/g1\/assessments\/requests\?membershipId=m1$/),
      expect.stringMatching(
        /^GET .*\/api\/professional\/students\/m1\/assessments\/compare\/pdf\?a=a1&b=b1$/,
      ),
    ]);
  });
});

describe('Avaliações no menu do painel (Pn-17)', () => {
  it('dono e profissional; recepção e administrador não', () => {
    const tem = (role: Parameters<typeof panelSections>[0]) =>
      panelSections(role).some((s) => s.section === 'assessments');
    expect([tem('OWNER'), tem('PROFESSIONAL'), tem('ADMIN'), tem('RECEPTION')]).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(panelHref('g1', 'assessments')).toBe('/org/g1/assessments');
    expect(activePanelSection('/org/g1/assessments')).toBe('assessments');
  });
});
