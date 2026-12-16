import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', '..');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : files(path);
    return /\.(astro|ts|tsx|mjs)$/.test(name) ? [path] : [];
  });
}

/**
 * O site não tem cópia da política (ele aponta para `app.fat.ia.br/privacy`), mas resume a
 * privacidade em dois lugares. A política deixou de dizer "não há chave de API de LLM no servidor"
 * quando chegou a IA hospedada (#139), e o site continuou dizendo (#571). Um resumo que contradiz a
 * política é o que a revisão do diretório lê primeiro.
 */
describe('o site não contradiz a política de privacidade (#571)', () => {
  const falsas = [
    /não tem chave de API/i,
    /holds no AI API key/i,
    /não repassamos seus dados a nenhum provedor de IA/i,
    /do not pass your data to any AI provider/i,
  ];

  it.each(falsas.map((f) => [f.source, f]))('nenhum arquivo afirma %s', (_, frase) => {
    const achados = files(SRC)
      .filter((f) => frase.test(readFileSync(f, 'utf8')))
      .map((f) => relative(SRC, f));
    expect(achados).toEqual([]);
  });
});
