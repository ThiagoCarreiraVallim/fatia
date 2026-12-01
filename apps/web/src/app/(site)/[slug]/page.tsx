import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { COMMUNITY_SHORT_HOST, type PublicCommunity } from '@fatia/api-client';
import { brandStyle } from '@/components/community/brand-cover';
import { CommunityPageLive } from '@/components/site/community-staff-band';
import { SiteFooter, SiteHeader, type SiteAction } from '@/components/site/site-shell';
import { getCurrentUser } from '@/lib/auth-server';
import {
  entryCopy,
  fetchPublicCommunity,
  joinHref,
  membersLabel,
  ROLE_LABEL,
  SCOPE_LABEL,
  visitUrl,
} from '@/lib/community-page';
import { signInHref } from '@/lib/next-path';
import '../community-page.css';

type Props = { params: Promise<{ slug: string }> };

/** A URL pública da web; `fat.ia.br/<slug>` manda para cá (infra/site.nginx.conf). */
const APP_URL = (process.env.LOGTO_BASE_URL ?? 'http://localhost:3030').replace(/\/$/, '');

const METRIC: Record<string, string> = {
  WORKOUT_SESSIONS: 'treinos feitos',
  STEPS: 'passos',
  WATER_ML: 'água',
  ACTIVE_DAYS: 'dias ativos',
  KCAL_IN_RANGE_DAYS: 'dias na meta de calorias',
  PROTEIN_TARGET_DAYS: 'dias na meta de proteína',
  STREAK_DAYS: 'dias seguidos',
};

const ALL_SCOPES = ['WORKOUT', 'NUTRITION', 'BODY', 'HABITS', 'GOALS'] as const;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

function shareLine(c: PublicCommunity): string {
  const who = c.members === null ? 'Comunidade nova' : `${c.members} membros`;
  return `${who} · ${COMMUNITY_SHORT_HOST}/${c.slug}`;
}

function dateRange(a: string, b: string): string {
  const f = (d: string) =>
    new Date(d).toLocaleDateString('pt-BR', {
      day: 'numeric',
      month: 'short',
      timeZone: 'America/Sao_Paulo',
    });
  return `${f(a)} a ${f(b)}`.replace(/\./g, '');
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = await fetchPublicCommunity(slug);
  if (!c) return { title: 'Comunidade não encontrada · Fatia', robots: { index: false } };
  const title = `${c.name} no Fatia`;
  const description = c.description?.trim() || shareLine(c);
  const url = `${APP_URL}/${c.slug}`;
  return {
    metadataBase: new URL(APP_URL),
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      locale: 'pt_BR',
      siteName: 'Fatia',
      title,
      description: shareLine(c),
      url,
    },
    twitter: { card: 'summary_large_image', title, description: shareLine(c) },
  };
}

/**
 * A página pública da comunidade (`fat.ia.br/<slug>`, Si-01 e #416). Sem
 * login. Mostra só o que a comunidade publicou: capa, nome, descrição,
 * números com o limiar, planos (título, tipo e nível), o desafio em andamento
 * sem gente, a equipe que aceitou aparecer e o que o membro escolhe ao entrar.
 * Privada, inexistente e demo dão a mesma tela de "Código ou link inválido".
 */
export default async function CommunityPublicPage({ params }: Props) {
  const { slug } = await params;
  const [c, user] = await Promise.all([fetchPublicCommunity(slug), getCurrentUser()]);
  if (!c) notFound();

  const entry = entryCopy(c.entry);
  const action: SiteAction | null = entry.cta
    ? { label: entry.cta, href: joinHref(c.slug, !!user) }
    : null;
  const members = membersLabel(c.members);
  const required = new Set(c.requiredScopes);
  const title = `${c.name} no Fatia`;

  return (
    <div style={brandStyle(c.brandColor)}>
      <SiteHeader primary={action} signedIn={!!user} />
      <CommunityPageLive
        slug={c.slug}
        visitUrl={visitUrl(c.slug)}
        userId={user?.id ?? null}
        shareTitle={title}
        shareLine={shareLine(c)}
        coverUrl={c.coverUrl}
      />
      <main id="top">
        <section className="cp-hero" aria-labelledby="cp-h1">
          {c.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta, fora do otimizador
            <img className="cp-hero__photo" src={c.coverUrl} alt="" fetchPriority="high" />
          )}
          <div className="wrap cp-hero__inner">
            <div className="cp-hero__id" data-enter>
              <span className="cp-avatar" aria-hidden>
                {c.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta
                  <img src={c.avatarUrl} alt="" />
                ) : (
                  initials(c.name)
                )}
              </span>
              <h1 id="cp-h1" className="t-hero">
                {c.name}
              </h1>
              {c.description && <p className="t-lead">{c.description}</p>}
              <span className="cp-hero__url">
                {COMMUNITY_SHORT_HOST}/{c.slug}
              </span>
            </div>
            <div className="cp-cta" data-enter>
              {action ? (
                <>
                  <a className="btn btn--primary" href={action.href}>
                    {action.label}
                  </a>
                  <p>{entry.line}</p>
                  {!user && (
                    <p>
                      Já tem conta?{' '}
                      <a
                        className="cp-login link"
                        href={signInHref(`/community?join=1&code=${c.slug}`)}
                      >
                        Entrar
                      </a>
                    </p>
                  )}
                </>
              ) : (
                <p className="cp-closed">{entry.line}</p>
              )}
            </div>
          </div>
        </section>

        <section className="cp-section" aria-labelledby="cp-dentro">
          <div className="wrap">
            <div className="cp-section__head">
              <h2 id="cp-dentro" className="t-h2">
                O que tem na comunidade
              </h2>
              <p className="t-lead">
                Planos prontos da equipe e desafios de constância, no mesmo app em que você registra
                treino e comida.
              </p>
            </div>
            <div className="cp-stats">
              <div className="card cp-stat">
                <b className="num">{members.value}</b>
                <span className="muted">{members.label}</span>
              </div>
              <div className="card cp-stat">
                <b className="num">{c.plansCount}</b>
                <span className="muted">
                  {c.plansCount === 1 ? 'plano pronto' : 'planos prontos'}
                </span>
              </div>
              <div className="card cp-stat">
                <b className="num">{c.challengesActive}</b>
                <span className="muted">
                  {c.challengesActive === 1 ? 'desafio em andamento' : 'desafios em andamento'}
                </span>
              </div>
              {c.proPaid && (
                <div className="card cp-stat">
                  <b>PRO</b>
                  <span className="muted">pago pela academia</span>
                </div>
              )}
            </div>
            {c.plans.length > 0 && (
              <div className="cp-grid">
                {c.plans.map((p) => (
                  <div key={p.title} className="card cp-plan card--lift">
                    <span className={`cp-plan__tag cp-plan__tag--${p.kind}`} aria-hidden>
                      {p.kind === 'WORKOUT' ? <DumbbellIcon /> : <PlateIcon />}
                    </span>
                    <span className="t-card">{p.title}</span>
                    <span className="t-small muted">
                      {p.kind === 'WORKOUT' ? 'treino' : 'alimentação'}
                      {p.level ? ` · ${p.level.toLowerCase()}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {c.challenge && (
              <div className="card cp-challenge">
                <div>
                  <span className="t-card">{c.challenge.title}</span>
                  <span className="t-small muted">
                    {METRIC[c.challenge.metric] ?? 'constância'} ·{' '}
                    {dateRange(c.challenge.startsAt, c.challenge.endsAt)}
                  </span>
                </div>
                <span className="chip">Só para membros</span>
                <p className="t-small muted" style={{ flexBasis: '100%', margin: 0 }}>
                  Desafios contam constância: treino, passos, água e dias na meta. Nunca peso ou
                  foto.
                </p>
              </div>
            )}
          </div>
        </section>

        <section className="cp-section" aria-labelledby="cp-entrar">
          <div className="wrap">
            <div className="cp-section__head">
              <h2 id="cp-entrar" className="t-h2">
                Ao entrar, você escolhe o que a equipe vê
              </h2>
            </div>
            <div className="cp-split">
              <div className="card">
                <p className="muted" style={{ margin: 0 }}>
                  A equipe só vê o que você liberar, e dá para mudar depois em Você.
                  {required.size > 0 ? ' Aqui, alguns itens são obrigatórios.' : ''}
                </p>
                <div className="cp-scopes">
                  {ALL_SCOPES.map((s) => (
                    <span key={s} className={`chip ${required.has(s) ? 'chip--ok' : ''}`}>
                      {SCOPE_LABEL[s]}
                      {required.has(s) ? ' · obrigatório' : ''}
                    </span>
                  ))}
                </div>
                <p className="t-small muted" style={{ margin: 0 }}>
                  As fotos das refeições são uma escolha à parte. Ninguém de fora vê o seu registro.
                </p>
              </div>
              <div className="card">
                <h3 className="t-card" style={{ marginBottom: 8 }}>
                  Equipe
                </h3>
                {c.team.length > 0 ? (
                  <ul className="cp-team">
                    {c.team.map((t) => (
                      <li key={`${t.name}-${t.role}`}>
                        <span className="cp-team__av" aria-hidden>
                          {initials(t.name)}
                        </span>
                        <span>
                          {t.name}
                          <br />
                          <span className="t-small muted">
                            {(ROLE_LABEL[t.role] ?? '').toLowerCase()}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted" style={{ margin: 0 }}>
                    Quem acompanha você aparece no app depois que você entra.
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter close={{ title, line: entry.line, action }} />
    </div>
  );
}

function DumbbellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path
        d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PlateIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
