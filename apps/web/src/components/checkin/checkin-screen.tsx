'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CHECKIN_VISIBILITY_NOTE,
  checkinApi,
  checkinErrorMessage,
  checkinFromLink,
  checkinResultLine,
  checkinResultTitle,
  type CheckinResult,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { WEEK_KEY } from '@/components/week/week-screen';

const VISITS_KEY = ['visits', 'mine'] as const;

/** O resultado da leitura (Al-S5): "Visita registrada", a linha e o atalho para o treino. */
export function CheckinResultCard({ r }: { r: CheckinResult }) {
  return (
    <section
      aria-live="polite"
      className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Icon name="check" size={28} />
      </span>
      <h2 className="font-display text-[22px] font-bold">{checkinResultTitle(r)}</h2>
      <p className="text-[15px]">{checkinResultLine(r)}</p>
      <p className="text-xs text-muted-foreground">{CHECKIN_VISIBILITY_NOTE}</p>
      <div className="flex w-full flex-col gap-2 pt-2">
        <Button asChild size="xl" full>
          <Link href="/workout">Começar treino de hoje</Link>
        </Button>
        <Button asChild variant="text" full>
          <Link href="/">Agora não</Link>
        </Button>
      </div>
    </section>
  );
}

/**
 * O QR da recepção aberto pela câmera do celular (#390, Al-S5 na web): o link
 * `/checkin/<id>?t=<token>` faz o check-in com o login da pessoa. Uma
 * tentativa só por token; "Ler de novo" pede para ler o QR outra vez.
 */
export function CheckinLinkScreen({ id, token }: { id?: string; token?: string }) {
  const qc = useQueryClient();
  const link = checkinFromLink({ id, t: token });
  const [state, setState] = useState<
    { step: 'sending' } | { step: 'done'; r: CheckinResult } | { step: 'failed'; message: string }
  >({ step: 'sending' });
  const sent = useRef(false);

  useEffect(() => {
    if (!link || sent.current) return;
    sent.current = true;
    checkinApi
      .checkin(link.groupId, link.token)
      .then((r) => {
        setState({ step: 'done', r });
        void qc.invalidateQueries({ queryKey: VISITS_KEY });
        void qc.invalidateQueries({ queryKey: WEEK_KEY });
      })
      .catch((err: unknown) => setState({ step: 'failed', message: checkinErrorMessage(err) }));
  }, [link, qc]);

  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      {!link ? (
        <EmptyState
          dsIcon="qr"
          title="Este link não é um check-in"
          description="Leia o QR da recepção da sua academia com a câmera do celular."
        />
      ) : state.step === 'sending' ? (
        <Skeleton className="h-[320px] rounded-card" aria-label="Registrando a visita" />
      ) : state.step === 'done' ? (
        <CheckinResultCard r={state.r} />
      ) : (
        <section
          role="alert"
          className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center"
        >
          <Icon name="alert" size={28} className="text-warning" />
          <p className="text-[15px]">{state.message}</p>
          <Button asChild variant="secondary">
            <Link href="/checkin">Ler de novo</Link>
          </Button>
        </section>
      )}
    </div>
  );
}

/**
 * Check-in (#390, Al-S5) na web: a câmera do celular lê o QR da recepção e
 * abre o link; esta tela explica isso e lista as visitas da pessoa.
 */
export function CheckinScreen() {
  const visits = useQuery({ queryKey: VISITS_KEY, queryFn: checkinApi.mine });
  return (
    <div className="flex flex-col gap-3 px-4 pb-8 pt-2">
      <section className="flex flex-col items-center gap-3 rounded-card bg-card p-6 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-3">
          <Icon name="qr" size={28} />
        </span>
        <h2 className="font-display text-[20px] font-bold">Leia o QR da recepção</h2>
        <p className="text-sm text-muted-foreground">
          Abra a câmera do celular e aponte para o QR da entrada. O link abre aqui e registra a
          visita. No app do Fatia, a leitura é pelo botão Check-in.
        </p>
        <p className="text-xs text-muted-foreground">{CHECKIN_VISIBILITY_NOTE}</p>
      </section>

      <section aria-label="Suas visitas" className="flex flex-col gap-2">
        <span className="px-1 text-[15px] font-bold">Suas visitas</span>
        {visits.isLoading && <Skeleton className="h-24 rounded-card" />}
        {visits.data?.length === 0 && (
          <p className="px-1 text-sm text-muted-foreground">Nenhuma visita registrada ainda.</p>
        )}
        {visits.data && visits.data.length > 0 && (
          <ul className="flex flex-col gap-1 rounded-card bg-card p-2">
            {visits.data.slice(0, 20).map((v) => (
              <li key={v.id} className="flex min-h-11 items-center gap-3 px-2 text-sm">
                <Icon name="pin" size={16} className="text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{v.community.name}</span>
                <span className="tabular-nums text-muted-foreground">
                  {v.date.slice(8, 10)}/{v.date.slice(5, 7)} · {v.time}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
