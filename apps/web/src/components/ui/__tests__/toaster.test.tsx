import { act, render, screen } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '../toaster';
import { toastsToDismiss } from '../toast-queue';

/**
 * #542 (o #471 do app na web): um toast por vez. O novo não entra por cima do
 * que está na tela, empilhado; o anterior sai e o novo entra de cima.
 */
describe('fila do toast (#542)', () => {
  it('vale o mais novo: os outros saem', () => {
    // O `useSonner` lista do mais novo para o mais velho.
    expect(toastsToDismiss([{ id: 3 }, { id: 2 }, { id: 1 }])).toEqual([2, 1]);
  });

  it('com um só, nada sai', () => {
    expect(toastsToDismiss([{ id: 'a' }])).toEqual([]);
    expect(toastsToDismiss([])).toEqual([]);
  });
});

describe('Toaster (#542)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    act(() => {
      toast.dismiss();
      vi.runAllTimers();
    });
    vi.useRealTimers();
  });

  it('o segundo toast tira o primeiro da tela, em vez de empilhar', () => {
    render(<Toaster />);
    act(() => {
      toast('Supino encerrado', { action: { label: 'Desfazer', onClick: () => undefined } });
      vi.advanceTimersByTime(50);
    });
    expect(screen.getByText('Supino encerrado')).toBeInTheDocument();

    act(() => {
      toast('Série registrada');
      vi.advanceTimersByTime(50);
    });
    // A saída do anterior é animada; depois dela, só o novo fica.
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByText('Série registrada')).toBeInTheDocument();
    expect(screen.queryByText('Supino encerrado')).not.toBeInTheDocument();
  });
});
