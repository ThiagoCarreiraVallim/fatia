import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PASSWORD_POLICY } from '@fatia/api-client';
import { loadPasswordPolicy, loadSocialTargets } from '@/lib/social-targets';
import ConnectPage from '../page';
import ForgotPasswordPage from '../../forgot-password/page';

/**
 * A tela de login do conector MCP (#565, ADR 056): a mesma conta do Fatia,
 * nesta tela e não na do Logto. O facade manda a autorização do Logto em
 * `?authorize=`; a tela leva ela junto em cada envio e, no fim, o navegador
 * volta ao callback do facade.
 */

vi.mock('@/lib/social-targets', () => ({
  loadSocialTargets: vi.fn(),
  loadPasswordPolicy: vi.fn(),
}));
vi.mock('@/lib/logto', () => ({ logtoConfig: { endpoint: 'http://logto.test' } }));
vi.mock('@/lib/auth-server', () => ({
  getCurrentUser: vi.fn(async () => ({ id: 'u1', email: 'web@fatia.local', name: 'Web' })),
}));

const GOOD = 'Corr3ta-Cavalo-Bateria';
const CALLBACK = 'http://localhost:3000/oauth/callback';
const assign = vi.fn();

function authorizeUrl(overrides: Record<string, string> = {}) {
  const url = new URL('http://logto.test/oidc/auth');
  const params = {
    response_type: 'code',
    client_id: 'mcp-app',
    redirect_uri: CALLBACK,
    state: 's'.repeat(48),
    code_challenge: 'c'.repeat(43),
    code_challenge_method: 'S256',
    scope: 'openid offline_access',
    resource: 'https://api.fatia.test',
    prompt: 'consent',
    ...overrides,
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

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

describe('/connect — login do conector na tela do Fatia (#565)', () => {
  beforeEach(() => {
    vi.stubEnv('LOGTO_MCP_APP_ID', 'mcp-app');
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:3000');
    vi.mocked(loadSocialTargets).mockResolvedValue(['google']);
    vi.mocked(loadPasswordPolicy).mockResolvedValue(DEFAULT_PASSWORD_POLICY);
    assign.mockReset();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('abre em "Entrar", diz para que é, e entrar volta ao callback do facade', async () => {
    const authorize = authorizeUrl();
    const calls = fakeAuthApi({
      'sign-in': { body: { redirectTo: `${CALLBACK}?code=c0de&state=${'s'.repeat(48)}` } },
    });
    render(await ConnectPage({ searchParams: Promise.resolve({ authorize }) }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Conecte sua IA/);
    expect(screen.getByRole('tab', { name: 'Entrar' })).toHaveAttribute('aria-selected', 'true');

    await userEvent.type(screen.getByLabelText('E-mail'), 'demo@fatia.local');
    await userEvent.type(screen.getByLabelText('Senha'), GOOD);
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(calls[0]!.body).toMatchObject({ email: 'demo@fatia.local', connect: authorize });
    expect(calls[0]!.body.next).toBeUndefined();
    expect(String(assign.mock.calls[0]![0])).toMatch(/^http:\/\/localhost:3000\/oauth\/callback\?/);
  });

  it('criar conta leva a autorização junto até o fim', async () => {
    const authorize = authorizeUrl();
    const calls = fakeAuthApi({
      'sign-up-code': { body: { ok: true } },
      'sign-up': { body: { redirectTo: `${CALLBACK}?code=c0de&state=x` } },
    });
    render(await ConnectPage({ searchParams: Promise.resolve({ authorize }) }));

    await userEvent.click(screen.getByRole('tab', { name: 'Criar conta' }));
    await userEvent.type(screen.getByLabelText('Seu nome'), 'Ana');
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@ex.com');
    await userEvent.type(screen.getByLabelText('Senha'), GOOD);
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    await userEvent.type(await screen.findByLabelText('Código do e-mail'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(calls.find((c) => c.url.endsWith('/sign-up'))!.body.connect).toBe(authorize);
  });

  it('Google vai ao Logto com a mesma autorização, direto ao conector', async () => {
    const authorize = authorizeUrl();
    render(await ConnectPage({ searchParams: Promise.resolve({ authorize }) }));

    const href = new URL(screen.getByRole('link', { name: 'Google' }).getAttribute('href')!);
    expect(href.origin).toBe('http://logto.test');
    expect(href.searchParams.get('client_id')).toBe('mcp-app');
    expect(href.searchParams.get('direct_sign_in')).toBe('social:google');
  });

  it('"Esqueci minha senha" segue com a autorização', async () => {
    const authorize = authorizeUrl();
    render(await ConnectPage({ searchParams: Promise.resolve({ authorize }) }));

    const href = screen.getByRole('link', { name: 'Esqueci minha senha' }).getAttribute('href')!;
    const url = new URL(href, 'http://localhost:3030');
    expect(url.pathname).toBe('/forgot-password');
    expect(url.searchParams.get('authorize')).toBe(authorize);
  });

  it('avisa, antes de entrar, que a IA vai ler e registrar dados de saúde (#571)', async () => {
    // OpenAI §4.2c: dado sensível "explicitly and prominently disclosed at or before the point of
    // collection". É a única tela com aviso de privacidade no fluxo, por decisão do dono.
    render(await ConnectPage({ searchParams: Promise.resolve({ authorize: authorizeUrl() }) }));

    const aviso = screen.getByRole('note', { name: 'Dados de saúde' });
    expect(aviso).toHaveTextContent(/dados de saúde/i);
    expect(aviso).toHaveTextContent(/ler e registrar/i);
    expect(aviso).toHaveTextContent(/alimentação/i);
    expect(aviso).toHaveTextContent(/treino/i);
    expect(aviso).toHaveTextContent(/peso/i);
    expect(aviso).toHaveTextContent(
      'Se você pedir, ela também pode compartilhar esses dados com a sua academia ou professor.',
    );
    expect(within(aviso).getByRole('link')).toHaveAttribute('href', '/privacy');

    // Visível com o formulário, sem passo nem caixa a marcar: perto do Entrar e do Google.
    const entrar = screen.getByRole('button', { name: 'Entrar' });
    expect(entrar.compareDocumentPosition(aviso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('o aviso de saúde fica só na /connect: nem no link vencido, nem no esqueci a senha', async () => {
    const { unmount } = render(
      await ConnectPage({
        searchParams: Promise.resolve({
          authorize: authorizeUrl({ redirect_uri: 'https://evil.test/cb' }),
        }),
      }),
    );
    expect(screen.queryByRole('note', { name: 'Dados de saúde' })).not.toBeInTheDocument();
    unmount();

    render(
      await ForgotPasswordPage({ searchParams: Promise.resolve({ authorize: authorizeUrl() }) }),
    );
    expect(screen.queryByText(/dados de saúde/i)).not.toBeInTheDocument();
  });

  it('autorização que não é do conector: aviso para conectar de novo, sem formulário', async () => {
    render(
      await ConnectPage({
        searchParams: Promise.resolve({
          authorize: authorizeUrl({ redirect_uri: 'https://evil.test/cb' }),
        }),
      }),
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/não vale/);
    expect(screen.queryByLabelText('Senha')).not.toBeInTheDocument();
  });

  it('esqueci a senha do conector: e-mail livre mesmo logado na web, e volta ao facade', async () => {
    const authorize = authorizeUrl();
    const calls = fakeAuthApi({
      'reset-code': { body: { ok: true } },
      reset: { body: { redirectTo: `${CALLBACK}?code=c0de&state=x` } },
    });
    render(await ForgotPasswordPage({ searchParams: Promise.resolve({ authorize }) }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Esqueci minha senha');
    expect(screen.getByRole('link', { name: /Voltar/ })).toHaveAttribute(
      'href',
      `/connect?${new URLSearchParams({ authorize })}`,
    );
    const email = screen.getByLabelText('E-mail');
    expect(email).not.toHaveAttribute('readonly');
    await userEvent.type(email, 'demo@fatia.local');
    await userEvent.click(screen.getByRole('button', { name: /Enviar código/ }));
    await userEvent.type(await screen.findByLabelText('Código do e-mail'), '123456');
    await userEvent.type(screen.getByLabelText('Senha nova'), GOOD);
    await userEvent.click(screen.getByRole('button', { name: /Salvar/ }));

    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(calls.find((c) => c.url.endsWith('/reset'))!.body.connect).toBe(authorize);
  });
});
