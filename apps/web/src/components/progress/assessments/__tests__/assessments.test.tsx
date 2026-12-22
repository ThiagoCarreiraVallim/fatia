import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Assessment, AssessmentRequest } from '@fatia/api-client';

/** Avaliação física do aluno na web (#383): Al-G2, G3, G3b e G4. */

const api = vi.hoisted(() => ({
  list: vi.fn(),
  requests: vi.fn(),
  create: vi.fn(),
  submit: vi.fn(),
  compare: vi.fn(),
  comparePdf: vi.fn(),
}));
const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@/components/layout/app-top-bar', () => ({
  TopBarActions: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  useTopBarTitle: () => undefined,
}));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return { ...actual, assessmentsApi: { ...actual.assessmentsApi, ...api } };
});

import { ASSESSMENT_FIELDS } from '@fatia/api-client';
import { AssessmentsScreen } from '../assessments-screen';
import { AssessmentForm } from '../assessment-form';
import { CompareScreen } from '../compare-screen';

afterEach(() => vi.clearAllMocks());

function wrap(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

const vazio = Object.fromEntries(
  ASSESSMENT_FIELDS.map((f) => [f.key, null]),
) as Assessment['values'];
const assessment = (over: Partial<Assessment>): Assessment => ({
  id: 'a1',
  takenOn: '2026-10-12',
  confirmed: true,
  author: 'self',
  authorName: null,
  byViewer: true,
  requestId: null,
  requestedByName: null,
  values: vazio,
  bodyFatPercent: null,
  sections: [],
  custom: [],
  notes: null,
  createdAt: '2026-10-12T12:00:00Z',
  ...over,
});
const pedido: AssessmentRequest = {
  id: 'r1',
  title: 'Avaliação de novembro',
  groupId: 'g1',
  groupName: 'Academia',
  requestedByName: 'Helena Prado',
  sections: ['WEIGHT_HEIGHT', 'TESTS'],
  customMetrics: [{ id: 'm1', name: 'Circunferência do tórax', unit: 'cm' }],
  dueOn: '2026-11-06',
  repeatEveryDays: 30,
  performer: 'MEMBER',
  status: 'PENDING',
  doneAt: null,
  assessmentId: null,
};

describe('Avaliações (Al-G2)', () => {
  it('o pedido com "Fazer", a linha do tempo com autor e os três números, e comparar', async () => {
    api.requests.mockResolvedValue([pedido]);
    api.list.mockResolvedValue({
      assessments: [
        assessment({
          id: 'out',
          author: 'team',
          authorName: 'Helena Prado',
          values: { ...vazio, weightKg: 70.6, waistCm: 78 },
          bodyFatPercent: 22,
        }),
        assessment({ id: 'set', takenOn: '2026-09-12', values: { ...vazio, weightKg: 71.8 } }),
      ],
      toConfirm: [],
    });
    wrap(<AssessmentsScreen />);

    const banner = (await screen.findByText('Helena pediu uma avaliação')).closest('a')!;
    expect(banner).toHaveAttribute('href', '/progress/assessments/requests/r1');
    expect(within(banner).getByText('Até sex, 6 nov · a cada 30 dias')).toBeInTheDocument();
    expect(within(banner).getByText('Fazer')).toBeInTheDocument();

    expect(await screen.findByText('12 out')).toBeInTheDocument();
    expect(screen.getByText('por Helena')).toBeInTheDocument();
    expect(screen.getByText('por você')).toBeInTheDocument();
    const card = screen.getByRole('link', { name: 'Avaliação de 12 out' });
    expect(within(card).getByText('70,6')).toBeInTheDocument();
    expect(within(card).getByText('22%')).toBeInTheDocument();
    expect(within(card).getByText('78')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Comparar duas datas/ })).toHaveAttribute(
      'href',
      '/progress/assessments/compare',
    );
  });
});

describe('Nova avaliação (Al-G3)', () => {
  it('protege inclusive um valor incompleto e volta a editar sem perder o rascunho', async () => {
    const user = userEvent.setup();
    wrap(
      <>
        <a href="/progress/assessments">Voltar à lista</a>
        <AssessmentForm />
      </>,
    );
    await user.type(screen.getByLabelText('Peso'), '7');
    await user.click(screen.getByRole('link', { name: 'Voltar à lista' }));
    expect(await screen.findByText('Descartar alterações?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(screen.getByLabelText('Peso')).toHaveValue('7');
    expect(api.create).not.toHaveBeenCalled();
  });

  it('campos digitáveis, contador N/5 e só o preenchido vai no POST', async () => {
    api.create.mockResolvedValue(assessment({ id: 'nova' }));
    const user = userEvent.setup();
    wrap(<AssessmentForm />);

    expect(screen.getByText('0/5')).toBeInTheDocument();
    expect(screen.getByText('Tudo opcional. Toque numa seção para abrir.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Peso'), '70,2');
    expect(screen.getByText('1/5')).toBeInTheDocument();
    // A linha da seção mostra o que foi preenchido.
    expect(screen.getByText('70,2 kg')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Circunferências/ }));
    await user.type(screen.getByLabelText('Cintura'), '5');
    await user.tab();
    expect(screen.getByText('Entre 30 e 250 cm.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Cintura'));
    await user.type(screen.getByLabelText('Cintura'), '78');
    expect(screen.getByText('2/5')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Salvar avaliação' }));
    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({ weightKg: 70.2, waistCm: 78 }),
    );
    expect(Object.keys(api.create.mock.calls[0][0])).not.toContain('hipCm');
    expect(router.replace).toHaveBeenCalledWith('/progress/assessments/nova');
  });
});

describe('Avaliação pedida (Al-G3b)', () => {
  it('"Helena vê só o que você enviar", o bloco pedido com os testes e a métrica, e "Enviar para Helena"', async () => {
    api.submit.mockResolvedValue(assessment({ id: 'feita' }));
    const user = userEvent.setup();
    wrap(<AssessmentForm request={pedido} />);

    expect(screen.getByText('Solicitação de Helena · até 6 nov')).toBeInTheDocument();
    expect(screen.getByText(/^Helena vê só o que você enviar aqui/)).toBeInTheDocument();
    expect(screen.getByText('Pedidos de Helena')).toBeInTheDocument();
    // Básico, os três testes em linha e a métrica própria.
    const block = () => screen.getByText('Pedidos de Helena').parentElement!;
    expect(within(block()).getByText('0/5')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Peso'), '70,2');
    await user.type(screen.getByLabelText('Circunferência do tórax'), '92');
    await user.type(screen.getByLabelText('Salto vertical'), '31');
    expect(within(block()).getByText('3/5')).toBeInTheDocument();
    expect(screen.getByText('melhor de 3 tentativas')).toBeInTheDocument();
    expect(
      screen.getByText('Também pode enviar o resto, se quiser. Tudo opcional.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enviar para Helena' }));
    expect(api.submit).toHaveBeenCalledWith(
      'r1',
      expect.objectContaining({
        weightKg: 70.2,
        jumpCm: 31,
        custom: [{ metricId: 'm1', value: 92 }],
      }),
    );
  });
});

describe('Comparar (Al-G4)', () => {
  it('a data A nos chips (B é a mais recente), a diferença e o PDF por link', async () => {
    api.list.mockResolvedValue({
      assessments: [
        assessment({ id: 'nov', takenOn: '2026-11-11', values: { ...vazio, weightKg: 70.2 } }),
        assessment({ id: 'set', takenOn: '2026-09-12', values: { ...vazio, weightKg: 71.8 } }),
      ],
      toConfirm: [],
    });
    api.compare.mockResolvedValue({
      a: { id: 'set', takenOn: '2026-09-12' },
      b: { id: 'nov', takenOn: '2026-11-11' },
      rows: [
        {
          key: 'weightKg',
          section: 'WEIGHT_HEIGHT',
          label: 'Peso',
          unit: 'kg',
          a: 71.8,
          b: 70.2,
          diff: -1.6,
        },
      ],
    });
    api.comparePdf.mockResolvedValue({ url: 'https://api/x.pdf', expiresAt: '' });
    const janela = { location: { assign: vi.fn() } };
    vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
    const user = userEvent.setup();
    wrap(<CompareScreen />);

    expect(await screen.findByText('−1,6')).toBeInTheDocument();
    expect(api.compare).toHaveBeenCalledWith('set', 'nov');
    expect(screen.getByText('12 set')).toBeVisible();
    expect(screen.getByText('11 nov')).toBeVisible();
    expect(screen.getByRole('button', { name: /Peso.*71,8.*70,2.*−1,6/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('radio', { name: /12 set → 11 nov/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByText('2 avaliações')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Baixar PDF da comparação/ })[1]!);
    expect(api.comparePdf).toHaveBeenCalledWith('set', 'nov');
    expect(janela.location.assign).toHaveBeenCalledWith('https://api/x.pdf');
  });
});
