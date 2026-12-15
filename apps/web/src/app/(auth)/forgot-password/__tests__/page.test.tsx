import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PASSWORD_POLICY } from '@fatia/api-client';
import { getCurrentUser } from '@/lib/auth-server';
import ForgotPasswordPage from '../page';

vi.mock('@/lib/social-targets', () => ({
  loadPasswordPolicy: vi.fn(async () => DEFAULT_PASSWORD_POLICY),
}));
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: vi.fn() }));

const GOOD = 'Corr3ta-Cavalo-Bateria';
const assign = vi.fn();

function fakeAuthApi(replies: Record<string, { status?: number; body: unknown }>) {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, body: JSON.parse(String(init.body ?? '{}')) });
      const reply = replies[url.replace('/api/auth/', '')] ?? { status: 500, body: {} };
      return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
    }),
  );
  return calls;
}

async function renderPage(params: { email?: string; next?: string } = {}) {
  render(await ForgotPasswordPage({ searchParams: Promise.resolve(params) }));
}

describe('esqueci minha senha (web, igual ao app — #541)', () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('pede o código com o e-mail que veio do login', async () => {
    const calls = fakeAuthApi({ 'reset-code': { body: { ok: true } } });
    await renderPage({ email: 'ana@ex.com' });
    expect(screen.getByRole('heading', { name: 'Esqueci minha senha' })).toBeVisible();
    expect(screen.getByLabelText('E-mail')).toHaveValue('ana@ex.com');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByText(/Digite o código que chegou em ana@ex\.com/)).toBeVisible();
    expect(calls[0]).toEqual({ url: '/api/auth/reset-code', body: { email: 'ana@ex.com' } });
  });

  it('código e senha nova: troca, entra e vai ao next', async () => {
    const calls = fakeAuthApi({
      'reset-code': { body: { ok: true } },
      reset: { body: { redirectTo: '/today' } },
    });
    await renderPage({ email: 'ana@ex.com', next: '/today' });
    await userEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    await userEvent.type(await screen.findByLabelText('Código do e-mail'), '123456');
    await userEvent.type(screen.getByLabelText('Senha nova'), GOOD);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar senha nova' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/today'));
    expect(calls[1]).toEqual({
      url: '/api/auth/reset',
      body: { code: '123456', password: GOOD, next: '/today' },
    });
  });

  it('senha nova fraca: a regra em português, sem mandar', async () => {
    const calls = fakeAuthApi({ 'reset-code': { body: { ok: true } } });
    await renderPage({ email: 'ana@ex.com' });
    await userEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    await userEvent.type(await screen.findByLabelText('Código do e-mail'), '123456');
    await userEvent.type(screen.getByLabelText('Senha nova'), 'aaaaaaaa');
    expect(screen.getByText('Evite repetir o mesmo caractere (como "aaaa").')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar senha nova' }));
    expect(calls).toHaveLength(1);
  });

  it('código errado: a frase do servidor', async () => {
    fakeAuthApi({
      'reset-code': { body: { ok: true } },
      reset: {
        status: 400,
        body: { error: 'Código incorreto. Confira o e-mail e tente de novo.' },
      },
    });
    await renderPage({ email: 'ana@ex.com' });
    await userEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    await userEvent.type(await screen.findByLabelText('Código do e-mail'), '000000');
    await userEvent.type(screen.getByLabelText('Senha nova'), GOOD);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar senha nova' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorreto.');
    expect(assign).not.toHaveBeenCalled();
  });

  it('logado: "Trocar senha", com o e-mail da conta travado', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: 'u1',
      email: 'conta@ex.com',
      name: 'Ana',
      role: 'USER',
    });
    await renderPage({ email: 'outro@ex.com', next: '/you' });
    expect(screen.getByRole('heading', { name: 'Trocar senha' })).toBeVisible();
    expect(screen.getByLabelText('E-mail')).toHaveValue('conta@ex.com');
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('readonly');
  });

  it('"Voltar" leva ao login, mantendo o next de dentro do app', async () => {
    await renderPage({ next: '//evil.example' });
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute(
      'href',
      '/login?modo=entrar',
    );
  });

  it('desktop (#564): fora da conta, o painel do Fatia ao lado do formulário', async () => {
    await renderPage();
    expect(screen.getByRole('complementary', { name: 'O Fatia' })).toBeInTheDocument();
  });

  it('desktop (#564): logado ("Trocar senha"), sem o painel de apresentação', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: 'u1',
      email: 'conta@ex.com',
      name: 'Ana',
      role: 'USER',
    });
    await renderPage();
    expect(screen.queryByRole('complementary', { name: 'O Fatia' })).not.toBeInTheDocument();
  });
});
