import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { panelHref, type GroupRole } from '@fatia/api-client';
import { keepMemberList, mobilePanelSections } from '../panel-sections';

const APP = path.resolve(__dirname, '../../../../app/(app)');

/** O arquivo de rota do Expo Router para um caminho do painel. */
function hasRoute(href: string): boolean {
  const rel = href.replace(/^\/org\/[^/]+/, 'org/[groupId]');
  return [`${rel}.tsx`, `${rel}/index.tsx`].some((f) => existsSync(path.join(APP, f)));
}

describe('abas do painel no app (#399, F7)', () => {
  it.each<GroupRole>(['OWNER', 'ADMIN', 'PROFESSIONAL', 'RECEPTION'])(
    'toda seção que aparece para %s tem tela no app',
    (role) => {
      const secoes = mobilePanelSections(role);
      expect(secoes.length).toBeGreaterThan(0);
      for (const s of secoes) expect(hasRoute(panelHref('g1', s.section))).toBe(true);
    },
  );

  it('"Para revisar" e "Avaliações" entram com o painel no celular (#414)', () => {
    const secoes = mobilePanelSections('OWNER').map((s) => s.section);
    expect(secoes).toContain('review');
    expect(secoes).toContain('assessments');
  });

  it('relatório e origens dos convites (#400) também ficam para a #414', () => {
    const secoes = mobilePanelSections('OWNER').map((s) => s.section);
    expect(secoes).not.toContain('report');
    expect(secoes).not.toContain('origins');
  });

  it('"Equipe e permissões" (#404) também fica para a #414', () => {
    expect(mobilePanelSections('OWNER').map((s) => s.section)).not.toContain('team');
    expect(mobilePanelSections('ADMIN').map((s) => s.section)).not.toContain('team');
  });
});

describe('a busca de membros pertence à lista da própria comunidade', () => {
  it.each([
    ['/org/g1/members/ana', true],
    ['/org/g1/members/ana/in-person', true],
    ['/org/g10/members/ana', false],
    ['/org/g1/review', false],
    ['/you', false],
  ] as const)('ao ir para %s', (path, keep) => {
    expect(keepMemberList('g1', path)).toBe(keep);
  });
});
