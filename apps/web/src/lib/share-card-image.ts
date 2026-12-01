import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, type ShareCardFonts } from '@fatia/api-client';

/**
 * A imagem do card (#392) é feita no navegador: o SVG vira PNG num canvas, sem
 * mandar dado de saúde ao servidor. As fontes vão embutidas no SVG, porque uma
 * imagem SVG não enxerga as fontes da página.
 */

let fontsPromise: Promise<ShareCardFonts> | null = null;

async function toDataUrl(url: URL): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function loadCardFonts(): Promise<ShareCardFonts> {
  fontsPromise ??= (async () => {
    const base = {
      display: 'Sora',
      body: { 600: 'Manrope', 700: 'Manrope', 800: 'Manrope' } as const,
      weights: true,
    };
    try {
      const [sora, manrope] = await Promise.all([
        toDataUrl(new URL('../app/fonts/sora-latin.woff2', import.meta.url)),
        toDataUrl(new URL('../app/fonts/manrope-latin.woff2', import.meta.url)),
      ]);
      return {
        ...base,
        fontFaceCss:
          `@font-face{font-family:'Sora';src:url(${sora}) format('woff2');font-weight:100 800}` +
          `@font-face{font-family:'Manrope';src:url(${manrope}) format('woff2');font-weight:200 800}`,
      };
    } catch {
      // Sem as fontes, o card sai com a fonte do sistema: melhor que não sair.
      return base;
    }
  })();
  return fontsPromise;
}

export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** O PNG de 1080×1920. */
export async function svgToPng(svg: string): Promise<Blob> {
  const img = new Image();
  img.src = svgDataUrl(svg);
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas indisponível');
  ctx.drawImage(img, 0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png vazio'))), 'image/png'),
  );
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Web Share com o arquivo, quando o navegador deixa (celular). Devolve `false`
 * quando não há, para quem chamou baixar a imagem no lugar.
 */
export async function shareFile(blob: Blob, fileName: string): Promise<boolean> {
  const file = new File([blob], fileName, { type: 'image/png' });
  if (typeof navigator.share !== 'function' || !navigator.canShare?.({ files: [file] })) {
    return false;
  }
  try {
    await navigator.share({ files: [file] });
  } catch (e) {
    // Fechar a folha não é erro.
    if (!(e instanceof DOMException && e.name === 'AbortError')) throw e;
  }
  return true;
}
