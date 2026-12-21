'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LoaderCircle,
  MessagesSquare,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import {
  AI_SETTINGS_COPY,
  deleteConversation,
  friendlyErrorMessage,
  listConversations,
  groupConversationsByDay,
  renameConversation,
  type ChatConversationSummary,
} from '@fatia/api-client';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import { useDiscardGuard } from '@/components/ui/discard-guard';
import { Button } from '@/components/ui/button';
import { headerButtonClass } from '@/components/layout/tab-header';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { ghostButton, inkButton } from '@/components/elements/surfaces';
import { CHAVE_DAS_CONVERSAS } from './chat-runtime-provider';

/**
 * As conversas, numa gaveta: buscar, abrir, renomear, apagar e começar outra.
 *
 * Gaveta, e não barra lateral: o PWA é de celular, com a barra de navegação fixa
 * embaixo, e uma coluna permanente comeria a conversa. Apagar pede um segundo
 * toque no mesmo lugar em vez de um `confirm()` — o diálogo nativo quebra o
 * visual e não é alcançável do mesmo jeito pelo leitor de tela.
 */

export function novaConversa(): string {
  return `/chat/${crypto.randomUUID()}`;
}

function RenameConversation({
  conversation,
  onDone,
}: {
  conversation: ChatConversationSummary;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const original = conversation.title ?? '';
  const [title, setTitle] = useState(original);
  const rename = useMutation({
    mutationFn: (value: string) => renameConversation(conversation.id, value),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_DAS_CONVERSAS });
      onDone();
    },
  });
  const { confirm, dialog } = useDiscardGuard(!rename.isPending && title !== original);
  return (
    <>
      <DrawerHeader>
        <DrawerTitle>Novo nome da conversa</DrawerTitle>
        <DrawerDescription className="sr-only">{original}</DrawerDescription>
      </DrawerHeader>
      <form
        className="flex flex-col gap-3 px-4 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim() && !rename.isPending) rename.mutate(title.trim());
        }}
      >
        <Input
          autoFocus
          aria-label="Novo nome da conversa"
          value={title}
          maxLength={80}
          onChange={(event) => setTitle(event.target.value)}
          className="min-h-12 text-base"
        />
        {rename.isError && (
          <p role="alert" className="text-sm text-danger">
            {friendlyErrorMessage(rename.error)}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            className="grow basis-28"
            variant="secondary"
            disabled={rename.isPending}
            onClick={() => confirm(onDone)}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            className="grow basis-28"
            disabled={!title.trim() || rename.isPending}
          >
            Salvar nome
          </Button>
        </div>
      </form>
      {dialog}
    </>
  );
}

function Item({
  conversa,
  aberta,
  onAbrir,
  onRename,
}: {
  conversa: ChatConversationSummary;
  aberta: boolean;
  onAbrir: () => void;
  onRename: (button: HTMLButtonElement) => void;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const remove = useMutation({
    mutationFn: () => deleteConversation(conversa.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CHAVE_DAS_CONVERSAS });
      if (aberta) router.push(novaConversa());
    },
  });

  const esperando = conversa.state === 'waiting';
  const pensando = conversa.state === 'thinking';
  const linha = esperando
    ? `Esperando você${conversa.preview ? ` · ${conversa.preview}` : ''}`
    : pensando
      ? 'Fatia está pensando…'
      : conversa.preview;
  return (
    <div
      className={cn(
        'group flex items-center gap-1 rounded-lg px-2',
        aberta && 'bg-foreground/[0.06]',
      )}
    >
      <button
        type="button"
        onClick={onAbrir}
        aria-current={aberta ? 'page' : undefined}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 py-2.5 text-left"
      >
        {/* O estado da conversa (prancha Al-M6): o ponto verde espera a pessoa; o giro, o
            assistente ainda respondendo. */}
        <span aria-hidden className="grid w-2.5 shrink-0 place-items-center">
          {esperando ? <span className="size-2.5 rounded-full bg-primary" /> : null}
          {pensando ? (
            <LoaderCircle className="size-3.5 animate-spin text-success motion-reduce:animate-none" />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words text-sm font-semibold text-foreground">
            {conversa.title ?? 'Nova conversa'}
          </span>
          {linha ? (
            <span
              className={cn(
                'block truncate text-xs',
                esperando ? 'text-success' : 'text-muted-foreground',
              )}
            >
              {linha}
            </span>
          ) : null}
        </span>
      </button>
      <button
        type="button"
        aria-label={`Renomear ${conversa.title ?? 'conversa'}`}
        onClick={(event) => onRename(event.currentTarget)}
        className={cn(ghostButton, 'size-11 shrink-0 rounded-full text-muted-foreground')}
      >
        <Pencil size={14} aria-hidden />
      </button>
      <button
        type="button"
        aria-label={
          confirmandoExclusao ? 'Confirmar exclusão' : `Apagar ${conversa.title ?? 'conversa'}`
        }
        disabled={remove.isPending}
        onClick={() => (confirmandoExclusao ? remove.mutate() : setConfirmandoExclusao(true))}
        onBlur={() => setConfirmandoExclusao(false)}
        className={cn(
          ghostButton,
          'min-h-11 min-w-11 shrink-0 rounded-full p-1.5',
          confirmandoExclusao ? 'text-danger' : 'text-muted-foreground',
        )}
      >
        {confirmandoExclusao ? (
          <span className="text-xs font-semibold">Apagar?</span>
        ) : (
          <Trash2 size={14} aria-hidden />
        )}
      </button>
    </div>
  );
}

/**
 * A gaveta das conversas. A config da IA (modos, busca na web, memórias) abre daqui: o topo do
 * chat fica só com o essencial, a lista e a conversa nova (#487).
 */
export function ConversationsDrawer({
  aberta,
  onOpenSettings,
}: {
  aberta: string | undefined;
  onOpenSettings?: () => void;
}) {
  const router = useRouter();
  const [visivel, setVisivel] = useState(false);
  const [editing, setEditing] = useState<ChatConversationSummary | null>(null);
  const renameButton = useRef<HTMLButtonElement | null>(null);
  const [busca, setBusca] = useState('');
  const termo = busca.trim();
  const { data: conversas = [], isLoading } = useQuery({
    queryKey: [...CHAVE_DAS_CONVERSAS, termo],
    queryFn: () => listConversations(termo || undefined),
    enabled: visivel,
  });

  const openPage = (caminho: string) => {
    setVisivel(false);
    router.push(caminho);
  };

  return (
    <Drawer
      open={visivel}
      onOpenChange={(open) => {
        setVisivel(open);
        if (!open) setEditing(null);
      }}
    >
      <DrawerTrigger aria-label="Conversas" className={headerButtonClass()}>
        <MessagesSquare size={20} aria-hidden />
      </DrawerTrigger>
      <DrawerContent className="max-h-[85vh]">
        {editing && (
          <RenameConversation
            conversation={editing}
            onDone={() => {
              setEditing(null);
              requestAnimationFrame(() => renameButton.current?.focus({ preventScroll: true }));
            }}
          />
        )}
        <div className={editing ? 'hidden' : 'contents'}>
          <DrawerHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <DrawerTitle>Conversas</DrawerTitle>
              <DrawerDescription className="sr-only">
                Abrir, renomear ou apagar uma conversa com o assistente.
              </DrawerDescription>
            </div>
            {onOpenSettings ? (
              <button
                type="button"
                aria-label={AI_SETTINGS_COPY.title}
                title={AI_SETTINGS_COPY.title}
                onClick={() => {
                  setVisivel(false);
                  onOpenSettings();
                }}
                className={cn(headerButtonClass(), 'ml-auto')}
              >
                <Settings2 size={18} aria-hidden />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => openPage(novaConversa())}
              className={cn(
                inkButton,
                'flex min-h-11 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold',
              )}
            >
              <Plus size={14} aria-hidden />
              Nova conversa
            </button>
          </DrawerHeader>
          <div className="relative px-4 pb-2">
            <Search
              size={14}
              className="pointer-events-none absolute left-7 top-6 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              aria-label="Buscar conversa"
              placeholder="Buscar pelo nome"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              className="min-h-12 pl-9 text-base"
            />
          </div>
          <nav aria-label="Lista de conversas" className="overflow-y-auto px-2 pb-6">
            {isLoading ? (
              <p className="px-2 py-4 text-sm text-muted-foreground">Carregando…</p>
            ) : conversas.length === 0 ? (
              <p className="px-2 py-4 text-sm text-muted-foreground">
                {termo ? 'Nenhuma conversa com esse nome.' : 'Nenhuma conversa ainda.'}
              </p>
            ) : (
              groupConversationsByDay(conversas).map(({ label, items }) => (
                <section key={label} className="mb-2">
                  <h3 className="px-2 pb-1 pt-3 text-sm text-muted-foreground">{label}</h3>
                  {items.map((conversa) => (
                    <Item
                      key={conversa.id}
                      conversa={conversa}
                      aberta={conversa.id === aberta}
                      onRename={(button) => {
                        renameButton.current = button;
                        setEditing(conversa);
                      }}
                      onAbrir={() => openPage(`/chat/${conversa.id}`)}
                    />
                  ))}
                </section>
              ))
            )}
          </nav>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
