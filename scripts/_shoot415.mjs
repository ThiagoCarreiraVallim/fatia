// Prancha | site (#415): prints de página inteira, por dobra e vídeo com rolagem e hover.
// uso: node shoot-boards.mjs board|site <saída> <nome>... (nome: Site-Home, Site-Home-m, ou /academias/ e /academias/@m)
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, unlinkSync, mkdirSync, renameSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const [mode, out, ...names] = process.argv.slice(2);
const CANVAS = '/home/thiago/Documentos/pessoal/fatia/.canvas';
const SITE = process.env.SITE_URL || 'http://127.0.0.1:3215';
const scheme = process.env.SCHEME || 'dark';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/home/thiago/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const name of names) {
  const mobile = name.endsWith('-m') || name.endsWith('@m');
  const vp = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 };
  const slug = (mode === 'board' ? name : 'site' + (name.replace(/@m$/, '').replace(/\//g, '_') || '_') + (mobile ? '-m' : '')) + (scheme === 'light' ? '-light' : '');
  const vdir = join(out, 'video-tmp');
  mkdirSync(vdir, { recursive: true });
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: scheme, recordVideo: { dir: vdir, size: vp } });
  const page = await ctx.newPage();
  let tmp = null;
  if (mode === 'board') {
    const html = readFileSync(resolve(CANVAS, 'project', name + '.dc.html'), 'utf8')
      .replace('./support.js', '../artifact-type/dc-runtime.js')
      .replace(/<link rel="stylesheet" href="\/_blob\/[^"]+">/, '<link rel="stylesheet" href="../canvas.css">');
    tmp = resolve(CANVAS, 'project', `_shot415-${name}.html`);
    writeFileSync(tmp, html);
    await page.goto(`file://${tmp}`, { waitUntil: 'load' }).catch(() => undefined);
  } else {
    await page.goto(SITE + name.replace(/@m$/, ''), { waitUntil: 'load' });
  }
  await sleep(3200); // a entrada do herói, gravada
  // o aviso de cookies da prancha cobre o canto: fecha antes dos prints
  await page.locator('text=Só essenciais').first().click({ timeout: 800 }).catch(() => undefined);
  // o contêiner que rola: a prancha rola dentro de .pvw; o site, na janela
  const scroller = mode === 'board' ? '.pvw' : null;
  const total = await page.evaluate((s) => (s ? document.querySelector(s).scrollHeight : document.documentElement.scrollHeight), scroller);
  // dobras: um print a cada 900px (844 no celular), depois de rolar devagar até lá
  let i = 0;
  for (let y = 0; y < total; y += vp.height) {
    for (let k = 0; k < 6; k++) {
      await page.evaluate(([s, v]) => { const el = s ? document.querySelector(s) : document.scrollingElement; el.scrollTop = v; }, [scroller, y - vp.height + ((k + 1) * vp.height) / 6]);
      await sleep(120);
    }
    await sleep(500);
    await page.screenshot({ path: join(out, `${slug}.fold-${String(++i).padStart(2, '0')}.png`) });
  }
  // hover nos botões e cartões da primeira tela de cada seção
  await page.evaluate((s) => { const el = s ? document.querySelector(s) : document.scrollingElement; el.scrollTop = 0; }, scroller);
  await sleep(600);
  for (const sel of ['a.btn, .btn', 'a.card, .card.hv, article.card', 'nav a']) {
    const els = await page.$$(sel);
    for (const el of els.slice(0, 3)) { try { await el.hover({ timeout: 800 }); await sleep(450); } catch {} }
  }
  // página inteira: a prancha abre o contêiner que rola
  if (scroller) await page.evaluate((s) => { const el = document.querySelector(s); el.style.height = 'auto'; el.style.overflow = 'visible'; }, scroller);
  await sleep(400);
  await page.screenshot({ path: join(out, `${slug}.full.png`), fullPage: true });
  await ctx.close();
  const vids = readdirSync(vdir).filter((f) => f.endsWith('.webm'));
  if (vids[0]) renameSync(join(vdir, vids[0]), join(out, `${slug}.webm`));
  if (tmp) unlinkSync(tmp);
  console.log('ok', slug, total);
}
await browser.close();
