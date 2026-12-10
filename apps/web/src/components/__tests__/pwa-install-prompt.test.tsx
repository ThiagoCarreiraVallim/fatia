import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PwaInstallPrompt } from '../pwa-install-prompt';

/**
 * #527: o aviso "Instale o Fatia" cobria o fim das páginas. Agora ele entra no
 * fluxo da página (empurra o conteúdo, não fica por cima) e só nas telas com a
 * barra de baixo; nas tarefas de foco (conversa, câmera, sessão) não aparece.
 */
const chrome = vi.hoisted(() => ({ visible: true }));
vi.mock('@/components/layout/bottom-nav', () => ({
  useBottomChrome: () => ({ visible: chrome.visible }),
}));

const DISMISS_KEY = 'fatia:pwa-install-dismissed';

function offerInstall() {
  const e = new Event('beforeinstallprompt', { cancelable: true });
  Object.assign(e, {
    prompt: vi.fn(async () => {}),
    userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
  });
  act(() => {
    window.dispatchEvent(e);
  });
}

/** Algum ancestral (ou ele mesmo) com `fixed`, `absolute` ou `sticky`. */
function floatingAncestor(el: HTMLElement | null): HTMLElement | null {
  for (let a = el; a; a = a.parentElement) {
    if (/(^|\s)(fixed|absolute|sticky)(\s|$)/.test(a.className)) return a;
  }
  return null;
}

describe('PwaInstallPrompt', () => {
  beforeEach(() => {
    localStorage.clear();
    chrome.visible = true;
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
  });

  it('aparece no fluxo da página, sem flutuar por cima do conteúdo', () => {
    render(
      <main>
        <PwaInstallPrompt />
        <p>conteúdo da página</p>
      </main>,
    );
    offerInstall();
    const aviso = screen.getByText('Instale o Fatia');
    expect(floatingAncestor(aviso)).toBeNull();
    // Vem antes do conteúdo, no topo da página: empurra, não cobre.
    const p = screen.getByText('conteúdo da página');
    expect(aviso.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('fechar tira o aviso inteiro e lembra a escolha', () => {
    const { container } = render(<PwaInstallPrompt />);
    offerInstall();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso de instalação' }));
    expect(screen.queryByText('Instale o Fatia')).toBeNull();
    // Nada de espaço reservado sobrando: o layout volta ao que era.
    expect(container.innerHTML).toBe('');
    expect(localStorage.getItem(DISMISS_KEY)).not.toBeNull();
  });

  it('não aparece nas tarefas de foco, sem a barra de baixo', () => {
    chrome.visible = false;
    render(<PwaInstallPrompt />);
    offerInstall();
    expect(screen.queryByText('Instale o Fatia')).toBeNull();
  });
});
