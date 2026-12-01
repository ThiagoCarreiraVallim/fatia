'use client';

import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Check, Eye } from 'lucide-react';
import { communityPageApi, type CommunityPageStaff } from '@fatia/api-client';
import { CHECKLIST_LABEL } from '@/lib/community-page';

/**
 * A faixa "Só a equipe vê esta faixa" da página pública (Si-01, #416). Só
 * aparece se a API responder: quem não é da equipe recebe 404 e a faixa nem
 * nasce. "Esconder" é preferência de tela, por pessoa e por comunidade, neste
 * aparelho. O "Mostrar meu nome" é o consentimento de cada pessoa da equipe
 * para aparecer em Equipe (a prancha não tem o controle; sem ele ninguém
 * aparece).
 */
export function CommunityStaffBand({
  slug,
  userId,
  onStaff,
}: {
  slug: string;
  userId: string;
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
    <aside className="cp-band" aria-label="Só a equipe vê esta faixa">
      <div className="row" style={{ gap: 16 }}>
        <span className="row" style={{ gap: 8 }}>
          <Eye size={16} style={{ color: 'var(--tx2)' }} aria-hidden />
          <b style={{ fontSize: 14 }}>Só a equipe vê esta faixa</b>
        </span>
        <span className="b2">
          <b className="tnum" style={{ color: 'var(--tx)' }}>
            {s.visits30d.toLocaleString('pt-BR')}
          </b>{' '}
          visitas em 30 dias
        </span>
        <span className="b2">
          <b className="tnum" style={{ color: 'var(--lime)' }}>
            {s.joins30d.toLocaleString('pt-BR')}
          </b>{' '}
          entraram por esta página
        </span>
        <span style={{ flex: 1 }} />
        <a className="btn ghost xs" href={`/org/${s.groupId}/origins`}>
          Ver origens
        </a>
        <button
          type="button"
          className="btn ghost xs"
          onClick={() => {
            window.localStorage.setItem(key, '1');
            setHidden(true);
          }}
        >
          Esconder
        </button>
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="b3" style={{ marginRight: 4 }}>
          Pronta para publicar · {done}/5
        </span>
        {s.checklist.map((c) => {
          const label = `${CHECKLIST_LABEL[c.key]}${c.done ? '' : ' · falta'}`;
          const icon = c.done ? (
            <Check size={14} aria-hidden />
          ) : (
            <AlertCircle size={14} aria-hidden />
          );
          const cls = `chip ${c.done ? 'ok' : 'todo'}`;
          return s.canEdit ? (
            <a key={c.key} className={cls} href={`/org/${s.groupId}/settings`}>
              {icon}
              {label}
            </a>
          ) : (
            <span key={c.key} className={cls}>
              {icon}
              {label}
            </span>
          );
        })}
      </div>
      <label className="cp-switch">
        <input
          type="checkbox"
          checked={s.publicProfile}
          disabled={toggle.isPending}
          onChange={(e) => toggle.mutate(e.target.checked)}
        />
        Mostrar meu nome e papel em Equipe nesta página
      </label>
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
}) {
  const markStaff = useCommunityVisit(props.visitUrl);
  if (!props.userId) return null;
  return <CommunityStaffBand slug={props.slug} userId={props.userId} onStaff={markStaff} />;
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
