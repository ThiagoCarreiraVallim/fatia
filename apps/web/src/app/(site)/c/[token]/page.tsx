import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertCircle, Users } from 'lucide-react';
import type { InvitePreview } from '@fatia/api-client';
import { brandStyle } from '@/components/community/brand-cover';
import { InviteAccept, InviteSignedOut } from '@/components/community/invite';
import { SiteFooter, SiteHeader } from '@/components/site/site-shell';
import { getCurrentUser } from '@/lib/auth-server';
import { inviteStateCopy, ROLE_LABEL, UNAVAILABLE_COPY } from '@/lib/community-page';
import { fetchInviteState } from '@/lib/community-page.server';
import { fetchInvitePreview } from '@/lib/invite-preview';
import { signInHref } from '@/lib/next-path';
import { loadPasswordPolicy, loadSocialTargets } from '@/lib/social-targets';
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

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

/**
 * O link de convite (`/c/<token>`, Si-02 e #416), como a prancha: o cartão de
 * 520 px com a capa da comunidade. Válido: quem convidou, o papel, "sem
 * esperar aprovação", membros e os dois caminhos, criar a conta pelo convite
 * (Onb-01a) ou entrar (Onb-01b). Vencido, cancelado, esgotado ou inválido: o
 * motivo e "Ver a página da comunidade". Capa com o nome só quando a
 * comunidade é pública (o nome já está na página dela); privada ou token
 * desconhecido, a capa sai sem nome.
 */
export default async function InvitePage({ params, searchParams }: Props) {
  const [{ token }, { conta }] = await Promise.all([params, searchParams]);
  const [user, preview] = await Promise.all([getCurrentUser(), fetchInvitePreview(token)]);

  if (preview && (user || conta === 'criar')) {
    const [socialTargets, passwordPolicy] = user
      ? [[], undefined]
      : await Promise.all([loadSocialTargets(), loadPasswordPolicy()]);
    return (
      <Shell signedIn={!!user}>
        <div className="iv-narrow">
          {user ? (
            <InviteAccept token={token} preview={preview} />
          ) : (
            <InviteSignedOut
              token={token}
              preview={preview}
              socialTargets={socialTargets}
              passwordPolicy={passwordPolicy}
            />
          )}
        </div>
      </Shell>
    );
  }
  if (preview) {
    return (
      <Shell signedIn={false} brand={preview.group.brandColor}>
        <InviteWelcome token={token} preview={preview} />
      </Shell>
    );
  }

  const status = await fetchInviteState(token);
  // Teto ou API fora, ou o estado diz válido mas a prévia não veio: erro
  // temporário, nunca "inválido" (revisão #508).
  const down = status.state === 'unavailable' || status.state === 'valid';
  const copy = down ? UNAVAILABLE_COPY : inviteStateCopy(status.state as 'invalid');
  return (
    <Shell signedIn={!!user}>
      <section className="card iv-card" aria-labelledby="invite-h">
        <div className="iv-cover">
          {!down && status.publicName && (
            <div className="row">
              <span className="av" aria-hidden>
                {initials(status.publicName)}
              </span>
              <p className="h2">{status.publicName}</p>
            </div>
          )}
        </div>
        <div className="iv-body">
          <div className="row pop">
            <span className="chipic red">
              <AlertCircle size={20} aria-hidden />
            </span>
            <div className="gr">
              <h1 id="invite-h" style={{ fontSize: 15, fontWeight: 700 }}>
                {copy.title}
              </h1>
              <div className="b3">{copy.text}</div>
            </div>
          </div>
          {!down && status.publicSlug && (
            <Link className="btn out full" href={`/${status.publicSlug}`}>
              Ver a página da comunidade
            </Link>
          )}
        </div>
      </section>
    </Shell>
  );
}

function Shell({
  signedIn,
  brand = null,
  children,
}: {
  signedIn: boolean;
  brand?: string | null;
  children: React.ReactNode;
}) {
  return (
    <>
      <SiteHeader signedIn={signedIn} />
      <main id="top" className="cv" style={brandStyle(brand)}>
        <div className="iv">{children}</div>
      </main>
      <SiteFooter close={null} />
    </>
  );
}

/** O cartão do convite válido para quem ainda não entrou (Si-02, "Válido"). */
function InviteWelcome({ token, preview }: { token: string; preview: InvitePreview }) {
  const papel = (ROLE_LABEL[preview.role] ?? 'Membro').toLowerCase();
  const next = `/c/${token}`;
  return (
    <section className="card iv-card" aria-labelledby="invite-h">
      <div className="iv-cover">
        {preview.group.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta, fora do otimizador
          <img src={preview.group.coverUrl} alt="" />
        )}
        <div className="row">
          <span className="av" aria-hidden>
            {initials(preview.group.name)}
          </span>
          <div>
            <div className="iv-by">
              {preview.invitedBy ? `${preview.invitedBy} convidou você` : 'Você recebeu um convite'}
            </div>
            <h1 id="invite-h" className="h2">
              {preview.group.name}
            </h1>
          </div>
        </div>
      </div>
      <div className="iv-body">
        <span className="b2" style={{ color: 'var(--tx)' }}>
          Entre como <b>{papel}</b>. Por convite você não precisa esperar aprovação.
        </span>
        <div className="row b3" style={{ gap: 8 }}>
          <Users size={16} aria-hidden />
          {preview.memberCount >= 5 ? `${preview.memberCount} membros · ` : ''}você escolhe o que a
          equipe vê
        </div>
        {preview.emailBound && (
          <span className="b3">Este convite vale só para a conta do e-mail que o recebeu.</span>
        )}
        <Link className="btn pri full" href={`${next}?conta=criar`}>
          Criar conta e entrar
        </Link>
        <a className="btn out full" href={signInHref(next)}>
          Já tenho conta
        </a>
      </div>
    </section>
  );
}
