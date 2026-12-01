import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HabitSendStatusView, HabitTemplate, MyGroup } from '@fatia/api-client';
import { grupo, renderWithClient } from '../../__tests__/helpers';

const ctx = vi.hoisted(() => ({ group: null as MyGroup | null, toast: vi.fn() }));
vi.mock('@/components/org/org-shell', () => ({ useOrgGroup: () => ctx.group }));
vi.mock('sonner', () => ({ toast: ctx.toast }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    groupHabitsApi: {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      recipients: vi.fn(),
      send: vi.fn(),
      status: vi.fn(),
    },
  };
});

import { groupHabitsApi } from '@fatia/api-client';
import OrgHabitsPage from '../page';

const modelo = (p: Partial<HabitTemplate> & { id: string; name: string }): HabitTemplate => ({
  source: 'community',
  emoji: null,
  kind: 'BOOLEAN',
  target: null,
  unit: null,
  frequency: 'DAILY',
  weekdays: [],
  timesPerWeek: null,
  reminderTime: null,
  targetLabel: null,
  frequencyLabel: 'todo dia',
  sentCount: 0,
  ...p,
});

const AGUA = modelo({
  id: 'library:water',
  source: 'library',
  name: 'Beber água',
  emoji: '💧',
  kind: 'COUNT',
  target: 8,
  unit: 'copos',
  targetLabel: '8 copos',
});
const ALONGAR = modelo({
  id: 'library:stretch',
  source: 'library',
  name: 'Alongar',
  kind: 'DURATION',
  target: 10,
  unit: 'min',
  frequency: 'TIMES_PER_WEEK',
  timesPerWeek: 3,
  targetLabel: '10 min',
  frequencyLabel: '3 vezes por semana',
});
const LEITURA = modelo({ id: 'c1', name: 'Ler antes de dormir', sentCount: 2 });

const STATUS: HabitSendStatusView = {
  template: modelo({ id: 'novo', name: 'Alongar 10 min' }),
  rows: [
    {
      membershipId: 'm1',
      name: 'Ana Dias',
      status: 'ACCEPTED',
      week: { done: 2, goal: 3 },
      notShared: false,
      sentAt: '2026-11-30T12:00:00Z',
    },
    {
      membershipId: 'm2',
      name: 'Bia Lopes',
      status: 'ACCEPTED',
      week: null,
      notShared: true,
      sentAt: '2026-11-30T12:00:00Z',
    },
    {
      membershipId: 'm3',
      name: 'Caio Reis',
      status: 'NOT_OPENED',
      week: null,
      notShared: false,
      sentAt: '2026-11-30T12:00:00Z',
    },
  ],
  averagePercent: null,
  sharingCount: 1,
};

function abrir(p: Partial<MyGroup> = {}) {
  ctx.group = grupo({ actions: undefined, ...p });
  vi.mocked(groupHabitsApi.list).mockResolvedValue({
    library: [AGUA, ALONGAR],
    community: [LEITURA],
  });
  vi.mocked(groupHabitsApi.create).mockImplementation(async (_g, input) =>
    modelo({ id: 'novo', name: input.name }),
  );
  vi.mocked(groupHabitsApi.update).mockImplementation(async (_g, id, input) =>
    modelo({ id, name: input.name ?? 'x' }),
  );
  vi.mocked(groupHabitsApi.remove).mockResolvedValue({ deleted: true });
  vi.mocked(groupHabitsApi.recipients).mockResolvedValue([
    { membershipId: 'm1', name: 'Ana Dias', alreadyHas: false },
    { membershipId: 'm2', name: 'Bia Lopes', alreadyHas: false },
    { membershipId: 'm9', name: 'Duda Melo', alreadyHas: true },
  ]);
  vi.mocked(groupHabitsApi.send).mockResolvedValue({ sent: 2, skipped: 0 });
  vi.mocked(groupHabitsApi.status).mockResolvedValue(STATUS);
  return renderWithClient(<OrgHabitsPage />);
}

describe('painel › hábitos (#390, Pn-34 e Pn-34b)', () => {
  afterEach(() => vi.clearAllMocks());

  it('biblioteca em duas abas: da comunidade e padrão', async () => {
    abrir();
    expect(screen.getByRole('heading', { level: 1, name: 'Hábitos' })).toBeInTheDocument();
    const abas = await screen.findByRole('tablist', { name: 'Biblioteca de hábitos' });
    expect(within(abas).getByRole('tab', { name: /Da comunidade/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('button', { name: /Ler antes de dormir/ })).toHaveTextContent(
      'enviado para 2',
    );
    await userEvent.click(within(abas).getByRole('tab', { name: /Biblioteca padrão/ }));
    expect(screen.getByRole('button', { name: /Beber água/ })).toHaveTextContent('8 copos');
    expect(screen.getByRole('button', { name: /Alongar/ })).toHaveTextContent('3 vezes por semana');
  });

  it('escolher da biblioteca, personalizar e enviar: cria na comunidade e manda o id novo', async () => {
    abrir();
    await userEvent.click(await screen.findByRole('tab', { name: /Biblioteca padrão/ }));
    await userEvent.click(screen.getByRole('button', { name: /Alongar/ }));

    const nome = screen.getByLabelText('Nome');
    expect(nome).toHaveValue('Alongar');
    expect(screen.getByRole('radio', { name: 'Vezes por semana' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await userEvent.clear(nome);
    await userEvent.type(nome, 'Alongar 10 min');
    const vezes = screen.getByLabelText('vezes por semana');
    await userEvent.clear(vezes);
    await userEvent.type(vezes, '4');
    await userEvent.click(screen.getByRole('switch', { name: 'Sugerir lembrete' }));
    expect(screen.getByLabelText('Hora do lembrete')).toHaveValue('19:00');

    await userEvent.click(screen.getByRole('button', { name: 'Enviar para alunos' }));
    await waitFor(() =>
      expect(groupHabitsApi.create).toHaveBeenCalledWith('g1', {
        name: 'Alongar 10 min',
        emoji: null,
        kind: 'DURATION',
        target: 10,
        unit: 'min',
        frequency: 'TIMES_PER_WEEK',
        weekdays: [],
        timesPerWeek: 4,
        reminderTime: '19:00',
      }),
    );

    // Quem já tem aparece, mas não entra no "Todos".
    const alunos = await screen.findByRole('list', { name: 'Alunos' });
    expect(within(alunos).getByText('Duda Melo').closest('li')).toHaveTextContent('já tem');
    expect(groupHabitsApi.recipients).toHaveBeenCalledWith('g1', 'novo');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Todos' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar para 2 alunos' }));
    await waitFor(() =>
      expect(groupHabitsApi.send).toHaveBeenCalledWith('g1', 'novo', ['m1', 'm2']),
    );

    // O estado "Enviado": estado e constância; média só com 5 ou mais.
    expect(await screen.findByText('Enviado para 3 alunos')).toBeInTheDocument();
    const tabela = screen.getByRole('table');
    expect(within(tabela).getByText('Ana Dias').closest('tr')).toHaveTextContent('aceitou2 de 3');
    expect(within(tabela).getByText('Bia Lopes').closest('tr')).toHaveTextContent(
      'não compartilha',
    );
    expect(within(tabela).getByText('Caio Reis').closest('tr')).toHaveTextContent('não abriu—');
    expect(screen.queryByText(/constância média/)).toBeNull();
    expect(screen.getByText(/só aparece de quem libera Hábitos/)).toBeInTheDocument();
    expect(screen.getByText(/Cada leitura fica registrada/)).toBeInTheDocument();
  });

  it('a média aparece quando a API manda (5 ou mais compartilhando)', async () => {
    abrir();
    vi.mocked(groupHabitsApi.status).mockResolvedValue({
      ...STATUS,
      averagePercent: 78,
      sharingCount: 5,
    });
    await userEvent.click(await screen.findByRole('button', { name: /Ler antes de dormir/ }));
    await userEvent.click(screen.getByRole('button', { name: /Ver envio/ }));
    expect(await screen.findByText('78%')).toBeInTheDocument();
    expect(screen.getByText('constância média de quem compartilha Hábitos')).toBeInTheDocument();
    expect(groupHabitsApi.status).toHaveBeenCalledWith('g1', 'c1');
  });

  it('editar e apagar o modelo da comunidade', async () => {
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: /Ler antes de dormir/ }));
    const nome = screen.getByLabelText('Nome');
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await userEvent.type(nome, ' 20 min');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(groupHabitsApi.update).toHaveBeenCalledWith(
        'g1',
        'c1',
        expect.objectContaining({ name: 'Ler antes de dormir 20 min', kind: 'BOOLEAN' }),
      ),
    );
    expect(groupHabitsApi.create).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Apagar' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(groupHabitsApi.remove).toHaveBeenCalledWith('g1', 'c1'));
  });

  it('hábito próprio: editor vazio, pede o nome e cria na comunidade', async () => {
    abrir();
    await userEvent.click(await screen.findByRole('button', { name: 'Hábito próprio' }));
    expect(screen.getByLabelText('Nome')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar na comunidade' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Dê um nome ao hábito');
    expect(groupHabitsApi.create).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Nome'), 'Dormir antes das 23h');
    await userEvent.click(screen.getByRole('radio', { name: 'Dias da semana' }));
    await userEvent.click(screen.getByRole('button', { name: 'Segunda' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quarta' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar na comunidade' }));
    await waitFor(() =>
      expect(groupHabitsApi.create).toHaveBeenCalledWith(
        'g1',
        expect.objectContaining({
          name: 'Dormir antes das 23h',
          kind: 'BOOLEAN',
          frequency: 'WEEKDAYS',
          weekdays: [1, 3],
          reminderTime: null,
        }),
      ),
    );
  });

  it('quem não manda hábito (admin) vê o porquê, sem chamar a API', () => {
    abrir({ role: 'ADMIN' });
    expect(screen.getByText('Hábitos é de quem acompanha alunos')).toBeInTheDocument();
    expect(groupHabitsApi.list).not.toHaveBeenCalled();
  });
});
