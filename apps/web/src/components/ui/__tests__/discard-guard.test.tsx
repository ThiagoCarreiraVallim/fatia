import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent, { PointerEventsCheckLevel } from '@testing-library/user-event';
import { useState } from 'react';
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { DiscardGuard, useDiscardGuard } from '@/components/ui/discard-guard';
import { isDismissSwipe } from '@/components/ui/drawer-guard';

/**
 * "Descartar alterações?" na folha da web (#543, o #483 do app): com rascunho
 * mexido, tocar fora, o Esc, o arrasto para baixo e o "x" perguntam antes de
 * fechar. Sem rascunho, fecham como sempre.
 */

function Sheet({
  dirty,
  onOpenChange,
  description,
}: {
  dirty: boolean;
  onOpenChange: (open: boolean) => void;
  description?: string;
}) {
  return (
    <Drawer open onOpenChange={onOpenChange}>
      <DrawerContent aria-describedby={undefined}>
        <DrawerTitle>Editar item</DrawerTitle>
        <DiscardGuard dirty={dirty} description={description} />
        <DrawerClose>Fechar</DrawerClose>
        <p>conteúdo</p>
      </DrawerContent>
    </Drawer>
  );
}

const sheet = () => screen.getByRole('dialog', { name: 'Editar item' });

/**
 * Um ponto da página fora da folha. Novo a cada teste: o user-event guarda no
 * elemento a última leitura do `pointer-events` (a folha modal põe `none` no
 * resto da página) e a reaproveita mesmo com a checagem desligada.
 */
function outside(): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  return el;
}

describe('DiscardGuard', () => {
  it('sem rascunho, tocar fora fecha sem perguntar', async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    render(<Sheet dirty={false} onOpenChange={onOpenChange} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await user.click(outside());
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('sem rascunho, o Esc fecha sem perguntar', async () => {
    const onOpenChange = vi.fn();
    render(<Sheet dirty={false} onOpenChange={onOpenChange} />);
    fireEvent.keyDown(sheet(), { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.queryByText('Descartar alterações?')).not.toBeInTheDocument();
  });

  it('com rascunho, o Esc não fecha: pergunta, e "Continuar editando" mantém a folha', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Sheet
        dirty
        onOpenChange={onOpenChange}
        description="A quantidade nova ainda não foi salva."
      />,
    );
    fireEvent.keyDown(sheet(), { key: 'Escape' });
    expect(await screen.findByText('Descartar alterações?')).toBeInTheDocument();
    expect(screen.getByText('A quantidade nova ainda não foi salva.')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Continuar editando' }));
    await waitFor(() =>
      expect(screen.queryByText('Descartar alterações?')).not.toBeInTheDocument(),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(sheet()).toBeInTheDocument();
  });

  it('com rascunho, "Descartar" fecha a folha', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Sheet dirty onOpenChange={onOpenChange} />);
    fireEvent.keyDown(sheet(), { key: 'Escape' });
    await user.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('com rascunho, tocar fora da folha pergunta em vez de fechar', async () => {
    const onOpenChange = vi.fn();
    // A folha modal tira o ponteiro do resto da página (pointer-events: none).
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    render(<Sheet dirty onOpenChange={onOpenChange} />);
    // O Radix só passa a ouvir o toque fora no tick seguinte à abertura.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await user.click(outside());
    expect(await screen.findByText('Descartar alterações?')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('com rascunho, o "x" (DrawerClose) pergunta em vez de não fazer nada', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Sheet dirty onOpenChange={onOpenChange} />);
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(await screen.findByText('Descartar alterações?')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('com rascunho, arrastar a folha para baixo pergunta', async () => {
    const onOpenChange = vi.fn();
    render(<Sheet dirty onOpenChange={onOpenChange} />);
    const text = screen.getByText('conteúdo');
    fireEvent.pointerDown(text, { clientX: 100, clientY: 200, pointerId: 1 });
    fireEvent.pointerUp(text, { clientX: 104, clientY: 340, pointerId: 1 });
    expect(await screen.findByText('Descartar alterações?')).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('o rascunho que volta ao original deixa de perguntar', async () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(<Sheet dirty onOpenChange={onOpenChange} />);
    rerender(<Sheet dirty={false} onOpenChange={onOpenChange} />);
    fireEvent.keyDown(sheet(), { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

function FormInSheet({ onCancel }: { onCancel: () => void }) {
  const [name, setName] = useState('');
  const guard = useDiscardGuard(name !== '');
  return (
    <>
      <label>
        Nome
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button type="button" onClick={() => guard.confirm(onCancel)}>
        Cancelar
      </button>
      {guard.dialog}
    </>
  );
}

describe('useDiscardGuard().confirm', () => {
  function renderForm(onCancel: () => void) {
    return render(
      <Drawer open onOpenChange={() => undefined}>
        <DrawerContent aria-describedby={undefined}>
          <DrawerTitle>Novo alimento</DrawerTitle>
          <FormInSheet onCancel={onCancel} />
        </DrawerContent>
      </Drawer>,
    );
  }

  it('sem rascunho, a ação roda direto', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    renderForm(onCancel);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('com rascunho, pergunta e só roda a ação no "Descartar"', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    renderForm(onCancel);
    await user.type(screen.getByRole('textbox', { name: 'Nome' }), 'Pão');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText('Descartar alterações?')).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('isDismissSwipe', () => {
  it('folha de baixo: arrastar para baixo o bastante fecha', () => {
    expect(isDismissSwipe({ x: 0, y: 100 }, { x: 5, y: 200 }, 'bottom')).toBe(true);
  });
  it('folha de baixo: pouco, para cima ou de lado não conta', () => {
    expect(isDismissSwipe({ x: 0, y: 100 }, { x: 0, y: 130 }, 'bottom')).toBe(false);
    expect(isDismissSwipe({ x: 0, y: 300 }, { x: 0, y: 100 }, 'bottom')).toBe(false);
    expect(isDismissSwipe({ x: 0, y: 100 }, { x: 200, y: 180 }, 'bottom')).toBe(false);
  });
  it('painel da direita (desktop): arrastar para a direita fecha', () => {
    expect(isDismissSwipe({ x: 100, y: 0 }, { x: 220, y: 10 }, 'right')).toBe(true);
    expect(isDismissSwipe({ x: 100, y: 0 }, { x: 100, y: 220 }, 'right')).toBe(false);
  });
});

it.each([false, true])(
  'devolve o foco ao abrir e fechar a folha controlada (busca automática: %s)',
  async (search) => {
    function Example() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>Abrir</button>
          <Drawer open={open} onOpenChange={setOpen}>
            <DrawerContent aria-describedby={undefined}>
              <DrawerTitle>Adicionar</DrawerTitle>
              {search && <input aria-label="Buscar alimento" autoFocus />}
              <DrawerClose>Pronto</DrawerClose>
            </DrawerContent>
          </Drawer>
        </>
      );
    }
    const user = userEvent.setup();
    render(<Example />);
    const opener = screen.getByRole('button', { name: 'Abrir' });
    await user.click(opener);
    const target = search
      ? screen.getByRole('textbox', { name: 'Buscar alimento' })
      : screen.getByRole('heading', { name: 'Adicionar' });
    await waitFor(() => expect(target).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Pronto' }));
    await waitFor(() => expect(opener).toHaveFocus());
  },
);
