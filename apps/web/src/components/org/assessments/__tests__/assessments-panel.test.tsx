import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { MemberFile, TeamAssessmentRequest } from '@fatia/api-client';

/** Avaliação física no painel (#383): Pn-17, Pn-17c, Pn-05b e Pn-05c. */

const team = vi.hoisted(() => ({
  listRequests: vi.fn(),
  createRequests: vi.fn(),
  cancel: vi.fn(),
  student: vi.fn(),
  compare: vi.fn(),
  comparePdf: vi.fn(),
  record: vi.fn(),
}));
const members = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@/components/org/org-shell', () => ({ useOrgGroup: () => ({ id: 'g1' }) }));
vi.mock('@/components/org/use-panel-members', () => ({
  usePanelMembers: () => ({ data: members() }),
}));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return { ...actual, teamAssessmentsApi: team };
});

import OrgAssessmentsPage from '@/app/(org)/org/[groupId]/assessments/page';
import { FileBody } from '@/components/org/member-file/file-body';

afterEach(() => vi.clearAllMocks());

function wrap(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

const pedido = (over: Partial<TeamAssessmentRequest>): TeamAssessmentRequest => ({
  id: 'r1',
  title: 'Avaliação física de novembro',
  membershipId: 'm-ana',
  memberName: 'Ana Dias',
  requestedByName: 'Helena Prado',
  isMine: false,
  canCancel: false,
  sections: ['WEIGHT_HEIGHT', 'CIRCUMFERENCES'],
  customMetrics: [{ id: 'cm1', name: 'Circunferência do tórax', unit: 'cm' }],
  dueOn: '2026-11-15',
  repeatEveryDays: 30,
  performer: 'MEMBER',
  status: 'DONE',
  doneAt: '2026-11-11T12:00:00.000Z',
  doneBy: 'self',
  remindedAt: null,
  createdAt: '2026-11-01T12:00:00.000Z',
  ...over,
});

const ficha = (granted: MemberFile['grantedToMe']) =>
  ({
    membershipId: 'm-ana',
    groupId: 'g1',
    name: 'Ana Dias',
    grantedToMe: granted,
  }) as MemberFile;

describe('Avaliações do painel (Pn-17)', () => {
  it('o texto fixo, os contadores e a tabela com "Ver resultado" nas feitas, sem medida', async () => {
    members.mockReturnValue([]);
    team.listRequests.mockResolvedValue({
      counts: { pending: 1, overdue: 1, doneLast30: 1, repeating: 1 },
      requests: [
        pedido({ id: 'r2', memberName: 'Bruno', status: 'OVERDUE', doneAt: null, canCancel: true }),
        pedido({}),
      ],
    });
    wrap(<OrgAssessmentsPage />);

    expect(
      await screen.findByText(
        'Peça, registre junto e repita sozinho. Sem comparar corpo entre pessoas.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Repetem sozinhas')).toBeInTheDocument();
    const tabela = screen.getByRole('table', { name: 'Avaliações pedidas' });
    expect(within(tabela).getByText('atrasada')).toBeInTheDocument();
    expect(within(tabela).getByText('feita 11 nov · por ela')).toBeInTheDocument();
    expect(within(tabela).getByRole('button', { name: 'Lembrar' })).toBeInTheDocument();
    expect(within(tabela).getByRole('link', { name: /Ver resultado/ })).toHaveAttribute(
      'href',
      '/org/g1/members/m-ana?tab=body',
    );
    expect(within(tabela).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(tabela.textContent).not.toMatch(/kg/);
  });

  it('pedir com métrica própria (Pn-17c), prazo, repetição e quem faz', async () => {
    members.mockReturnValue([
      {
        membershipId: 'm-ana',
        name: 'Ana Dias',
        role: 'MEMBER',
        status: 'ACTIVE',
        joinedAt: null,
        scopesGrantedToMe: ['BODY'],
      },
    ]);
    team.listRequests.mockResolvedValue({
      counts: { pending: 0, overdue: 0, doneLast30: 0, repeating: 0 },
      requests: [],
    });
    team.createRequests.mockResolvedValue([]);
    const user = userEvent.setup();
    wrap(<OrgAssessmentsPage />);

    await user.click(await screen.findByRole('button', { name: /Pedir avaliação/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Ana Dias' }));
    await user.click(screen.getByRole('button', { name: 'Métrica própria' }));
    await user.type(
      screen.getByPlaceholderText('Ex.: Circunferência do tórax'),
      'Circunferência do tórax',
    );
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByText('Circunferência do tórax (cm)')).toBeInTheDocument();
    expect(screen.getByText('métrica própria')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Com a equipe' }));
    await user.click(screen.getByRole('button', { name: 'Pedir para Ana' }));

    expect(team.createRequests).toHaveBeenCalledWith(
      'g1',
      expect.objectContaining({
        membershipIds: ['m-ana'],
        sections: ['WEIGHT_HEIGHT', 'CIRCUMFERENCES'],
        customMetrics: [{ name: 'Circunferência do tórax', unit: 'cm' }],
        repeatEveryDays: 30,
        performer: 'TEAM',
      }),
    );
  });
});

describe('Ficha: Corpo e avaliações', () => {
  it('sem Corpo (Pn-05c): só "feita em 11 nov" e "Pedir avaliação", sem valores nem leitura', async () => {
    members.mockReturnValue([]);
    team.listRequests.mockResolvedValue({
      counts: { pending: 0, overdue: 0, doneLast30: 1, repeating: 0 },
      requests: [pedido({})],
    });
    wrap(<FileBody file={ficha(['WORKOUT'])} firstName="Ana" />);

    expect(
      await screen.findByText('Avaliação física de novembro · feita em 11 nov'),
    ).toBeInTheDocument();
    expect(screen.getByText('Ana não compartilha Corpo')).toBeInTheDocument();
    expect(screen.getByText(/O resultado fica só com a Ana/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pedir avaliação/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Registrar avaliação/ })).toBeNull();
    // Sem Corpo, nada do resultado é nem pedido à API.
    expect(team.student).not.toHaveBeenCalled();
  });

  it('com Corpo (Pn-05b): energia, medidas entre duas datas, histórico e "PDF para a Ana"', async () => {
    members.mockReturnValue([]);
    team.listRequests.mockResolvedValue({
      counts: { pending: 0, overdue: 0, doneLast30: 1, repeating: 0 },
      requests: [pedido({})],
    });
    const base = {
      confirmed: true,
      byViewer: false,
      notes: null,
      createdAt: '',
      bodyFatPercent: null,
      custom: [],
      values: {},
    };
    team.student.mockResolvedValue({
      assessments: [
        {
          ...base,
          id: 'nov',
          takenOn: '2026-11-11',
          author: 'self',
          authorName: null,
          requestId: 'r1',
          requestedByName: 'Helena Prado',
          sections: ['WEIGHT_HEIGHT', 'CIRCUMFERENCES'],
        },
        {
          ...base,
          id: 'set',
          takenOn: '2026-09-12',
          author: 'team',
          authorName: 'Helena Prado',
          requestId: null,
          requestedByName: null,
          sections: ['WEIGHT_HEIGHT'],
        },
      ],
      toConfirm: [],
      weight: {
        currentKg: 70.2,
        deltaKg: -2.5,
        sinceDays: 60,
        points: [{ date: '2026-11-11', weightKg: 70.2 }],
      },
      energy: { bmrKcal: 1390, dailyKcal: 2080 },
    });
    team.compare.mockResolvedValue({
      a: { id: 'set', takenOn: '2026-09-12' },
      b: { id: 'nov', takenOn: '2026-11-11' },
      rows: [
        {
          key: 'weightKg',
          section: 'WEIGHT_HEIGHT',
          label: 'Peso',
          unit: 'kg',
          a: 72.7,
          b: 70.2,
          diff: -2.5,
        },
      ],
    });
    wrap(<FileBody file={ficha(['BODY'])} firstName="Ana" />);

    expect(await screen.findByText('1.390 kcal')).toBeInTheDocument();
    expect(screen.getByText('2.080 kcal')).toBeInTheDocument();
    expect(screen.getByText('só da Ana · nunca comparado com outras pessoas')).toBeInTheDocument();
    const medidas = await screen.findByRole('table', { name: 'Medidas entre as duas datas' });
    expect(within(medidas).getByText('−2,5 kg')).toBeInTheDocument();
    expect(team.compare).toHaveBeenCalledWith('m-ana', 'set', 'nov');
    expect(screen.getAllByText('comparando')).toHaveLength(2);
    expect(screen.getByRole('button', { name: /PDF para a Ana/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Registrar avaliação/ })).toBeInTheDocument();
  });
});
