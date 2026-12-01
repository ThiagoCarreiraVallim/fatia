// Monta as capturas das lojas (#417) a partir de prints reais do app.
//
// Uso: node scripts/store-screenshots.mjs <pasta-dos-prints> <saída>
//
// A pasta dos prints tem `hoje.png`, `voz.png` e `desafio.png`, tirados do
// emulador Android (1080×2400) com a conta de demonstração num banco
// descartável (docs/LOJAS.md). Cada captura recorta só a área do app (sem a
// barra de status nem a de navegação do Android) e põe o título da prancha
// Ex-07 em cima. Nenhum pixel de tela é desenhado aqui: o que aparece no
// "celular" é o print, sem retoque (Apple 2.3.3).
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [src, out] = process.argv.slice(2);
if (!src || !out) {
  console.error('Uso: node scripts/store-screenshots.mjs <pasta-dos-prints> <saída>');
  process.exit(1);
}
mkdirSync(out, { recursive: true });

const fonts = resolve(import.meta.dirname, '..', 'apps/web/src/app/fonts');
const font = (f) => `data:font/woff2;base64,${readFileSync(resolve(fonts, f)).toString('base64')}`;

/** Ordem e textos da prancha Ex-07. `crop`: faixa vertical do print (px do 1080×2400). */
const SHOTS = [
  {
    id: '01-hoje',
    file: 'hoje.png',
    title: 'Registre em segundos',
    sub: 'Foto, voz ou busca',
    crop: [130, 1450],
  },
  {
    id: '02-voz',
    file: 'voz.png',
    title: 'Fale e a IA registra',
    sub: 'Você confere antes de gravar',
    crop: [130, 2300],
  },
  {
    id: '03-desafios',
    file: 'desafio.png',
    title: 'Desafios com a sua academia',
    sub: 'Constância, nunca peso',
    crop: [130, 1600],
  },
];

/** Tamanhos exigidos (px, retrato). iPad fica de fora: o app não roda em tablet no iOS. */
const SIZES = [
  { id: 'ios-6.9', w: 1320, h: 2868 },
  { id: 'ios-6.5', w: 1284, h: 2778 },
  { id: 'android-phone', w: 1080, h: 1920 },
  { id: 'android-tablet-7', w: 1200, h: 1920 },
  { id: 'android-tablet-10', w: 1600, h: 2560 },
];

function page(shot, size) {
  const img = readFileSync(resolve(src, shot.file)).toString('base64');
  const [top, bottom] = shot.crop;
  const cropH = bottom - top;
  // O "celular" ocupa ~78% da largura, limitado pela altura que sobra do título.
  const unit = size.w / 1080;
  const titleBlock = 420 * unit;
  const maxPhoneH = size.h - titleBlock - 120 * unit;
  const phoneW = Math.min(size.w * 0.78, (maxPhoneH * 1080) / cropH);
  const scale = phoneW / 1080;
  return `<!doctype html><html><head><style>
@font-face{font-family:Sora;src:url(${font('sora-latin.woff2')}) format('woff2');font-weight:100 900}
@font-face{font-family:Manrope;src:url(${font('manrope-latin.woff2')}) format('woff2');font-weight:100 900}
*{box-sizing:border-box}html,body{margin:0}
body{width:${size.w}px;height:${size.h}px;background:#0a0a0a;color:#f2f2ee;display:flex;flex-direction:column;align-items:center;overflow:hidden;
  background-image:radial-gradient(ellipse at 50% 85%,rgba(44,229,0,.16),transparent 60%)}
.t{margin-top:${150 * unit}px;font-family:Sora;font-weight:700;font-size:${78 * unit}px;letter-spacing:-.02em;line-height:1.08;text-align:center;padding:0 ${70 * unit}px}
.s{margin-top:${22 * unit}px;font-family:Manrope;font-weight:500;font-size:${40 * unit}px;color:#b9c4b0;text-align:center}
.w{flex:1;display:flex;align-items:flex-start;justify-content:center;padding-bottom:${60 * unit}px}
.p{margin-top:${40 * unit}px;width:${phoneW + 2 * 22 * scale}px;padding:${22 * scale}px;border-radius:${110 * scale}px;background:#1d1d1d;
  box-shadow:0 ${60 * unit}px ${120 * unit}px -${40 * unit}px rgba(0,0,0,.7)}
.v{width:${phoneW}px;height:${cropH * scale}px;border-radius:${90 * scale}px;overflow:hidden;background:#131313 url(data:image/png;base64,${img}) no-repeat;
  background-size:${phoneW}px auto;background-position:0 -${top * scale}px}
</style></head><body><div class="t">${shot.title}</div><div class="s">${shot.sub}</div><div class="w"><div class="p"><div class="v"></div></div></div></body></html>`;
}

const browser = await chromium.launch();
for (const size of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h } });
  const p = await ctx.newPage();
  mkdirSync(resolve(out, size.id), { recursive: true });
  for (const shot of SHOTS) {
    await p.setContent(page(shot, size), { waitUntil: 'load' });
    await p.evaluate(() => globalThis.document.fonts.ready);
    const file = resolve(out, size.id, `${shot.id}.png`);
    await p.screenshot({ path: file, type: 'png' });
    console.log('ok', file);
  }
  await ctx.close();
}
await browser.close();
