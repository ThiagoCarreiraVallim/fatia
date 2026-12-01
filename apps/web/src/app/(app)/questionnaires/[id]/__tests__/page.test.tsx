import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuestionnaireForm } from '@fatia/api-client';

const ctx = vi.hoisted(() => ({ push: vi.fn(), toast: vi.fn() }));
vi.mock('sonner', () => ({ toast: ctx.toast }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'r1' }),
  useRouter: () => ({ push: ctx.push }),
  usePathname: () => '/questionnaires/r1',
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@/components/layout/bottom-nav', () => ({
  DockedPage: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  DockedAction: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    questionnairesApi: { get: vi.fn(), saveDraft: vi.fn(), submit: vi.fn(), pending: vi.fn() },
  };
});

import { questionnairesApi } from '@fatia/api-client';
import QuestionnairePage from '../page';

const q = (id: string, over: Record<string, unknown>) => ({
  id,
  required: false,
  options: [],
  minLabel: null,
  maxLabel: null,
  unit: null,
  alertOnYes: false,
  ...over,
});

const form = (over: Partial<QuestionnaireForm> = {}): QuestionnaireForm => ({
  responseId: 'r1',
  questionnaireId: 'q1',
  title: 'Check-in mensal',
  intro: null,
  groupId: 'g1',
  groupName: 'Academia Centro',
  fromName: 'Helena Prado',
  sentAt: '2026-11-07T12:00:00.000Z',
  dueAt: '2099-11-10T12:00:00.000Z',
  overdue: false,
  status: 'PENDING',
  late: false,
  submittedAt: null,
  visibleToAuthorOnly: true,
  recurrence: 'MONTHLY',
  nextAt: '2026-12-07T15:00:00.000Z',
  questions: [
    q('a', {
      type: 'SCALE',
      text: 'Como foi o mês?',
      required: true,
      minLabel: 'muito mal',
      maxLabel: 'muito bem',
    }),
    q('b', { type: 'YES_NO', text: 'Sentiu dor?' }),
  ] as unknown as QuestionnaireForm['questions'],
  answers: {},
  ...over,
});

function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <QuestionnairePage />
    </QueryClientProvider>,
  );
}

let online = true;

describe('responder questionário (#391, Al-S7 a S7e)', () => {
  beforeEach(() => {
    online = true;
    vi.spyOn(window.navigator, 'onLine', 'get').mockImplementation(() => online);
    window.sessionStorage.clear();
    vi.mocked(questionnairesApi.saveDraft).mockImplementation(async (_id, answers) =>
      form({ status: 'DRAFT', answers }),
    );
  });
  afterEach(() => vi.clearAllMocks());

  it('uma pergunta por vez, rascunho a cada resposta, resumo com Editar e envio com a próxima data', async () => {
    vi.mocked(questionnairesApi.get).mockResolvedValue(form());
    vi.mocked(questionnairesApi.submit).mockResolvedValue(form({ status: 'SUBMITTED' }));
    const user = userEvent.setup();
    abrir();
    expect(await screen.findByText('Pergunta 1 de 2')).toBeInTheDocument();
    expect(screen.getByText('Só Helena vê suas respostas')).toBeInTheDocument();
    expect(screen.getByText('Helena · todo mês')).toBeInTheDocument();
    expect(screen.getByText('Escala · obrigatória')).toBeInTheDocument();
    const proxima = screen.getByRole('button', { name: 'Próxima' });
    expect(proxima).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: '4' }));
    await waitFor(() => expect(questionnairesApi.saveDraft).toHaveBeenCalledWith('r1', { a: 4 }));
    expect(await screen.findByText('rascunho salvo')).toBeInTheDocument();
    await user.click(proxima);
    expect(screen.getByText('Pergunta 2 de 2')).toBeInTheDocument();
    // A opcional passa em branco.
    await user.click(screen.getByRole('button', { name: 'Conferir' }));
    expect(screen.getByRole('heading', { name: 'Confira antes de enviar' })).toBeInTheDocument();
    expect(screen.getByText('4 de 5')).toBeInTheDocument();
    expect(
      screen.getByText('Só Helena vê. Respostas de saúde não entram em relatório de grupo.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Sem resposta')).toBeInTheDocument();
    // Editar volta à pergunta e o "Conferir" devolve ao resumo.
    await user.click(screen.getByRole('button', { name: 'Editar: Sentiu dor?' }));
    await user.click(screen.getByRole('radio', { name: 'Sim' }));
    await user.click(screen.getByRole('button', { name: 'Conferir' }));
    await user.click(screen.getByRole('button', { name: 'Enviar para Helena' }));
    await waitFor(() =>
      expect(questionnairesApi.submit).toHaveBeenCalledWith('r1', { a: 4, b: true }),
    );
    expect(await screen.findByRole('heading', { name: 'Enviado para Helena' })).toBeInTheDocument();
    expect(screen.getByText('Recorrente · próximo em 7 dez')).toBeInTheDocument();
    expect(
      screen.getByText('Helena recebe um aviso e pode comentar a resposta.'),
    ).toBeInTheDocument();
  });

  it('depois do prazo pergunta antes; "Responder mesmo assim" abre as perguntas (Al-S7d)', async () => {
    vi.mocked(questionnairesApi.get).mockResolvedValue(
      form({ overdue: true, dueAt: '2026-11-10T15:00:00.000Z' }),
    );
    const user = userEvent.setup();
    abrir();
    expect(await screen.findByRole('heading', { name: 'Prazo encerrado' })).toBeInTheDocument();
    expect(
      screen.getByText(/fechou em 10 nov\. Ainda dá para responder; Helena vê/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Agora não' })).toHaveAttribute('href', '/');
    await user.click(screen.getByRole('button', { name: 'Responder mesmo assim' }));
    expect(screen.getByText('Pergunta 1 de 2')).toBeInTheDocument();
  });

  it('sem conexão guarda no aparelho e envia sozinho quando a conexão volta (Al-S7e)', async () => {
    vi.mocked(questionnairesApi.get).mockResolvedValue(form({ answers: { a: 3 } }));
    vi.mocked(questionnairesApi.submit).mockResolvedValue(form({ status: 'SUBMITTED' }));
    online = false;
    const user = userEvent.setup();
    abrir();
    await screen.findByText('Pergunta 2 de 2');
    act(() => void window.dispatchEvent(new Event('offline')));
    expect(screen.getByText('Sem conexão')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Não' }));
    await user.click(screen.getByRole('button', { name: 'Conferir' }));
    await user.click(screen.getByRole('button', { name: 'Enviar para Helena' }));
    expect(questionnairesApi.submit).not.toHaveBeenCalled();
    expect(
      JSON.parse(window.sessionStorage.getItem('fatia:questionnaire-drafts')!).r1,
    ).toMatchObject({
      answers: { a: 3, b: false },
      submitPending: true,
    });
    online = true;
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() =>
      expect(questionnairesApi.submit).toHaveBeenCalledWith('r1', { a: 3, b: false }),
    );
    expect(await screen.findByRole('heading', { name: 'Enviado para Helena' })).toBeInTheDocument();
  });
});
