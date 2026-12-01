import { comparisonPdf } from '../assessment-pdf';

const pdf = () =>
  comparisonPdf({
    name: 'Ana Exemplo',
    dateA: '12 set 2026',
    dateB: '11 nov 2026',
    rows: [
      { label: 'Peso', unit: 'kg', a: 71.8, b: 70.2, diff: -1.6 },
      { label: 'Cintura', unit: 'cm', a: 80, b: null, diff: null },
      { label: 'Tórax (própria)', unit: 'cm', a: null, b: 92, diff: null },
    ],
    generatedOn: '11 nov 2026',
  });

describe('PDF da comparação', () => {
  it('é um PDF 1.4 inteiro, com a tabela de xref apontando para cada objeto', () => {
    const buf = pdf();
    const text = buf.toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    const startxref = Number(/startxref\s+(\d+)/.exec(text)![1]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
    const offsets = [...text.slice(startxref).matchAll(/^(\d{10}) 00000 n/gm)].map((m) =>
      Number(m[1]),
    );
    expect(offsets.length).toBeGreaterThanOrEqual(5);
    offsets.forEach((o, i) =>
      expect(text.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`),
    );
  });

  it('escreve o nome, as datas e cada medida, com acento em WinAnsi', () => {
    const text = pdf().toString('latin1');
    expect(text).toContain('(Ana Exemplo)');
    expect(text).toContain('(A: 12 set 2026   B: 11 nov 2026)');
    expect(text).toContain('(Peso)');
    expect(text).toContain('(71,8 kg)');
    expect(text).toContain('(-1,6 kg)');
    // "ó" é 0xF3 em WinAnsi: sai como um byte só, e o leitor mostra o acento.
    expect(text).toContain('(T\xf3rax \\(pr\xf3pria\\))');
    expect(text).toContain('/Encoding /WinAnsiEncoding');
  });

  it('o que falta de um lado aparece como travessão, sem diferença', () => {
    const text = pdf().toString('latin1');
    expect(text).toContain('(80 cm)');
    expect(text).toMatch(/\(-\) Tj/);
  });
});
