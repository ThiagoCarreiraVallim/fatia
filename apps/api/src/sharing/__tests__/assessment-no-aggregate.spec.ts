import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * "Sem comparar corpo entre pessoas" (#383, Pn-17). A avaliação física só sai
 * pessoa por pessoa, pela porta de leitura. Os agregados do painel (visão
 * geral, relatório do mês, o e-mail dele) nunca a leem, nem com 5 ou mais.
 */
const AGREGADOS = ['panel.service.ts', 'report.service.ts', 'report-email.service.ts'];
const PROIBIDO = /\b(bodyAssessment|assessmentCustomValue|skinfold\w*|bioFatPercent|waistCm)\b/;

describe('nenhum agregado do painel lê avaliação física', () => {
  it('o detector pega a consulta', () => {
    expect(PROIBIDO.test('this.prisma.bodyAssessment.groupBy({})')).toBe(true);
    expect(PROIBIDO.test('assessmentRequest.count()')).toBe(false);
  });

  it.each(AGREGADOS)('%s', (arquivo) => {
    const fonte = readFileSync(resolve(__dirname, '..', arquivo), 'utf8');
    expect(fonte.length).toBeGreaterThan(100);
    expect(PROIBIDO.test(fonte)).toBe(false);
  });
});
