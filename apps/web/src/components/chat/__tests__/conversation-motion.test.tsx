import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Conversation, ConversationScrollButton } from '../conversation';

const scroll = vi.hoisted(() => vi.fn());
vi.mock('use-stick-to-bottom', () => ({
  StickToBottom: ({ initial, resize }: { initial: string; resize: string }) => (
    <div role="log">
      {initial} {resize}
    </div>
  ),
  useStickToBottomContext: () => ({ isAtBottom: false, scrollToBottom: scroll }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  scroll.mockClear();
});

it.each([true, false])(
  'aplica movimento reduzido (%s) ao abrir, receber e voltar ao fim',
  async (reduced) => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)' && reduced,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    render(
      <>
        <Conversation>Mensagem</Conversation>
        <ConversationScrollButton label="Última" />
      </>,
    );
    const mode = reduced ? 'instant' : 'smooth';
    expect(screen.getByRole('log')).toHaveTextContent(`${mode} ${mode}`);
    await userEvent.click(screen.getByRole('button', { name: 'Última' }));
    expect(scroll).toHaveBeenCalledWith({ animation: mode });
  },
);
