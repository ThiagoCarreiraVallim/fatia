import { expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PageDiscardGuard } from '../page-discard-guard';

it('a seta que volta pela entrada anterior usa o descarte já confirmado uma única vez', async () => {
  const navigation = new EventTarget();
  vi.stubGlobal('navigation', navigation);
  try {
    const user = userEvent.setup();
    const back = vi.fn();
    render(
      <>
        <a
          href="/workout/plans"
          onClick={(event) => {
            event.preventDefault();
            back();
          }}
        >
          Fechar
        </a>
        <PageDiscardGuard dirty />
      </>,
    );
    await user.click(screen.getByRole('link', { name: 'Fechar' }));
    expect(back).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(back).toHaveBeenCalledTimes(1);
    const traverse = () => {
      const event = Object.assign(new Event('navigate', { cancelable: true }), {
        navigationType: 'traverse',
        destination: {
          sameDocument: true,
          key: 'planos',
          url: new URL('/workout/plans?tab=planos', location.href).href,
        },
      });
      act(() => {
        navigation.dispatchEvent(event);
      });
      return event.defaultPrevented;
    };
    expect(traverse()).toBe(false);
    expect(traverse()).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});
