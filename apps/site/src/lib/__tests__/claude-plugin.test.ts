import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { site } from '../site';

const SRC = join(__dirname, '..', '..');
const PLUGIN_ID = 'plugin_01NA6cH9HCresuZD4Vv7Yq98';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : files(path);
    return /\.(astro|ts|tsx|mjs)$/.test(name) ? [path] : [];
  });
}

/**
 * #577: o conector está no diretório do Claude. A listagem oficial adiciona o Fatia em um clique,
 * e é o caminho principal da página de conectar. A URL mora só em `site.ts`.
 */
describe('link do plugin oficial do Claude', () => {
  it('a listagem oficial fica na config do site, ao lado do endereço do servidor', () => {
    expect(site.claudePluginUrl).toBe(`https://claude.ai/plugins/id/${PLUGIN_ID}`);
  });

  it('a página de conectar usa a config, e ninguém mais escreve a URL à mão', () => {
    const page = readFileSync(join(SRC, 'pages', 'claude-connect.astro'), 'utf8');
    expect(page).toContain('href={site.claudePluginUrl}');
    // Sem caminho à mão: nem o endereço do servidor, nem "Add custom connector".
    expect(page).not.toContain('site.mcpUrl');
    expect(page).not.toContain('Add custom connector');

    const withLiteral = files(SRC)
      .filter((f) => readFileSync(f, 'utf8').includes(PLUGIN_ID))
      .map((f) => relative(SRC, f));
    expect(withLiteral).toEqual(['lib/site.ts']);
  });
});
