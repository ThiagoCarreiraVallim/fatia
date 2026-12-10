'use client';

import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
} from 'react';
import { ArrowUpIcon, ListPlusIcon, SquareIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { field, limeButton } from './surfaces';

/**
 * `elements-mobile-composer` do assistant-ui, adaptado. O Fatia é um PWA de
 * celular, então o composer de celular é o certo — não o de mesa, que carrega
 * anexo, comando de barra, menção e troca de modelo, nada disso existe aqui.
 *
 * O que mudou:
 *
 * **Campo de várias linhas.** O original é um `<input>`. Num chat isso corta a
 * pergunta longa numa linha que rola sozinha, e a pessoa não enxerga o que
 * escreveu antes de enviar. Virou `<textarea>` que cresce até um teto e então
 * rola.
 *
 * **Clipe e microfone só quando existem.** O element deixa os dois desabilitados
 * quando não recebem handler, mas um botão cinza que nunca vai funcionar é
 * promessa falsa na barra mais vista da tela. Quem sabe se a instância tem foto
 * e ditado é o chat, que os passa em `actions`; `attachments` é a fileira das
 * fotos escolhidas, acima do campo.
 *
 * **Sem a fileira de ações rápidas**, que no original fica acima do campo: as
 * sugestões daqui moram no `EmptyState`, onde servem de primeiro empurrão. Uma
 * segunda fileira, permanente, comeria altura de tela num aparelho onde a
 * conversa já disputa espaço com duas barras fixas.
 *
 * **Rótulos em português e vindos de fora**, porque são eles que os testes de
 * acessibilidade cobram — a #221 nasceu de foco perdido, e o campo precisa ter
 * nome estável para ser reencontrado.
 */

/** Teto do campo antes de virar rolagem: ~5 linhas, o resto vira scroll. */
const ALTURA_MAXIMA = 128;

export function MobileComposer({
  value,
  keyboardOpen,
  running,
  label,
  placeholder,
  sendLabel,
  stopLabel,
  ref,
  actions,
  attachments,
  takeover,
  canSend,
  disabled = false,
  onValueChange,
  onSend,
  onStop,
  onQueue,
  queueLabel = 'Enviar depois desta resposta',
  onFocus,
  onBlur,
  className,
  ...props
}: Omit<
  ComponentProps<'div'>,
  | 'children'
  // `ref` sai junto: no `div` ele é do `HTMLDivElement`, e aqui aponta para o
  // campo de texto — quem recebe é o `<textarea>`, não a caixa de fora.
  | 'ref'
  | 'value'
  | 'keyboardOpen'
  | 'running'
  | 'label'
  | 'placeholder'
  | 'onValueChange'
  | 'onSend'
  | 'onStop'
  | 'onFocus'
  | 'onBlur'
> & {
  value: string;
  keyboardOpen: boolean;
  running: boolean;
  label: string;
  placeholder: string;
  sendLabel: string;
  stopLabel: string;
  ref?: RefObject<HTMLTextAreaElement | null>;
  /** Botões ao lado do campo (foto, microfone). */
  actions?: ReactNode;
  attachments?: ReactNode;
  /**
   * O que toma o lugar do campo e do enviar enquanto existe: a barra do ditado, gravando ou
   * transcrevendo (prancha Al-M17, #544). O texto do campo fica guardado com quem chama.
   */
  takeover?: ReactNode;
  /** Envio liberado mesmo sem texto — uma foto sozinha é uma pergunta. */
  canSend?: boolean;
  /** Campo e envio travados — a conversa ainda está abrindo. */
  disabled?: boolean;
  onValueChange?: (value: string) => void;
  onSend?: () => void;
  onStop?: () => void;
  /**
   * Com resposta em andamento, guarda o que foi escrito para depois dela. Sem
   * isto, o Enter não faz nada enquanto o assistente responde.
   */
  onQueue?: () => void;
  queueLabel?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  const temTexto = canSend ?? value.trim() !== '';
  const enfileiravel = running && Boolean(onQueue) && temTexto;
  const proprio = useRef<HTMLTextAreaElement>(null);
  const campo = ref ?? proprio;

  // A altura é recalculada do zero a cada valor: sem zerar antes de medir, o
  // `scrollHeight` só sabe crescer e o campo nunca volta ao tamanho de uma linha
  // depois que a mensagem é enviada.
  useLayoutEffect(() => {
    const elemento = campo.current;
    if (!elemento) return;
    elemento.style.height = 'auto';
    elemento.style.height = `${Math.min(elemento.scrollHeight, ALTURA_MAXIMA)}px`;
  }, [campo, value]);

  return (
    <div
      data-slot="mobile-composer"
      className={cn(
        'flex w-full flex-col gap-2.5 rounded-t-[20px] border-t border-foreground/[0.07] bg-background px-3 pt-3 shadow-[0_-8px_24px_-16px_rgba(0,0,0,0.25)]',
        keyboardOpen ? 'pb-3' : 'pb-6',
        className,
      )}
      {...props}
    >
      {attachments}
      {takeover ?? (
        <div className="flex items-end gap-2">
          {/* O campo da prancha IA-Estados ("Campo: microfone e enviar"): pílula com contorno
            verde, a câmera dentro, à esquerda. */}
          <div
            className={cn(
              field,
              'flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-[22px] border border-primary/35 py-1 pl-1.5 pr-3',
              !actions && 'pl-3.5',
            )}
          >
            {actions}
            <textarea
              ref={campo}
              rows={1}
              value={value}
              disabled={disabled}
              onChange={(event) => onValueChange?.(event.target.value)}
              onFocus={onFocus}
              onBlur={onBlur}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.shiftKey) return;
                // Teclado de composição (acento, IME): o Enter fecha o candidato,
                // não envia. Sem isto, digitar "ç" no Android manda a mensagem pela
                // metade.
                if (event.nativeEvent.isComposing) return;
                event.preventDefault();
                if (disabled) return;
                if (enfileiravel) onQueue?.();
                else if (!running && temTexto) onSend?.();
              }}
              placeholder={placeholder}
              aria-label={label}
              /* `text-[16px]` não é escolha de estilo: abaixo de 16px o Safari do
               iPhone dá zoom ao focar o campo e a tela inteira sai do lugar. */
              className="min-w-0 flex-1 resize-none bg-transparent text-[16px] leading-snug text-foreground/85 outline-none placeholder:text-foreground/30"
            />
          </div>

          {enfileiravel ? (
            <button
              type="button"
              aria-label={queueLabel}
              onClick={onQueue}
              disabled={disabled}
              className={cn(
                field,
                'flex size-11 shrink-0 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-25',
              )}
            >
              <ListPlusIcon className="size-4" aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            aria-label={running ? stopLabel : sendLabel}
            onClick={running ? onStop : onSend}
            disabled={disabled || (!running && !(canSend ?? value.trim() !== ''))}
            className={cn(
              limeButton,
              'flex size-11 shrink-0 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-30',
            )}
          >
            {running ? (
              <SquareIcon className="size-3.5 fill-current" />
            ) : (
              <ArrowUpIcon className="size-5" />
            )}
          </button>
        </div>
      )}
    </div>
  );
}
