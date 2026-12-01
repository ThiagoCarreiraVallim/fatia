import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Habit, HabitsToday, LibraryHabit, WeekSummary } from '@fatia/api-client';

const api = vi.hoisted(() => ({
  today: vi.fn(),
  library: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  log: vi.fn(),
  accept: vi.fn(),
  decline: vi.fn(),
  week: vi.fn(),
  checkin: vi.fn(),
  mine: vi.fn(),
  push: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: api.toast }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: api.push }) }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    habitsApi: {
      today: api.today,
      library: api.library,
      get: api.get,
      create: api.create,
      update: api.update,
      remove: api.remove,
      log: api.log,
      accept: api.accept,
      decline: api.decline,
    },
    weekApi: { get: api.week },
    checkinApi: { ...actual.checkinApi, checkin: api.checkin, mine: api.mine },
  };
});

import { HabitsScreen } from '../habits-screen';
import { HabitFormScreen } from '../habit-form-screen';
import { WeekScreen } from '../../week/week-screen';
import { CheckinLinkScreen } from '../../checkin/checkin-screen';

const H = (over: Partial<Habit>): Habit => ({
  id: 'h1',
  name: 'Alongar',
  emoji: '🧘',
  kind: 'BOOLEAN',
  target: null,
  unit: null,
  frequency: 'DAILY',
  weekdays: [],
  timesPerWeek: null,
  status: 'ACTIVE',
  targetLabel: null,
  frequencyLabel: 'Todo dia',
  libraryKey: null,
  from: null,
  reminder: null,
  suggestedReminderTime: null,
  today: { date: '2026-11-30', value: 0, done: false, due: true },
  week: { done: 1, goal: 7 },
  ...over,
});

const TODAY = (items: Habit[], pending: Habit[] = []): HabitsToday => ({
  date: '2026-11-30',
  weekStart: '2026-11-30',
  items,
  pending,
  done: items.filter((h) => h.today.done && h.today.due).length,
  due: items.filter((h) => h.today.due).length,
  message: 'Um toque marca o hábito como feito',
});

const LIB: LibraryHabit[] = [
  {
    key: 'alongar',
    name: 'Alongar',
    emoji: '🧘',
    kind: 'DURATION',
    target: 10,
    unit: 'min',
    frequency: 'DAILY',
    weekdays: [],
    timesPerWeek: null,
    reminderMinute: 19 * 60,
  },
];

function renderIt(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('hábitos na web (#390, Al-S2)', () => {
  afterEach(() => vi.clearAllMocks());

  it('marca em um toque, troca o contador antes da resposta e mostra o sino', async () => {
    const h = H({ reminder: { id: 'r', time: '19:00', enabled: true } });
    api.today.mockResolvedValue(TODAY([h, H({ id: 'h2', name: 'Ler' })]));
    api.library.mockResolvedValue(LIB);
    let resolve: (x: Habit) => void = () => undefined;
    api.log.mockReturnValue(new Promise<Habit>((r) => (resolve = r)));
    renderIt(<HabitsScreen />);

    expect(await screen.findByText('0 de 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Lembrete às 19:00')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Alongar: marcar como feito' }));
    expect(api.log).toHaveBeenCalledWith('h1', '2026-11-30', 1);
    expect(screen.getByText('1 de 2')).toBeInTheDocument();
    resolve({ ...h, today: { ...h.today, value: 1, done: true } });
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Alongar: feito' })).toBeInTheDocument(),
    );
  });

  it('o hábito da equipe: selo, aceitar e recusar sem motivo', async () => {
    const p = H({
      id: 'p1',
      status: 'PENDING',
      from: { name: 'Helena Costa', community: 'Academia Demo' },
    });
    api.today.mockResolvedValue(TODAY([], [p]));
    api.library.mockResolvedValue([]);
    api.decline.mockResolvedValue({ declined: true });
    renderIt(<HabitsScreen />);

    expect(
      await screen.findByText('Da Helena · Academia Demo, você pode ajustar ou recusar'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajustar' })).toHaveAttribute(
      'href',
      '/habits/p1?accept=1',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Recusar' }));
    const d = await screen.findByRole('dialog');
    expect(d).toHaveTextContent('A equipe vê só que você recusou');
    await userEvent.click(within(d).getByRole('button', { name: 'Recusar' }));
    await waitFor(() => expect(api.decline).toHaveBeenCalledWith('p1'));
  });

  it('criar da biblioteca já vem preenchido, com a meta digitável e o lembrete sugerido', async () => {
    api.library.mockResolvedValue(LIB);
    api.create.mockResolvedValue(H({}));
    renderIt(<HabitFormScreen from="alongar" />);

    expect(await screen.findByLabelText('Nome')).toHaveValue('Alongar');
    const meta = screen.getByLabelText('Meta do dia');
    expect(meta).toHaveValue('10');
    await userEvent.clear(meta);
    await userEvent.type(meta, '15');
    expect(screen.getByLabelText('Hora do lembrete')).toHaveValue('19:00');
    await userEvent.click(screen.getByRole('button', { name: 'Criar hábito' }));
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Alongar',
          kind: 'DURATION',
          target: 15,
          reminderTime: '19:00',
          libraryKey: 'alongar',
        }),
      ),
    );
    expect(api.push).toHaveBeenCalledWith('/habits');
  });

  it('do zero: sem nome não salva, e dias da semana pedem ao menos um dia', async () => {
    renderIt(<HabitFormScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Criar hábito' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Dê um nome ao hábito');
    await userEvent.type(screen.getByLabelText('Nome'), 'Correr');
    await userEvent.click(screen.getByRole('radio', { name: 'Dias da semana' }));
    await userEvent.click(screen.getByRole('button', { name: 'Criar hábito' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha pelo menos um dia');
    await userEvent.click(screen.getByRole('button', { name: 'Segunda' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sexta' }));
    await userEvent.click(screen.getByRole('button', { name: 'Criar hábito' }));
    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith(
        expect.objectContaining({ frequency: 'WEEKDAYS', weekdays: [1, 5], reminderTime: null }),
      ),
    );
    expect(api.create).toHaveBeenCalledTimes(1);
  });
});

const WEEK: WeekSummary = {
  weekStart: '2026-11-30',
  weekEnd: '2026-12-06',
  activeDays: 1,
  totalDays: 7,
  days: Array.from({ length: 7 }, (_, i) => ({
    date: `2026-12-0${i}`.replace('2026-12-00', '2026-11-30'),
    active: i === 0,
    future: i > 0,
    meal: i === 0,
    workout: i === 0,
    water: false,
    steps: false,
    habit: i === 0,
    visit: i === 0,
  })),
  previous: {
    weekStart: '2026-11-23',
    weekEnd: '2026-11-29',
    activeDays: 0,
    workouts: 0,
    habitsDone: 0,
  },
  habits: { done: 1, goal: 7, items: [] },
  visits: { count: 1 },
  summary: '1 dia ativo, 1 a mais que na semana passada.',
  nutrition: { avgKcal: 1800, avgProteinG: 90, daysOnTrack: 1 },
  workouts: { completed: 1, target: 3, sessions: [] },
  cardio: { sessionCount: 0, totalDurationSeconds: 0, totalDistanceMeters: 0 },
  steps: { totalSteps: 0, avgDaily: 0, daysWithGoalReached: 0, target: null },
  weight: { startKg: 70, currentKg: 70, deltaKg: 0 },
};

describe('Sua semana na web (#390, Al-S1)', () => {
  it('mostra dias ativos, a frase, os temas e o card desligado até a #392; nunca kcal nem peso', async () => {
    api.week.mockResolvedValue(WEEK);
    const { container } = renderIt(<WeekScreen />);
    expect(await screen.findByText('1/7 dias ativos')).toBeInTheDocument();
    expect(screen.getByText('30 nov a 6 dez')).toBeInTheDocument();
    expect(screen.getByText(WEEK.summary)).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Por tema' })).getByText('Hábitos'),
    ).toBeInTheDocument();
    expect(screen.getByText('Academia')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Criar card para o Instagram/ })).toBeDisabled();
    expect(screen.getByText('em breve')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/kcal|1800|70 kg/);
  });
});

describe('check-in pelo link do QR (#390, Al-S5)', () => {
  const G = '11111111-1111-4111-8111-111111111111';

  it('registra uma vez e mostra a visita, o aviso e o atalho do treino', async () => {
    api.checkin.mockResolvedValue({
      visitId: 'v',
      community: { id: G, name: 'Academia Demo' },
      at: '2026-11-30T21:04:00Z',
      time: '18:04',
      nthInMonth: 9,
      alreadyRegistered: false,
      source: 'QR',
    });
    renderIt(<CheckinLinkScreen id={G} token="qr-de-teste" />);
    expect(await screen.findByText('Visita registrada')).toBeInTheDocument();
    expect(screen.getByText('Academia Demo · 18:04 · 9ª no mês')).toBeInTheDocument();
    expect(screen.getByText(/registro da academia/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Começar treino de hoje' })).toHaveAttribute(
      'href',
      '/workout',
    );
    expect(api.checkin).toHaveBeenCalledTimes(1);
    expect(api.checkin).toHaveBeenCalledWith(G, 'qr-de-teste');
  });

  it('link sem token não chama a API', () => {
    renderIt(<CheckinLinkScreen id={G} />);
    expect(screen.getByText('Este link não é um check-in')).toBeInTheDocument();
    expect(api.checkin).not.toHaveBeenCalled();
  });
});
