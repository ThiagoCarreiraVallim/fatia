import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { servidaNa } from '../intent/superficie';
import { carregarTools } from './support/catalogo-servido';

/**
 * O pacote do plugin para o diretório do ChatGPT (#570).
 *
 * O portal da OpenAI só acusa o erro depois do upload, e a revisão só depois de dias. Este spec
 * monta o ZIP com o mesmo script que o dono roda e confere o que a doc exige, campo por campo
 * (https://developers.openai.com/plugins/deploy/submission e /submission-errors, lidas em
 * 15/12/2026). Os limites são os da submissão final, não os da validação do upload, que aceita
 * texto maior e deixa o problema para o botão Submit.
 */

const REPO_ROOT = resolve(__dirname, '../../../../..');
const PLUGIN_DIR = resolve(REPO_ROOT, 'chatgpt');

type Json = Record<string, unknown>;

const CATEGORIES = [
  'Productivity',
  'Creativity',
  'Developer Tools',
  'Business & Operations',
  'Data & Analytics',
  'Communication',
  'Education & Research',
  'Security',
  'Finance',
  'Healthcare',
  'Health & Fitness', // aparece no portal (conferido pelo dono em 16/12/2026), mas não na doc
  'Travel',
  'Entertainment',
  'Other',
];

const tools = carregarTools();
const servedToolNames = new Set(
  tools.filter((tool) => servidaNa(tool, 'entidade')).map((tool) => tool.name),
);

let workDir: string;
let extracted: string;
let plugin: Json;
let mcp: Json;

function buildZip(env: NodeJS.ProcessEnv = {}): { zip: string; output: string } {
  const out = join(mkdtempSync(join(workDir, 'build-')), 'fatia-chatgpt-plugin.zip');
  const output = execFileSync('bash', [join(PLUGIN_DIR, 'build-zip.sh'), out], {
    cwd: REPO_ROOT,
    env: { ...process.env, DEMO_RECORDING_URL: '', ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { zip: out, output };
}

function extract(zip: string): string {
  const dir = mkdtempSync(join(workDir, 'zip-'));
  execFileSync('python3', ['-I', '-m', 'zipfile', '-e', zip, dir]);
  return dir;
}

function listFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((entry) => statSync(join(dir, entry)).isFile())
    .map((entry) => entry.split('\\').join('/'))
    .sort();
}

function openai(json: Json): Json {
  return (json.extensions as Json)['com.openai'] as Json;
}

/** Toda chave do JSON, em qualquer profundidade. */
function allKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(allKeys);
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, inner]) => [key, ...allKeys(inner)]);
  }
  return [];
}

function oneLine(text: string): boolean {
  return !/[\r\n\t]/.test(text);
}

function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function splitTools(list: string): string[] {
  return list
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
}

beforeAll(() => {
  workDir = mkdtempSync(join(tmpdir(), 'chatgpt-plugin-'));
  extracted = extract(buildZip().zip);
  plugin = JSON.parse(readFileSync(join(extracted, 'plugin.json'), 'utf8')) as Json;
  mcp = JSON.parse(readFileSync(join(extracted, 'mcp.json'), 'utf8')) as Json;
});

afterAll(() => {
  rmSync(workDir, { recursive: true, force: true });
});

describe('ZIP do plugin do ChatGPT: estrutura', () => {
  it('tem só o que a doc pede, na raiz do arquivo', () => {
    expect(listFiles(extracted)).toEqual([
      'assets/icon.png',
      'assets/logo.png',
      'mcp.json',
      'plugin.json',
      'skills/fatia-daily-log/SKILL.md',
    ]);
  });

  it('não leva credencial nem instrução de revisor (o portal recusa)', () => {
    const keys = [...allKeys(plugin), ...allKeys(mcp)];
    expect(keys).not.toContain('test_credentials');
    expect(keys).not.toContain('reviewer_instructions');
    expect(keys).not.toContain('headers');
  });

  it('o ZIP não vai para o git', () => {
    const ignored = execFileSync('git', ['check-ignore', 'chatgpt/fatia-chatgpt-plugin.zip'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    });
    expect(ignored.trim()).toBe('chatgpt/fatia-chatgpt-plugin.zip');
  });
});

describe('plugin.json: identidade do pacote', () => {
  it('segue o formato Agent Plugins', () => {
    expect(plugin.$schema).toBe('https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
    expect(plugin.name).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    expect((plugin.name as string).length).toBeLessThanOrEqual(64);
    expect(plugin.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(typeof plugin.description).toBe('string');
    expect((plugin.description as string).length).toBeLessThanOrEqual(1024);
    expect(((plugin.author as Json).name as string).length).toBeLessThanOrEqual(120);
    expect((plugin.author as Json).email).toBeUndefined();
    expect((plugin.keywords as string[]).length).toBeLessThanOrEqual(25);
  });

  it('sem hooks nem app references, que o diretório não aceita', () => {
    expect(openai(plugin).hooks).toBeUndefined();
    expect(openai(plugin).apps).toBeUndefined();
  });
});

describe('plugin.json: listagem', () => {
  const iface = () => openai(plugin).interface as Json;

  it('displayName "Fatia", sem MCP nem Plugin', () => {
    expect(iface().displayName).toBe('Fatia');
    expect(iface().displayName).not.toMatch(/mcp|plugin/i);
  });

  it.each([
    ['displayName', 30],
    ['shortDescription', 30],
    ['developerName', 80],
  ])('%s cabe em %i caracteres, numa linha', (field, max) => {
    const text = iface()[field] as string;
    expect(text.trim().length).toBeGreaterThan(0);
    expect(text.length).toBeLessThanOrEqual(max);
    expect(oneLine(text)).toBe(true);
  });

  it('longDescription cabe em 4000 e diz o que guarda, a idade e que não é conselho médico', () => {
    const text = iface().longDescription as string;
    expect(text.length).toBeLessThanOrEqual(4000);
    expect(text).not.toMatch(/\t/);
    for (const dado of ['food', 'workout', 'weight', 'habit']) {
      expect(text.toLowerCase()).toContain(dado);
    }
    expect(text).toMatch(/18/);
    expect(text).toMatch(/not .*medical advice|no medical advice/i);
    // Guidelines §1.3: nada de preço, plano, teste grátis ou promoção na listagem.
    expect(text).not.toMatch(/\b(free|pro|price|pricing|subscription|trial|discount)\b/i);
  });

  it('a descrição conta que dá para publicar e compartilhar, e não diz que só mexe na conta', () => {
    const en = iface().longDescription as string;
    expect(en).not.toMatch(/only read and change the account/i);
    expect(en).toMatch(/post there and share/i);
    expect(en).toMatch(/students/i);
    expect(en).toMatch(/delete or replace data are marked as destructive/i);
    const raw = JSON.stringify(plugin);
    expect(raw).not.toMatch(/só leem e mudam a conta/);
    expect(raw).toMatch(/publicar nela e compartilhar com a equipe/);
  });

  it('categoria da lista fixa', () => {
    expect(CATEGORIES).toContain(iface().category);
  });

  it('capabilities: até 20, cada uma até 120, numa linha', () => {
    const caps = iface().capabilities as string[];
    expect(caps.length).toBeLessThanOrEqual(20);
    for (const cap of caps) {
      expect(cap.length).toBeGreaterThan(0);
      expect(cap.length).toBeLessThanOrEqual(120);
      expect(oneLine(cap)).toBe(true);
    }
  });

  it('as quatro URLs são HTTPS, até 1024, e as do site existem de fato', () => {
    expect(iface()).toMatchObject({
      websiteURL: 'https://fat.ia.br',
      supportURL: 'https://fat.ia.br/ajuda/',
      privacyPolicyURL: 'https://app.fat.ia.br/privacy',
      termsOfServiceURL: 'https://app.fat.ia.br/terms',
    });
    for (const field of ['websiteURL', 'supportURL', 'privacyPolicyURL', 'termsOfServiceURL']) {
      const url = iface()[field] as string;
      expect(url.startsWith('https://')).toBe(true);
      expect(url.length).toBeLessThanOrEqual(1024);
    }
    expect(existsSync(resolve(REPO_ROOT, 'apps/site/src/pages/ajuda.astro'))).toBe(true);
    expect(existsSync(resolve(REPO_ROOT, 'apps/web/src/app/(public)/privacy'))).toBe(true);
    expect(existsSync(resolve(REPO_ROOT, 'apps/web/src/app/(public)/terms'))).toBe(true);
  });

  it('starter prompts: até 3, até 128, únicos, numa linha, sem @menção', () => {
    const prompts = iface().defaultPrompt as string[];
    expect(prompts.length).toBeGreaterThan(0);
    expect(prompts.length).toBeLessThanOrEqual(3);
    expect(new Set(prompts.map((p) => p.normalize('NFKC').trim().toLowerCase())).size).toBe(
      prompts.length,
    );
    for (const prompt of prompts) {
      expect(prompt.length).toBeLessThanOrEqual(128);
      expect(oneLine(prompt)).toBe(true);
      expect(prompt).not.toContain('@');
    }
  });

  it('logo e ícone: arquivo no ZIP, PNG quadrado de 48 a 4096 px, até 5 MiB', () => {
    for (const field of ['logo', 'composerIcon']) {
      const path = iface()[field] as string;
      expect(path).toMatch(/^\.\/assets\/[a-z0-9-]+\.png$/);
      const file = join(extracted, path);
      expect(statSync(file).size).toBeLessThanOrEqual(5 * 1024 * 1024);
      const { width, height } = pngSize(file);
      expect(width).toBe(height);
      expect(width).toBeGreaterThanOrEqual(48);
      expect(width).toBeLessThanOrEqual(4096);
    }
  });
});

describe('plugin.json: revisão e publicação', () => {
  const review = () => openai(plugin).review as Json;
  const cases = () => review().test_cases as { positive: Json[]; negative: Json[] };

  it('exatamente 5 casos positivos e 3 negativos', () => {
    expect(cases().positive).toHaveLength(5);
    expect(cases().negative).toHaveLength(3);
  });

  it('todo caso tem descrição e prompt; o positivo, tools e resultado esperado', () => {
    for (const item of [...cases().positive, ...cases().negative]) {
      expect((item.description as string).trim().length).toBeGreaterThan(0);
      expect((item.description as string).length).toBeLessThanOrEqual(4000);
      expect((item.prompt as string).trim().length).toBeGreaterThan(0);
      expect(item.prompt).not.toContain('@');
    }
    for (const item of cases().positive) {
      expect(typeof item.tools_triggered).toBe('string');
      expect((item.expected_behavior as string).trim().length).toBeGreaterThan(0);
    }
  });

  it('as tools citadas nos casos existem no catálogo servido', () => {
    for (const item of cases().positive) {
      const names = splitTools(item.tools_triggered as string);
      expect(names.length).toBeGreaterThan(0);
      for (const name of names) expect(servedToolNames).toContain(name);
    }
  });

  it('release notes presentes; vídeo fora do pacote sem DEMO_RECORDING_URL', () => {
    const publication = openai(plugin).publication as Json;
    expect((publication.release_notes as string).trim().length).toBeGreaterThan(0);
    expect(review().demo_recording_url).toBeUndefined();
  });

  it('o vídeo entra no ZIP quando o dono passa DEMO_RECORDING_URL', () => {
    const { zip } = buildZip({ DEMO_RECORDING_URL: 'https://example.com/fatia-demo' });
    const withVideo = JSON.parse(readFileSync(join(extract(zip), 'plugin.json'), 'utf8')) as Json;
    expect((openai(withVideo).review as Json).demo_recording_url).toBe(
      'https://example.com/fatia-demo',
    );
  });

  it('recusa DEMO_RECORDING_URL que não é HTTPS', () => {
    expect(() => buildZip({ DEMO_RECORDING_URL: 'http://example.com/x' })).toThrow();
  });

  it('só Brasil, e sem venda', () => {
    expect((openai(plugin).publication as Json).countries).toEqual(['BR']);
    expect(review().commerce).toBe(false);
  });

  it('traduções, se houver, nos limites', () => {
    const translations = ((openai(plugin).publication as Json).translations ?? {}) as Record<
      string,
      { subtitle?: string; description?: string }
    >;
    for (const t of Object.values(translations)) {
      if (t.subtitle != null) {
        expect(t.subtitle.length).toBeLessThanOrEqual(30);
        expect(oneLine(t.subtitle)).toBe(true);
      }
      if (t.description != null) expect(t.description.length).toBeLessThanOrEqual(4000);
    }
  });
});

describe('mcp.json', () => {
  it('um servidor, streamable HTTP, em produção, com OAuth por DCR', () => {
    expect(mcp.$schema).toBe('https://agent-plugins.org/schemas/1.0.0/mcp.schema.json');
    const servers = mcp.mcpServers as Record<string, Json>;
    expect(Object.keys(servers)).toEqual(['fatia']);
    expect(servers.fatia).toEqual({
      type: 'streamable-http',
      url: 'https://api.fat.ia.br/mcp',
      extensions: {
        'com.openai': {
          auth: {
            type: 'oauth',
            authorizationUrl: 'https://api.fat.ia.br/oauth/authorize',
            tokenUrl: 'https://api.fat.ia.br/oauth/token',
            registrationUrl: 'https://api.fat.ia.br/oauth/register',
            client: { mode: 'dcr' },
          },
        },
      },
    });
  });

  it('as rotas de OAuth citadas são as do facade', () => {
    const facade = readFileSync(
      resolve(REPO_ROOT, 'apps/api/src/auth/oauth-facade.controller.ts'),
      'utf8',
    );
    const discovery = readFileSync(
      resolve(REPO_ROOT, 'apps/api/src/auth/oauth-discovery.controller.ts'),
      'utf8',
    );
    expect(facade).toMatch(/@Controller\('oauth'\)/);
    for (const route of ['authorize', 'token', 'register']) {
      expect(facade).toMatch(new RegExp(`@(Get|Post)\\('${route}'\\)`));
      expect(discovery).toContain(`/oauth/${route}`);
    }
  });
});

describe('skill', () => {
  const skillPath = () => join(extracted, 'skills/fatia-daily-log/SKILL.md');

  it('front matter com name e description, corpo não vazio', () => {
    const text = readFileSync(skillPath(), 'utf8');
    const match = /^---\n([\s\S]*?)\n---\n([\s\S]+)$/.exec(text);
    expect(match).not.toBeNull();
    const [, front, body] = match as RegExpExecArray;
    const name = /^name:\s*(.+)$/m.exec(front)?.[1].trim();
    const description = /^description:\s*(.+)$/m.exec(front)?.[1].trim();
    expect(name).toBe('fatia-daily-log');
    expect(`${plugin.name as string}:${name}`.length).toBeLessThanOrEqual(64);
    expect(description?.length).toBeGreaterThan(0);
    expect(description?.length).toBeLessThanOrEqual(1024);
    expect(body.trim().length).toBeGreaterThan(0);
  });

  it('toda tool citada na skill existe no catálogo servido', () => {
    const text = readFileSync(skillPath(), 'utf8');
    const cited = [...text.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map((m) => m[1]);
    expect(cited.length).toBeGreaterThan(0);
    for (const name of cited) expect(servedToolNames).toContain(name);
  });
});

describe('fontes do pacote', () => {
  it('o build só lê arquivos de chatgpt/ e os ícones do site', () => {
    const script = readFileSync(join(PLUGIN_DIR, 'build-zip.sh'), 'utf8');
    const copied = [...script.matchAll(/\$REPO_ROOT\/([\w./-]+)/g)].map((m) => m[1]);
    for (const source of copied) {
      expect(relative(REPO_ROOT, resolve(REPO_ROOT, source))).toMatch(
        /^(chatgpt\/|apps\/site\/public\/icons\/)/,
      );
    }
  });
});
