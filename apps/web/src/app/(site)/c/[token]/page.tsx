import type { Metadata } from 'next';
import Link from 'next/link';
import type { InvitePreview } from '@fatia/api-client';
import { InviteAccept, InviteSignedOut } from '@/components/community/invite';
import { SiteFooter, SiteHeader } from '@/components/site/site-shell';
import { getCurrentUser } from '@/lib/auth-server';
import { fetchInviteState, inviteStateCopy, ROLE_LABEL } from '@/lib/community-page';
import { fetchInvitePreview } from '@/lib/invite-preview';
import { signInHref } from '@/lib/next-path';
import { loadSocialTargets } from '@/lib/social-targets';
import '../../community-page.css';

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ conta?: string }>;
};

/** O token é o segredo: a tela nunca vai para busca nem para a prévia de outro site. */
export const metadata: Metadata = {
  title: 'Convite para uma comunidade no Fatia',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/**
 * O link de convite (`/c/<token>`, Si-02 e #416). Abre sem login. Válido:
 * quem convidou, o papel e "sem esperar aprovação", e dois caminhos, criar a
 * conta pelo convite (Onb-01a) ou entrar (Onb-01b). Inválido, vencido,
 * cancelado ou esgotado: só o motivo e, se a comunidade for pública, o
 * caminho para a página dela. Nenhum nome da comunidade sai nesses casos.
 */
export default async function InvitePage({ params, searchParams }: Props) {
  const [{ token }, { conta }] = await Promise.all([params, searchParams]);
  const [user, preview] = await Promise.all([getCurrentUser(), fetchInvitePreview(token)]);

  if (preview && user) {
    return (
      <Shell signedIn>
        <div className="invite-narrow">
          <InviteAccept token={token} preview={preview} />
        </div>
      </Shell>
    );
  }
  if (preview && conta === 'criar') {
    const socialTargets = await loadSocialTargets();
    return (
      <Shell signedIn={false}>
        <div className="invite-narrow">
          <InviteSignedOut token={token} preview={preview} socialTargets={socialTargets} />
        </div>
      </Shell>
    );
  }
  if (preview) {
    return (
      <Shell signedIn={false}>
        <InviteWelcome token={token} preview={preview} />
      </Shell>
    );
  }

  const status = await fetchInviteState(token);
  const copy = inviteStateCopy(status.state === 'valid' ? 'invalid' : status.state);
  return (
    <Shell signedIn={!!user}>
      <section className="invite-card card" aria-labelledby="invite-h" data-enter>
        <span className="invite-card__mark" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path
              d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1M4 4l16 16"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </span>
        <h1 id="invite-h" className="t-card">
          {copy.title}
        </h1>
        <p className="muted">{copy.text}</p>
        {status.publicSlug && (
          <Link className="btn btn--quiet btn--wide" href={`/${status.publicSlug}`}>
            Ver a página da comunidade
          </Link>
        )}
      </section>
    </Shell>
  );
}

function Shell({ signedIn, children }: { signedIn: boolean; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader primary={null} signedIn={signedIn} />
      <main id="top" className="wrap invite-main">
        {children}
      </main>
      <SiteFooter close={null} />
    </>
  );
}

/** O cartão do convite válido para quem ainda não entrou (Si-02). */
function InviteWelcome({ token, preview }: { token: string; preview: InvitePreview }) {
  const papel = (ROLE_LABEL[preview.role] ?? 'Membro').toLowerCase();
  const next = `/c/${token}`;
  return (
    <section className="invite-card card invite-card--valid" aria-labelledby="invite-h">
      <div className="invite-card__cover" data-enter>
        {preview.group.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta, fora do otimizador
          <img src={preview.group.coverUrl} alt="" />
        )}
        <p className="invite-card__by">
          {preview.invitedBy ? `${preview.invitedBy} convidou você` : 'Você recebeu um convite'}
        </p>
        <h1 id="invite-h" className="t-h2">
          {preview.group.name}
        </h1>
      </div>
      <div className="invite-card__body">
        <p>
          Entre como <b>{papel}</b>. Pelo convite, você não precisa esperar aprovação.
        </p>
        <p className="t-small muted">
          {preview.memberCount >= 5 ? `${preview.memberCount} membros · ` : ''}você escolhe o que a
          equipe vê
        </p>
        {preview.emailBound && (
          <p className="t-small muted">
            Este convite vale só para a conta do e-mail que o recebeu.
          </p>
        )}
        <Link className="btn btn--primary btn--wide" href={`${next}?conta=criar`}>
          Criar conta e entrar
        </Link>
        <a className="btn btn--quiet btn--wide" href={signInHref(next)}>
          Já tenho conta
        </a>
      </div>
    </section>
  );
}
