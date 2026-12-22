import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppTopBar, TopBarProvider } from '../app-top-bar';

vi.mock('next/navigation', () => ({ usePathname: () => window.location.pathname }));

function Page() {
  return (
    <TopBarProvider>
      <AppTopBar />
      <main>
        {location.pathname === '/' && <h1>Bom dia</h1>}
        {location.pathname === '/you' && (
          <>
            <h1>Você</h1>
            <a href="/chat" onClick={(e) => e.preventDefault()}>
              Conversas
            </a>
          </>
        )}
        {location.pathname === '/nutrition' && (
          <>
            <h1>Nutrição</h1>
            <a href="/nutrition/plan" onClick={(e) => e.preventDefault()}>
              Abrir plano
            </a>
          </>
        )}
      </main>
    </TopBarProvider>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

it('foca a saudação quando o layout monta depois do cadastro', async () => {
  history.replaceState(null, '', '/');
  render(<Page />);
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Bom dia' })).toHaveFocus());
});

it('na entrada direta respeita o destino de uma âncora', async () => {
  history.replaceState(null, '', '/nutrition#plano');
  render(<Page />);
  await new Promise((resolve) => requestAnimationFrame(resolve));
  expect(screen.getByRole('heading', { name: 'Nutrição' })).not.toHaveFocus();
});

describe('continuidade entre o dia e o plano', () => {
  it('foca o título e usa a entrada anterior do próprio pai para manter o dia e o foco', async () => {
    history.replaceState(null, '', '/nutrition?date=2026-12-18');
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    const view = render(<Page />);
    fireEvent.click(screen.getByRole('link', { name: 'Abrir plano' }));
    history.pushState(null, '', '/nutrition/plan');
    view.rerender(<Page />);
    await waitFor(() => expect(screen.getByRole('heading')).toHaveFocus());

    fireEvent.click(screen.getByRole('link', { name: /Voltar para Nutrição/ }));
    expect(back).toHaveBeenCalledTimes(1);
    history.replaceState(null, '', '/nutrition?date=2026-12-18');
    window.dispatchEvent(new PopStateEvent('popstate'));
    view.rerender(<Page />);
    await waitFor(() => expect(screen.getByRole('link', { name: 'Abrir plano' })).toHaveFocus());
  });

  it.each([
    ['o pai está logo atrás, mesmo com o histórico do mesmo tamanho', '/nutrition', 1],
    ['a entrada de trás é outra tela', '/nutrition/plan?tab=2', 0],
  ])('decide pela entrada anterior real quando %s', async (_caso, previous, calls) => {
    history.replaceState(null, '', '/nutrition');
    const back = vi.spyOn(history, 'back').mockImplementation(() => {});
    const view = render(<Page />);
    fireEvent.click(screen.getByRole('link', { name: 'Abrir plano' }));
    // Depois de uma volta, a nova visita ocupa o lugar da entrada à frente e o
    // tamanho do histórico não muda.
    if (calls) history.replaceState(null, '', '/nutrition/plan');
    else history.pushState(null, '', '/nutrition/plan');
    view.rerender(<Page />);
    vi.stubGlobal('navigation', {
      currentEntry: { index: 1 },
      entries: () => [{ url: location.origin + previous }, { url: location.href }],
    });

    fireEvent.click(screen.getByRole('link', { name: /Voltar para Nutrição/ }));
    expect(back).toHaveBeenCalledTimes(calls);
  });

  it('não usa histórico externo numa entrada por link direto', () => {
    history.replaceState(null, '', '/nutrition/plan');
    render(<Page />);
    expect(screen.getByRole('link', { name: /Voltar/ })).toHaveAttribute('href', '/nutrition');
  });

  it('bloqueia apenas o segundo clique imediato no mesmo destino interno', () => {
    history.replaceState(null, '', '/nutrition');
    render(<Page />);
    const link = screen.getByRole('link', { name: 'Abrir plano' });
    const click = vi.fn();
    link.addEventListener('click', click);
    fireEvent.click(link);
    fireEvent.click(link);
    expect(click).toHaveBeenCalledTimes(1);
    fireEvent.click(link, { ctrlKey: true });
    expect(click).toHaveBeenCalledTimes(2);
  });
});

it('não deixa o segundo toque no mesmo lugar acionar o conteúdo que acaba de entrar', () => {
  history.replaceState(null, '', '/nutrition');
  const view = render(<Page />);
  const position = { clientX: 120, clientY: 24, detail: 1 };
  fireEvent.click(screen.getByRole('link', { name: 'Abrir plano' }), position);
  history.pushState(null, '', '/nutrition/plan');
  view.rerender(<Page />);
  const title = screen.getByRole('heading');
  const click = vi.fn();
  title.addEventListener('click', click);
  fireEvent.click(title, { ...position, detail: 2 });
  expect(click).not.toHaveBeenCalled();
  fireEvent.click(title, { ...position, clientX: 180 });
  expect(click).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
  'volta à linha Conversas com passagem por /chat = %s',
  async (intermediate) => {
    history.replaceState(null, '', '/you');
    const view = render(<Page />);
    fireEvent.click(screen.getByRole('link', { name: 'Conversas' }));
    if (intermediate) {
      history.pushState(null, '', '/chat');
      view.rerender(<Page />);
      history.replaceState(null, '', '/chat/1816656d-961c-4cf7-8d9f-fe74507c3408');
    } else history.pushState(null, '', '/chat/1816656d-961c-4cf7-8d9f-fe74507c3408');
    view.rerender(<Page />);
    history.replaceState(null, '', '/you');
    window.dispatchEvent(new PopStateEvent('popstate'));
    view.rerender(<Page />);
    await waitFor(() => expect(screen.getByRole('link', { name: 'Conversas' })).toHaveFocus());
  },
);

function PanelPage() {
  return (
    <TopBarProvider>
      <div hidden>
        <header>
          <h1>Barra do celular</h1>
        </header>
      </div>
      <main>
        <div data-page-scroll>
          {location.pathname === '/org/g/members' ? (
            <a href="/org/g/members/m" onClick={(e) => e.preventDefault()}>
              Ficha
            </a>
          ) : (
            <h1>Ficha aberta</h1>
          )}
        </div>
      </main>
    </TopBarProvider>
  );
}

it('no painel largo ignora o título oculto do celular e volta à linha na rolagem interna', async () => {
  history.replaceState(null, '', '/org/g/members');
  const view = render(<PanelPage />);
  const panel = document.querySelector<HTMLElement>('[data-page-scroll]')!;
  panel.scrollTop = 312;
  fireEvent.click(screen.getByRole('link', { name: 'Ficha' }));
  history.pushState(null, '', '/org/g/members/m');
  view.rerender(<PanelPage />);
  await waitFor(() => expect(screen.getByText('Ficha aberta')).toHaveFocus());
  expect(panel.scrollTop).toBe(0);
  history.replaceState(null, '', '/org/g/members');
  window.dispatchEvent(new PopStateEvent('popstate'));
  view.rerender(<PanelPage />);
  await waitFor(() => expect(screen.getByRole('link', { name: 'Ficha' })).toHaveFocus());
  expect(panel.scrollTop).toBe(312);
});
