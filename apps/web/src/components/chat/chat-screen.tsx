'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuiState } from '@assistant-ui/react';
import { SquarePen } from 'lucide-react';
import { EmptyState, EmptyStateGreeting } from '@/components/elements/empty-state';
import { headerButtonClass } from '@/components/layout/tab-header';
import { TopBarActions, useTopBarTitle } from '@/components/layout/app-top-bar';
import {
  useCabecalhoDaConversa,
  useConversaAberta,
  useDisponibilidadeDoChat,
} from './chat-runtime-provider';
import { LinhaDoAgente } from './agente';
import { ConversationsDrawer, novaConversa } from './conversas';
import { MemoriesDrawer } from './memorias';
import { AiSettingsDrawer } from './config-da-ia';
import { UpsellIA } from './upsell-ia';
import { ChatThread } from './thread';

/**
 * A tela do chat: o nome da conversa e a gaveta de conversas (com a config da IA dentro) vão
 * para a barra de topo; aqui ficam a conversa e o composer.
 *
 * Instância sem agente mostra que o chat não existe aqui, em vez de uma caixa
 * que sempre falha: uma funcionalidade que sempre erra é pior que uma que não
 * aparece, e o auto-hospedado sem IA continua um produto inteiro.
 */
export function ChatScreen() {
  const router = useRouter();
  const openId = useConversaAberta();
  // Do servidor, e não só da lista do runtime: o nome é gerado depois do primeiro
  // turno, e a lista do runtime não é relida.
  const fromServer = useCabecalhoDaConversa(openId).data?.title;
  const fromRuntime = useAuiState((s) => s.threadListItem?.title);
  const title = fromServer ?? fromRuntime ?? 'Chat';
  const availability = useDisponibilidadeDoChat();
  const [memoriasAbertas, setMemoriasAbertas] = useState(false);
  const [configAberta, setConfigAberta] = useState(false);
  useTopBarTitle(title);

  return (
    <div
      /*
        `6.5rem` = a barra de topo (`h-14`, 3.5rem) + `pt-4` (1rem) + `pb-8`
        (2rem) do `<main>` de `(app)`; mais as áreas seguras que o wrapper do
        layout soma. A barra de baixo some no chat (tarefa de foco), e o
        respiro dela (`BottomSpacer`) também.
        Subtrair menos faz a caixa passar da tela, e com a barra visível o
        campo ficaria DENTRO dela: visível e intocável (#255).
        `chat-cabe-na-tela.test.ts` amarra esta conta à do layout.
      */
      className="flex h-[calc(100dvh-6.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col"
    >
      <TopBarActions>
        {/* Só o essencial no topo (#487): a lista e a conversa nova. A config da IA (e, por
            dentro dela, as memórias e a busca na web) abre da gaveta de conversas. */}
        <ConversationsDrawer aberta={openId} onOpenSettings={() => setConfigAberta(true)} />
        {/* Como no app: começar outra conversa a um toque, sem abrir a gaveta. */}
        <button
          type="button"
          aria-label="Nova conversa"
          onClick={() => router.push(novaConversa())}
          className={headerButtonClass()}
        >
          <SquarePen size={20} aria-hidden />
        </button>
      </TopBarActions>
      <AiSettingsDrawer
        open={configAberta}
        onOpenChange={setConfigAberta}
        onOpenMemories={() => setMemoriasAbertas(true)}
      />
      <MemoriesDrawer open={memoriasAbertas} onOpenChange={setMemoriasAbertas} />
      <LinhaDoAgente />

      {availability?.available === false ? (
        <EmptyState className="my-auto max-w-none self-center">
          <EmptyStateGreeting>O chat com IA não está ligado nesta instância.</EmptyStateGreeting>
        </EmptyState>
      ) : availability?.reason === 'plan_required' ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <UpsellIA />
        </div>
      ) : (
        <ChatThread />
      )}
    </div>
  );
}
