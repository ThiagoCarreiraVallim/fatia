import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PASSWORD_POLICY } from '@fatia/api-client';
import { loadPasswordPolicy, loadSocialTargets } from '@/lib/social-targets';
import LoginPage from '../page';

vi.mock('@/lib/social-targets', () => ({
  loadSocialTargets: vi.fn(),
  loadPasswordPolicy: vi.fn(),
}));

async function renderLogin(params: { next?: string; modo?: string; erro?: string } = {}) {
  render(await LoginPage({ searchParams: Promise.resolve(params) }));
}

const GOOD = 'Corr3ta-Cavalo-Bateria';

/** O `fetch` das rotas `/api/auth/*`: responde por ação e grava o que foi mandado. */
function fakeAuthApi(replies: Record<string, { status?: number; body: unknown }>) {
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, body: JSON.parse(String(init.body ?? '{}')) });
    const action = url.replace('/api/auth/', '');
    const reply = replies[action] ?? { status: 500, body: { error: 'x' } };
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

const assign = vi.fn();

describe('login (Onb-01b) — tudo na tela, igual ao app (#541)', () => {
  beforeEach(() => {
    vi.mocked(loadSocialTargets).mockResolvedValue(['google', 'apple']);
    vi.mocked(loadPasswordPolicy).mockResolvedValue(DEFAULT_PASSWORD_POLICY);
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('abre em "Criar conta" com nome, e-mail e senha', async () => {
    await renderLogin();
    expect(screen.getByRole('tab', { name: 'Criar conta' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByLabelText('Seu nome')).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.queryByText(/A senha você digita na próxima tela/)).not.toBeInTheDocument();
  });

  it('"Mostrar" revela a senha e "Esconder" volta', async () => {
    await renderLogin();
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'text');
    await userEvent.click(screen.getByRole('button', { name: 'Esconder senha' }));
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password');
  });

  it('avisa a regra da senha do Logto enquanto digita, em português', async () => {
    await renderLogin();
    await userEvent.type(screen.getByLabelText('Senha'), '12345678');
    expect(screen.getByText('Evite sequências (como "1234", "abcd" ou "qwerty").')).toBeVisible();
  });

  it('não manda nada com a senha fraca: mostra a regra', async () => {
    const api = fakeAuthApi({});
    await renderLogin();
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana');
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@ex.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'A senha precisa ter pelo menos 8 caracteres.',
    );
    expect(api.fetchMock).not.toHaveBeenCalled();
  });

  it('criar conta: pede o código sem mandar a senha, depois código + senha + nome e entra', async () => {
    const api = fakeAuthApi({
      'sign-up-code': { body: { ok: true } },
      'sign-up': { body: { redirectTo: '/c/tok' } },
    });
    await renderLogin({ next: '/c/tok' });
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana Souza');
    await userEvent.type(screen.getByLabelText('E-mail'), 'Ana@Ex.com');
    await userEvent.type(screen.getByLabelText('Senha'), GOOD);
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByText('Confira seu e-mail')).toBeVisible();
    expect(screen.getByText(/Mandamos um código de 6 dígitos para ana@ex\.com/)).toBeVisible();
    expect(api.calls[0]).toEqual({ url: '/api/auth/sign-up-code', body: { email: 'Ana@Ex.com' } });

    await userEvent.type(screen.getByLabelText('Código do e-mail'), '12a3456');
    expect(screen.getByLabelText('Código do e-mail')).toHaveValue('123456');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/c/tok'));
    expect(api.calls[1]).toEqual({
      url: '/api/auth/sign-up',
      body: { code: '123456', password: GOOD, name: 'Ana Souza', next: '/c/tok' },
    });
  });

  it('erro do servidor aparece em português, e "Voltar" sai do passo do código', async () => {
    fakeAuthApi({
      'sign-up-code': { body: { ok: true } },
      'sign-up': {
        status: 400,
        body: { error: 'Código incorreto. Confira o e-mail e tente de novo.' },
      },
    });
    await renderLogin();
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana');
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@ex.com');
    await userEvent.type(screen.getByLabelText('Senha'), GOOD);
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await userEvent.type(await screen.findByLabelText('Código do e-mail'), '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Código incorreto. Confira o e-mail e tente de novo.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByLabelText('Seu nome')).toHaveValue('Ana');
  });

  it('"Reenviar código" pede outro', async () => {
    const api = fakeAuthApi({ 'sign-up-code': { body: { ok: true } } });
    await renderLogin();
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana');
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@ex.com');
    await userEvent.type(screen.getByLabelText('Senha'), GOOD);
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Reenviar código' }));
    await waitFor(() => expect(api.calls).toHaveLength(2));
    expect(api.calls[1]!.url).toBe('/api/auth/sign-up-code');
  });

  it('entrar: e-mail e senha vão ao servidor e a pessoa segue para o next', async () => {
    const api = fakeAuthApi({ 'sign-in': { body: { redirectTo: '/today' } } });
    await renderLogin({ modo: 'entrar', next: '/today' });
    expect(screen.queryByLabelText('Seu nome')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Senha')).toHaveAttribute('autocomplete', 'current-password');
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@ex.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'qualquer');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/today'));
    expect(api.calls[0]).toEqual({
      url: '/api/auth/sign-in',
      body: { email: 'ana@ex.com', password: 'qualquer', next: '/today' },
    });
  });

  it('senha errada: a frase do servidor, e a pessoa fica na tela', async () => {
    fakeAuthApi({ 'sign-in': { status: 422, body: { error: 'E-mail ou senha incorretos.' } } });
    await renderLogin({ modo: 'entrar' });
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@ex.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'errada');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');
    expect(assign).not.toHaveBeenCalled();
  });

  it('"Esqueci minha senha" leva à tela da web com o e-mail e o next', async () => {
    await renderLogin({ next: '/c/tok' });
    await userEvent.click(screen.getByRole('tab', { name: 'Entrar' }));
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@ex.com');
    expect(screen.getByRole('link', { name: 'Esqueci minha senha' })).toHaveAttribute(
      'href',
      '/forgot-password?email=ana%40ex.com&next=%2Fc%2Ftok',
    );
  });

  it('esconde Google e Apple quando o Logto não tem o conector (ADR 050)', async () => {
    vi.mocked(loadSocialTargets).mockResolvedValue(['google']);
    await renderLogin();
    expect(screen.getByRole('link', { name: 'Google' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Apple' })).not.toBeInTheDocument();

    vi.mocked(loadSocialTargets).mockResolvedValue([]);
    document.body.innerHTML = '';
    await renderLogin();
    expect(screen.queryByRole('link', { name: 'Google' })).not.toBeInTheDocument();
    expect(screen.queryByText('ou')).not.toBeInTheDocument();
  });

  it('Google e Apple continuam no navegador, levando o link de convite', async () => {
    await renderLogin({ next: '/c/tok' });
    expect(screen.getByRole('link', { name: 'Google' })).toHaveAttribute(
      'href',
      '/api/logto/sign-in?next=%2Fc%2Ftok&social=google',
    );
    expect(screen.getByRole('link', { name: 'Apple' })).toHaveAttribute(
      'href',
      '/api/logto/sign-in?next=%2Fc%2Ftok&social=apple',
    );
  });

  it('um retorno para fora do app é ignorado', async () => {
    const api = fakeAuthApi({ 'sign-in': { body: { redirectTo: '/' } } });
    await renderLogin({ next: '//evil.example', modo: 'entrar' });
    expect(screen.getByRole('link', { name: 'Google' })).toHaveAttribute(
      'href',
      '/api/logto/sign-in?social=google',
    );
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@ex.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(api.calls).toHaveLength(1));
    expect(api.calls[0]!.body.next).toBeUndefined();
  });

  it('Termos e Privacidade no pé', async () => {
    await renderLogin();
    expect(screen.getByRole('link', { name: 'Termos' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Privacidade' })).toHaveAttribute('href', '/privacy');
  });

  it('volta do Logto com falha mostra o aviso em português (#493)', async () => {
    await renderLogin({ erro: 'entrar' });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não deu para entrar agora. Tente de novo.',
    );
  });

  it('sem erro, nenhum aviso', async () => {
    await renderLogin();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  describe('desktop (#564): a mesma tela, com o painel do Fatia ao lado', () => {
    it('o painel diz o que é o Fatia, sem aviso de privacidade', async () => {
      await renderLogin();
      const panel = screen.getByRole('complementary', { name: 'O Fatia' });
      expect(
        within(panel).getByText(/Registre a comida, o treino e a água no mesmo app/),
      ).toBeInTheDocument();
      expect(panel).not.toHaveTextContent(/descartad|privacidade/i);
    });

    it('um formulário só, o mesmo do celular, e um título só', async () => {
      await renderLogin({ modo: 'entrar' });
      expect(screen.getAllByRole('tablist')).toHaveLength(1);
      expect(screen.getAllByLabelText('E-mail')).toHaveLength(1);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    });

    it('o painel não tem campo nem botão: não rouba o Tab do formulário', async () => {
      await renderLogin();
      const panel = screen.getByRole('complementary', { name: 'O Fatia' });
      expect(within(panel).queryAllByRole('textbox')).toHaveLength(0);
      expect(within(panel).queryAllByRole('button')).toHaveLength(0);
      expect(within(panel).queryAllByRole('link')).toHaveLength(0);
    });
  });
});
