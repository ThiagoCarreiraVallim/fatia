import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppTopBar, TopBarProvider } from '../app-top-bar';

vi.mock('next/navigation', () => ({ usePathname: () => window.location.pathname }));

function Page() {
  return (
    <TopBarProvider>
      <AppTopBar />
      <main>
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
  window.history.replaceState(null, '', '/');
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
