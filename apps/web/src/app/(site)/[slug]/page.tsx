import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AlertCircle, Apple, Dumbbell, Trophy, Zap } from 'lucide-react';
import { COMMUNITY_SHORT_HOST, type PublicCommunity } from '@fatia/api-client';
import { brandStyle } from '@/components/community/brand-cover';
import { CommunityPageLive } from '@/components/site/community-staff-band';
import { SiteFooter, SiteHeader } from '@/components/site/site-shell';
import { getCurrentUser } from '@/lib/auth-server';
import {
  entryCopy,
  joinHref,
  membersLabel,
  ROLE_LABEL,
  SCOPE_LABEL,
  UNAVAILABLE_COPY,
  visitUrl,
} from '@/lib/community-page';
import { fetchPublicCommunity } from '@/lib/community-page.server';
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
/** As cores dos avatares da equipe na prancha, na ordem. */
const AV_TONES = ['', 'blue', 'amb'];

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
  const day = (d: string) =>
    new Date(d).toLocaleDateString('pt-BR', { day: 'numeric', timeZone: 'America/Sao_Paulo' });
  const month = (d: string) =>
    new Date(d)
      .toLocaleDateString('pt-BR', { month: 'short', timeZone: 'America/Sao_Paulo' })
      .replace('.', '');
  return month(a) === month(b)
    ? `${day(a)} a ${day(b)} ${month(b)}`
    : `${day(a)} ${month(a)} a ${day(b)} ${month(b)}`;
}

/** "treino, alimentação, corpo, hábitos e metas". */
function listPt(items: string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = await fetchPublicCommunity(slug);
  if (c === 'unavailable') return { title: 'Fatia', robots: { index: false } };
  if (!c) return { title: 'Comunidade não encontrada · Fatia', robots: { index: false } };
  const title = `${c.name} no Fatia`;
  const url = `${APP_URL}/${c.slug}`;
  return {
    metadataBase: new URL(APP_URL),
    title,
    description: c.description?.trim() || shareLine(c),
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
 * A página pública da comunidade (`fat.ia.br/<slug>`, Si-01 e #416), como a
 * prancha. Sem login. Mostra só o que a comunidade publicou: capa, nome,
 * descrição, números com o limiar, planos (título, tipo e nível), o desafio em
 * andamento sem gente, a equipe que aceitou aparecer, "Ao entrar" e a prévia
 * ao compartilhar. Privada, inexistente e demo dão a mesma tela de "Código ou
 * link inválido" (`not-found.tsx`).
 */
export default async function CommunityPublicPage({ params }: Props) {
  const { slug } = await params;
  const [c, user] = await Promise.all([fetchPublicCommunity(slug), getCurrentUser()]);
  if (c === 'unavailable') return <Unavailable signedIn={!!user} />;
  if (!c) notFound();

  const entry = entryCopy(c.entry);
  const members = membersLabel(c.members);
  const required = c.requiredScopes.filter((s) => s !== 'MEAL_PHOTOS');
  const title = `${c.name} no Fatia`;
  const scopes = listPt(ALL_SCOPES.map((s) => SCOPE_LABEL[s]!.toLowerCase()));
  const requiredLine = required.length
    ? ` ${listPt(required.map((s) => SCOPE_LABEL[s] ?? s))} ${required.length === 1 ? 'é obrigatório' : 'são obrigatórios'} aqui.`
    : '';

  return (
    <>
      <SiteHeader signedIn={!!user} />
      <main id="top" className="cv" style={brandStyle(c.brandColor)}>
        <div className="cp">
          <CommunityPageLive slug={c.slug} visitUrl={visitUrl(c.slug)} userId={user?.id ?? null} />
          <div className="cp-cover">
            {c.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta, fora do otimizador
              <img src={c.coverUrl} alt="" fetchPriority="high" />
            )}
          </div>
          <div className="cp-id">
            <span className="av cp-avatar" aria-hidden>
              {c.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta
                <img src={c.avatarUrl} alt="" />
              ) : (
                initials(c.name)
              )}
            </span>
            <div className="gr" style={{ paddingBottom: 8 }}>
              <h1>{c.name}</h1>
              {c.description && <p className="b2">{c.description}</p>}
            </div>
            <div className="cp-cta">
              {entry.cta ? (
                <>
                  <a className="btn pri" href={joinHref(c.slug, !!user)}>
                    {entry.cta}
                  </a>
                  <span className="b3">{entry.line}</span>
                </>
              ) : (
                <span className="b2 cp-closed">{entry.line}</span>
              )}
            </div>
          </div>

          <div className="cp-grid">
            <div className="col" style={{ gap: 24 }}>
              <div className="kpis">
                <div className="card">
                  <span className="d2 tnum">{members.value}</span>
                  <span className="b3">{members.label}</span>
                </div>
                <div className="card">
                  <span className="d2 tnum">{c.plansCount}</span>
                  <span className="b3">
                    {c.plansCount === 1 ? 'plano pronto' : 'planos prontos'}
                  </span>
                </div>
                <div className="card">
                  <span className="d2 tnum">{c.challengesActive}</span>
                  <span className="b3">
                    {c.challengesActive === 1 ? 'desafio em andamento' : 'desafios em andamento'}
                  </span>
                </div>
                {c.proPaid && (
                  <div className="card">
                    <span className="d2">PRO</span>
                    <span className="b3">pago pela academia</span>
                  </div>
                )}
              </div>

              {c.plans.length > 0 && (
                <div className="col">
                  <h2 className="h2">Planos prontos</h2>
                  <div className="g3">
                    {c.plans.map((p, i) => (
                      <div key={p.title} className="card" style={{ gap: 6 }}>
                        <span className={`chipic ${p.kind === 'WORKOUT' ? 'lime' : 'amber'}`}>
                          {p.kind === 'NUTRITION' ? (
                            <Apple size={20} aria-hidden />
                          ) : i % 2 ? (
                            <Zap size={20} aria-hidden />
                          ) : (
                            <Dumbbell size={20} aria-hidden />
                          )}
                        </span>
                        <b>{p.title}</b>
                        <span className="b3">
                          {p.kind === 'WORKOUT' ? 'treino' : 'alimentação'}
                          {p.level ? ` · ${p.level.toLowerCase()}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                  <span className="b3">Membros adotam com um toque e recebem uma cópia.</span>
                </div>
              )}

              {c.challenge && (
                <div className="card" style={{ padding: 24, gap: 10 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="chipic amber">
                      <Trophy size={20} aria-hidden />
                    </span>
                    <div className="gr">
                      <h3 className="h3">{c.challenge.title}</h3>
                      <div className="b3">
                        {METRIC[c.challenge.metric] ?? 'constância'} ·{' '}
                        {dateRange(c.challenge.startsAt, c.challenge.endsAt)}
                      </div>
                    </div>
                    <span className="bdg">só para membros</span>
                  </div>
                  <span className="b2">
                    Desafios contam constância: treino, passos, água, dias na meta. Nunca peso ou
                    foto.
                  </span>
                </div>
              )}
            </div>

            <div className="col">
              {c.team.length > 0 && (
                <>
                  <h2 className="h3">Equipe</h2>
                  <ul className="list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                    {c.team.map((t, i) => (
                      <li key={`${t.name}-${t.role}`} className="li">
                        <span className={`av s28 ${AV_TONES[i % 3]}`} aria-hidden>
                          {initials(t.name)}
                        </span>
                        <div className="gr">
                          <div className="t">{t.name}</div>
                          <div className="s">{(ROLE_LABEL[t.role] ?? '').toLowerCase()}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="card s2 tight" style={{ gap: 6 }}>
                <span className="eb">Ao entrar</span>
                <span className="b2" style={{ color: 'var(--tx)' }}>
                  Você escolhe o que a equipe vê: {scopes}.{requiredLine}
                </span>
              </div>
              <span className="eb">Prévia ao compartilhar</span>
              <div className="card cp-share">
                <div className="cp-share__img">
                  {c.coverUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta
                    <img src={c.coverUrl} alt="" loading="lazy" />
                  )}
                </div>
                <div style={{ padding: '12px 14px' }}>
                  <b>{title}</b>
                  <div className="b3">{shareLine(c)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter close={null} />
    </>
  );
}

/** A API não respondeu (teto ou fora do ar): erro temporário, não "não encontrada". */
function Unavailable({ signedIn }: { signedIn: boolean }) {
  return (
    <>
      <SiteHeader signedIn={signedIn} />
      <main id="top" className="cv">
        <div className="cp-nf">
          <div className="card pop">
            <span className="chipic">
              <AlertCircle size={20} aria-hidden />
            </span>
            <h1 className="h2">{UNAVAILABLE_COPY.title}</h1>
            <span className="b2">{UNAVAILABLE_COPY.text}</span>
          </div>
        </div>
      </main>
      <SiteFooter close={null} />
    </>
  );
}
