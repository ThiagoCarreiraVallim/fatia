import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { ReactNode } from 'react';

const api = vi.hoisted(() => ({
  me: vi.fn(),
  updateMe: vi.fn(),
  today: vi.fn(),
  week: vi.fn(),
  listSessions: vi.fn(),
  summary: vi.fn(),
  records: vi.fn(),
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
  svgToPng: vi.fn(),
  shareFile: vi.fn(),
  downloadBlob: vi.fn(),
}));

vi.mock('sonner', () => ({ toast: api.toast }));
vi.mock('@/lib/share-card-image', () => ({
  loadCardFonts: async () => ({
    display: 'Sora',
    body: { 600: 'Manrope', 700: 'Manrope', 800: 'Manrope' },
    weights: true,
  }),
  svgDataUrl: (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`,
  svgToPng: api.svgToPng,
  shareFile: api.shareFile,
  downloadBlob: api.downloadBlob,
}));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    usersApi: { ...actual.usersApi, me: api.me, updateMe: api.updateMe },
    progressApi: { ...actual.progressApi, today: api.today },
    weekApi: { get: api.week },
    workoutApi: {
      ...actual.workoutApi,
      listSessions: api.listSessions,
      getSessionSummary: api.summary,
      listPersonalRecords: api.records,
    },
  };
});

import { ShareCardScreen } from '../share-card-screen';

const days = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-11-${23 + i}`,
  active: true,
  future: false,
  meal: true,
  workout: false,
  water: false,
  steps: false,
  habit: false,
  visit: false,
}));
const WEEK = {
  weekStart: '2026-11-23',
  weekEnd: '2026-11-29',
  isCurrent: true,
  streak: 3,
  activeDays: 7,
  totalDays: 7,
  days,
  previous: {
    weekStart: '',
    weekEnd: '',
    activeDays: 1,
    workouts: 0,
    habitsDone: 0,
    daysOnTrack: 0,
  },
  habits: { done: 0, goal: 0, items: [] },
  visits: { count: 0 },
  summary: '',
  nutrition: { avgKcal: 0, avgProteinG: 0, daysOnTrack: 0 },
  workouts: { completed: 0, target: 0, sessions: [] },
  cardio: { sessionCount: 0, totalDurationSeconds: 0, totalDistanceMeters: 0 },
  steps: { totalSteps: 0, avgDaily: 0, daysWithGoalReached: 0, target: null },
  weight: { startKg: 80, currentKg: 79.4, deltaKg: -0.6 },
};

function renderIt(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const preview = () => screen.getByRole('img', { name: /Prévia do card/ });
const svgOf = () => decodeURIComponent(preview().getAttribute('src')!.split(',')[1]!);

describe('Criar card (#392, Al-S6)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.me.mockResolvedValue({ name: 'Ana Souza', nickname: 'Aninha', shareShowBody: false });
    api.today.mockRejectedValue(new Error('sem hoje'));
    api.week.mockResolvedValue(WEEK);
    api.listSessions.mockResolvedValue([]);
    api.records.mockResolvedValue([]);
    api.updateMe.mockImplementation(async (b: object) => ({ name: 'Ana Souza', ...b }));
    api.svgToPng.mockResolvedValue(new Blob(['png']));
  });

  it('abre no card de origem, com peso escondido por padrão, e a chave mostra na hora', async () => {
    renderIt(<ShareCardScreen initial="week" date="2026-11-23" />);
    await screen.findByRole('img', { name: 'Prévia do card: Semana completa' });
    expect(api.week).toHaveBeenCalledWith('2026-11-23');
    expect(screen.getByText('o card esconde peso e medidas')).toBeInTheDocument();
    expect(svgOf()).not.toContain('0,6 kg');

    await userEvent.click(screen.getByRole('switch', { name: 'Mostrar peso e medidas' }));
    expect(screen.getByText('aparece “−0,6 kg” no card')).toBeInTheDocument();
    expect(svgOf()).toContain('−0,6 kg');
    // A escolha fica lembrada na conta.
    expect(api.updateMe).toHaveBeenCalledWith({ shareShowBody: true });
  });

  it('sem treino concluído, não há o card do treino; as setas trocam o modelo', async () => {
    renderIt(<ShareCardScreen initial="workout" />);
    // Pediu o treino, não tem: cai no primeiro modelo.
    await screen.findByRole('img', { name: 'Prévia do card: Semana completa' });
    expect(screen.queryByRole('button', { name: 'Treino concluído' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Próximo card' }));
    expect(
      screen.getByRole('img', { name: 'Prévia do card: Semana de treino' }),
    ).toBeInTheDocument();
  });

  it('o nome é escolha da pessoa', async () => {
    renderIt(<ShareCardScreen initial="week" />);
    await screen.findByRole('img', { name: /Prévia/ });
    expect(svgOf()).not.toContain('Aninha');
    await userEvent.click(screen.getByRole('radio', { name: 'Apelido' }));
    expect(svgOf()).toContain('>Aninha<');
  });

  it('Stories usa o Web Share; sem ele, baixa a imagem e avisa', async () => {
    api.shareFile.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    renderIt(<ShareCardScreen initial="week" />);
    await screen.findByRole('img', { name: /Prévia/ });

    await userEvent.click(screen.getByRole('button', { name: /Stories/ }));
    await waitFor(() => expect(api.shareFile).toHaveBeenCalledTimes(1));
    expect(api.downloadBlob).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /Stories/ }));
    await waitFor(() => expect(api.downloadBlob).toHaveBeenCalledTimes(1));
    expect(api.downloadBlob.mock.calls[0]![1]).toBe('fatia-semana-2026-11-23.png');
    expect(api.toast.success).toHaveBeenCalledWith(
      'Imagem baixada. Abra o Instagram e poste nos Stories.',
    );
  });

  it('Salvar baixa direto, sem a folha', async () => {
    renderIt(<ShareCardScreen initial="week" />);
    await screen.findByRole('img', { name: /Prévia/ });
    await userEvent.click(screen.getByRole('button', { name: 'Salvar imagem' }));
    await waitFor(() => expect(api.downloadBlob).toHaveBeenCalled());
    expect(api.shareFile).not.toHaveBeenCalled();
  });
});
