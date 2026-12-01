'use client';

import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { communityPageApi, type CommunityPageStaff } from '@fatia/api-client';
import { CHECKLIST_LABEL } from '@/lib/community-page';

/**
 * A faixa "Só a equipe vê" da página pública (Si-01, #416). Só aparece se a
 * API responder: quem não é da equipe recebe 404 e a faixa nem nasce. A
 * escolha "Esconder" é uma preferência de tela, guardada por pessoa e por
 * comunidade neste aparelho.
 */
export function CommunityStaffBand({
  slug,
  userId,
  shareTitle,
  shareLine,
  coverUrl,
  onStaff,
}: {
  slug: string;
  userId: string;
  shareTitle: string;
  shareLine: string;
  coverUrl: string | null;
  /** Avisa a página que quem olha é da equipe: a visita não conta. */
  onStaff?: () => void;
}) {
  const key = `fatia:community-band:${userId}:${slug}`;
  const [hidden, setHidden] = useState(
    // Sem efeito: a faixa só desenha depois da resposta da API, já no navegador.
    () => typeof window !== 'undefined' && window.localStorage.getItem(key) === '1',
  );

  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['community-page-staff', slug],
    queryFn: () => communityPageApi.staff(slug),
    retry: false,
    staleTime: 60_000,
  });
  useEffect(() => {
    if (q.data) onStaff?.();
  }, [q.data, onStaff]);
  const toggle = useMutation({
    mutationFn: (on: boolean) => communityPageApi.setPublicProfile(q.data!.groupId, on),
    onSuccess: (r) =>
      qc.setQueryData<CommunityPageStaff>(['community-page-staff', slug], (old) =>
        old ? { ...old, publicProfile: r.publicProfile } : old,
      ),
  });

  const s = q.data;
  if (!s || hidden) return null;
  const done = s.checklist.filter((c) => c.done).length;
  return (
    <aside className="wrap card cp-band" aria-label="Só a equipe vê esta faixa">
      <div className="cp-band__row">
        <b>Só a equipe vê esta faixa</b>
        <span className="muted">
          <b className="num">{s.visits30d.toLocaleString('pt-BR')}</b> visitas em 30 dias
        </span>
        <span className="muted">
          <b className="num accent">{s.joins30d.toLocaleString('pt-BR')}</b> entraram por esta
          página
        </span>
        <span className="grow" />
        <a className="btn btn--quiet btn--sm" href={`/org/${s.groupId}/origins`}>
          Ver origens
        </a>
        <button
          type="button"
          className="btn btn--quiet btn--sm"
          onClick={() => {
            window.localStorage.setItem(key, '1');
            setHidden(true);
          }}
        >
          Esconder
        </button>
      </div>
      <div className="cp-band__check">
        <span className="t-small muted">Pronta para publicar · {done}/5</span>
        {s.checklist.map((c) =>
          s.canEdit ? (
            <a
              key={c.key}
              href={`/org/${s.groupId}/settings`}
              className={`chip ${c.done ? 'chip--ok' : 'chip--todo'}`}
            >
              {CHECKLIST_LABEL[c.key]}
              {c.done ? '' : ' · falta'}
            </a>
          ) : (
            <span key={c.key} className={`chip ${c.done ? 'chip--ok' : 'chip--todo'}`}>
              {CHECKLIST_LABEL[c.key]}
              {c.done ? '' : ' · falta'}
            </span>
          ),
        )}
      </div>
      <label className="cp-switch">
        <input
          type="checkbox"
          checked={s.publicProfile}
          disabled={toggle.isPending}
          onChange={(e) => toggle.mutate(e.target.checked)}
        />
        Mostrar meu nome e papel na equipe desta página
      </label>
      <div className="cp-band__preview">
        <div className="cp-band__thumb">
          {coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta, fora do otimizador
            <img src={coverUrl} alt="" />
          )}
        </div>
        <div>
          <p className="t-eyebrow">Prévia ao compartilhar</p>
          <b>{shareTitle}</b>
          <p className="t-small muted">{shareLine}</p>
        </div>
      </div>
    </aside>
  );
}

/**
 * O pedaço da página que roda no navegador: a visita e, para quem está logado,
 * a faixa da equipe.
 */
export function CommunityPageLive(props: {
  slug: string;
  visitUrl: string;
  userId: string | null;
  shareTitle: string;
  shareLine: string;
  coverUrl: string | null;
}) {
  const markStaff = useCommunityVisit(props.visitUrl);
  if (!props.userId) return null;
  return (
    <CommunityStaffBand
      slug={props.slug}
      userId={props.userId}
      shareTitle={props.shareTitle}
      shareLine={props.shareLine}
      coverUrl={props.coverUrl}
      onStaff={markStaff}
    />
  );
}

/**
 * A visita conta pelo navegador, uma vez por carga: robô sem JavaScript e a
 * própria equipe não inflam o número. A API corta a repetição no dia.
 */
export function useCommunityVisit(url: string) {
  const [staff, setStaff] = useState(false);
  useEffect(() => {
    if (staff) return;
    // Espera a faixa responder: quem é da equipe marca `staff` antes disso.
    const t = window.setTimeout(() => {
      if (navigator.sendBeacon) navigator.sendBeacon(url);
      else void fetch(url, { method: 'POST', keepalive: true, credentials: 'omit' });
    }, 1500);
    return () => window.clearTimeout(t);
  }, [url, staff]);
  return useCallback(() => setStaff(true), []);
}
