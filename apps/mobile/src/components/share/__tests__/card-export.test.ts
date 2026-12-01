import { describe, expect, it, vi } from 'vitest';
import { exportCard, exportMessage, type CardExportDeps } from '../card-export';

function deps(over: Partial<CardExportDeps> = {}): CardExportDeps {
  return {
    writePng: vi.fn(() => 'file:///cache/fatia-dia.png'),
    shareAvailable: vi.fn(async () => true),
    share: vi.fn(async () => undefined),
    saveToGallery: vi.fn(async () => true),
    ...over,
  };
}

describe('exportar o card no app (#392)', () => {
  it('Stories abre a folha com o PNG', async () => {
    const d = deps();
    expect(await exportCard('stories', 'b64', 'fatia-dia.png', d)).toBe('shared');
    expect(d.writePng).toHaveBeenCalledWith('b64', 'fatia-dia.png');
    expect(d.share).toHaveBeenCalledWith('file:///cache/fatia-dia.png', 'Compartilhar nos Stories');
    expect(d.saveToGallery).not.toHaveBeenCalled();
  });

  it('Salvar grava na galeria', async () => {
    const d = deps();
    expect(await exportCard('save', 'b64', 'f.png', d)).toBe('saved');
    expect(d.share).not.toHaveBeenCalled();
    expect(exportMessage('save', 'saved')).toBe('Imagem salva na galeria');
  });

  it('Salvar sem permissão (ou no Expo Go sem galeria) cai na folha do sistema', async () => {
    const d = deps({ saveToGallery: vi.fn(async () => Promise.reject(new Error('sem módulo'))) });
    expect(await exportCard('save', 'b64', 'f.png', d)).toBe('shared');
    expect(d.share).toHaveBeenCalled();
    expect(exportMessage('save', 'shared')).toBe(
      'Sem acesso à galeria: escolha onde guardar a imagem.',
    );
  });

  it('sem folha no aparelho, avisa', async () => {
    const d = deps({ shareAvailable: vi.fn(async () => false) });
    expect(await exportCard('more', 'b64', 'f.png', d)).toBe('unavailable');
    expect(exportMessage('more', 'unavailable')).toMatch(/não tem como/);
  });
});
