'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { CheckIcon, LoaderCircleIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatElapsed } from './dictation-machine';

/**
 * As barras do ditado que ficam no lugar do campo (prancha Al-M17, #544, espelho de
 * `apps/mobile/src/components/chat/dictation-bar.tsx` da #519): gravando (ponto pulsando, tempo,
 * onda, Cancelar e Parar) e transcrevendo (spinner e "Transcrevendo…"). Com "reduzir movimento",
 * tudo fica parado (`globals.css`).
 */

/** As alturas das dez barras da onda, como na prancha. */
const WAVE = [0.4, 0.8, 0.55, 1, 0.65, 0.3, 0.75, 0.45, 0.9, 0.35];

function Elapsed({ startedAt }: { startedAt: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt]);
  return (
    <span className="text-[15px] font-bold tabular-nums text-danger">
      {formatElapsed(startedAt === null ? 0 : now - startedAt)}
    </span>
  );
}

export function RecordingBar({
  startedAt,
  ready,
  onCancel,
  onStop,
}: {
  startedAt: number | null;
  /** `false` enquanto o navegador pede o microfone: a barra já aparece, Parar e Cancelar esperam. */
  ready: boolean;
  onCancel: () => void;
  onStop: () => void;
}) {
  return (
    // Sem live region na barra: o tempo muda a cada segundo e o leitor de tela o leria sem
    // parar (e a fala dele entraria na gravação). A entrada no estado é anunciada uma vez.
    <div
      data-testid="dictation-recording"
      className="anim-up flex h-14 items-center gap-2 rounded-full bg-danger/[0.12] pl-[18px] pr-1.5"
    >
      <span className="sr-only" role="status">
        {ready ? 'Gravando. Toque em Parar para transcrever.' : 'Preparando o microfone…'}
      </span>
      <span
        aria-hidden
        className="anim-pulse-danger block size-2.5 shrink-0 rounded-full bg-danger"
      />
      <Elapsed startedAt={startedAt} />
      {/* A onda tem a largura do celular da prancha; no computador ela não estica as barras. */}
      <span className="flex min-w-0 flex-1">
        <span aria-hidden className="flex h-[22px] w-full max-w-[240px] items-end gap-[3px]">
          {WAVE.map((height, i) => (
            <span
              key={i}
              className="anim-wave h-full flex-1 rounded-[3px] bg-danger opacity-85"
              style={
                {
                  '--wave-h': height,
                  animationDuration: `${520 + (i % 3) * 90}ms`,
                  animationDelay: `${i * 60}ms`,
                } as CSSProperties
              }
            />
          ))}
        </span>
      </span>
      <button
        type="button"
        aria-label="Cancelar o ditado"
        disabled={!ready}
        onClick={onCancel}
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-foreground hover:bg-foreground/5 disabled:opacity-50"
      >
        <XIcon size={16} aria-hidden />
      </button>
      <button
        type="button"
        aria-label="Parar e transcrever"
        disabled={!ready}
        onClick={onStop}
        className={cn(
          'anim-press flex size-11 shrink-0 items-center justify-center rounded-full bg-danger text-white',
          !ready && 'opacity-60',
        )}
      >
        <CheckIcon size={16} strokeWidth={2.5} aria-hidden />
      </button>
    </div>
  );
}

export function TranscribingBar() {
  return (
    <div
      role="status"
      aria-busy
      data-testid="dictation-transcribing"
      className="anim-up flex h-14 items-center gap-3 rounded-full bg-card px-[18px]"
    >
      <LoaderCircleIcon
        size={16}
        className="shrink-0 animate-spin text-primary motion-reduce:animate-none"
        aria-hidden
      />
      <span className="text-sm text-muted-foreground">Transcrevendo…</span>
    </div>
  );
}

/** O aviso de falha do ditado, com fundo e botão de fechar (o app tem o mesmo). */
export function DictationError({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-center gap-2 rounded-xl bg-danger/10 py-2 pl-3 pr-1.5 text-xs text-foreground"
    >
      <span className="min-w-0 flex-1">{message}</span>
      <button
        type="button"
        aria-label="Fechar o aviso do ditado"
        onClick={onDismiss}
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
      >
        <XIcon size={14} aria-hidden />
      </button>
    </div>
  );
}
