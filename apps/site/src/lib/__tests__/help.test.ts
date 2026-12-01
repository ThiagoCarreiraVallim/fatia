import { describe, expect, it } from 'vitest';
import { HELP_CATEGORIES, matchesQuery, normalize, searchHelp } from '../help';

describe('normalize', () => {
  it('ignora acento, maiúscula e espaço sobrando', () => {
    expect(normalize('  Nutrição  e TREINO ')).toBe('nutricao e treino');
  });
});

describe('matchesQuery', () => {
  const article = {
    question: 'Como cancelo o PRO?',
    answer: 'Em Você › Meu plano, toque em Cancelar.',
  };

  it('acha por palavra da pergunta ou da resposta, sem acento', () => {
    expect(matchesQuery(article, 'cancelo')).toBe(true);
    expect(matchesQuery(article, 'voce plano')).toBe(true);
  });

  it('pede todas as palavras', () => {
    expect(matchesQuery(article, 'cancelo boleto')).toBe(false);
  });

  it('busca vazia mostra tudo', () => {
    expect(matchesQuery(article, '   ')).toBe(true);
  });
});

describe('a central de ajuda', () => {
  it('tem as seis categorias, cada uma com pergunta e resposta escritas', () => {
    expect(HELP_CATEGORIES).toHaveLength(6);
    for (const c of HELP_CATEGORIES) {
      expect(c.articles.length).toBeGreaterThanOrEqual(3);
      for (const a of c.articles) {
        expect(a.question.trim().length).toBeGreaterThan(5);
        expect(a.answer.trim().length).toBeGreaterThan(20);
      }
    }
  });

  it('o id de cada categoria é único (vira âncora da página)', () => {
    const ids = HELP_CATEGORIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('a busca devolve as perguntas que batem, de todas as categorias', () => {
    const found = searchHelp('cancelar');
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((a) => matchesQuery(a, 'cancelar'))).toBe(true);
  });
});
