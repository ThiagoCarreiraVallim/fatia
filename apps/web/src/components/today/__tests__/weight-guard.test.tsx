import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { progressApi } from '@fatia/api-client';
import { WeightSheet } from '../weight-sheet';
import { weightProgress } from './fixture';

it('protege o ajuste de peso ao apertar Esc e mantém o valor ao continuar', async () => {
  const weight = vi.spyOn(progressApi, 'weight').mockResolvedValue(weightProgress());
  const close = vi.fn();
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <WeightSheet open onOpenChange={close} />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await screen.findByRole('button', { name: 'Salvar 70,2 kg' });
    await user.click(screen.getByRole('button', { name: 'Mais 0,1 kg' }));
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Peso' }), { key: 'Escape' });
    await user.click(await screen.findByRole('button', { name: 'Continuar editando' }));
    expect(await screen.findByRole('button', { name: 'Salvar 70,3 kg' })).toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
  } finally {
    weight.mockRestore();
  }
});

it('preserva o rascunho parcial ao recusar o descarte', async () => {
  const weight = vi.spyOn(progressApi, 'weight').mockResolvedValue(weightProgress());
  const close = vi.fn();
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <WeightSheet open onOpenChange={close} />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await screen.findByRole('button', { name: 'Salvar 70,2 kg' });
    const input = screen.getByRole('textbox', { name: 'Peso (kg)' });
    await user.clear(input);
    await user.type(input, '68,');
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: 'Continuar editando' }));
    expect(screen.getByRole('textbox', { name: 'Peso (kg)' })).toHaveValue('68,');
    expect(close).not.toHaveBeenCalled();
  } finally {
    weight.mockRestore();
  }
});
