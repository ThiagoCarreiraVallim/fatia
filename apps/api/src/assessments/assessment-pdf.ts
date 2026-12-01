/**
 * O PDF da comparação (Al-G4, "Baixar PDF da comparação"; Pn-05b, "PDF para a
 * Ana"). Gerado a cada baixa e nunca guardado (#383).
 *
 * Escrito à mão, sem dependência: é uma tabela de texto em Helvetica, que todo
 * leitor de PDF já tem, com a codificação WinAnsi para os acentos do
 * português. Caractere fora dela vira "?" em vez de quebrar o arquivo.
 */

export interface PdfRow {
  label: string;
  unit: string;
  a: number | null;
  b: number | null;
  diff: number | null;
}

export interface ComparisonPdfInput {
  name: string;
  dateA: string;
  dateB: string;
  rows: PdfRow[];
  generatedOn: string;
}

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 50;
const ROW_H = 20;
const COLS = [MARGIN, 270, 370, 470];

const num = (n: number) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: 2, useGrouping: false });
const withUnit = (n: number | null, unit: string) => (n === null ? '-' : `${num(n)} ${unit}`);
const signed = (n: number | null, unit: string) =>
  n === null ? '-' : `${n > 0 ? '+' : n < 0 ? '-' : ''}${num(Math.abs(n))} ${unit}`;

/** Texto de PDF em WinAnsi: escapa os delimitadores e troca o que não cabe. */
function pdfString(s: string): string {
  let out = '';
  for (const ch of s.replace(/\u2212/g, '-')) {
    const code = ch.codePointAt(0)!;
    const c = code < 32 || (code > 126 && code < 160) || code > 255 ? '?' : ch;
    out += c === '(' || c === ')' || c === '\\' ? `\\${c}` : c;
  }
  return `(${out})`;
}

function text(x: number, y: number, size: number, s: string, bold = false): string {
  return `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td ${pdfString(s)} Tj ET`;
}

function pages(input: ComparisonPdfInput): string[] {
  const out: string[] = [];
  let ops: string[] = [];
  let y = PAGE_H - MARGIN;

  const header = (first: boolean) => {
    if (first) {
      ops.push(text(MARGIN, y, 18, 'Comparação de avaliações', true));
      y -= 26;
      ops.push(text(MARGIN, y, 12, input.name));
      y -= 18;
      ops.push(text(MARGIN, y, 10, `A: ${input.dateA}   B: ${input.dateB}`));
      y -= 30;
    }
    ['Medida', 'A', 'B', 'Diferença'].forEach((h, i) => ops.push(text(COLS[i]!, y, 10, h, true)));
    y -= 8;
    ops.push(`${MARGIN} ${y} m ${PAGE_W - MARGIN} ${y} l S`);
    y -= ROW_H - 6;
  };
  const footer = () => {
    ops.push(
      text(
        MARGIN,
        MARGIN - 10,
        8,
        `Gerado em ${input.generatedOn} pelo Fatia. Estimativas para acompanhar a própria evolução, não diagnóstico.`,
      ),
    );
    out.push(ops.join('\n'));
    ops = [];
    y = PAGE_H - MARGIN;
  };

  header(true);
  for (const r of input.rows) {
    if (y < MARGIN + 30) {
      footer();
      header(false);
    }
    ops.push(text(COLS[0]!, y, 10, r.label));
    ops.push(text(COLS[1]!, y, 10, withUnit(r.a, r.unit)));
    ops.push(text(COLS[2]!, y, 10, withUnit(r.b, r.unit)));
    ops.push(text(COLS[3]!, y, 10, signed(r.diff, r.unit)));
    y -= ROW_H;
  }
  if (input.rows.length === 0) ops.push(text(MARGIN, y, 10, 'Nenhuma medida nas duas datas.'));
  footer();
  return out;
}

export function comparisonPdf(input: ComparisonPdfInput): Buffer {
  const contents = pages(input);
  // 1 catálogo, 2 páginas, 3 e 4 fontes, depois (página, conteúdo) por página.
  const objects: string[] = [];
  const pageIds = contents.map((_, i) => 5 + i * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  contents.forEach((stream, i) => {
    const pageId = pageIds[i]!;
    const length = Buffer.byteLength(stream, 'latin1');
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    objects[pageId + 1] = `<< /Length ${length} >>\nstream\n${stream}\nendstream`;
  });

  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(body, 'latin1');
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(body, 'latin1');
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    body += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}
