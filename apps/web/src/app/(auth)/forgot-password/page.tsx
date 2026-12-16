import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { AuthColumn, AuthLayout } from '@/components/auth/auth-layout';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { getCurrentUser } from '@/lib/auth-server';
import {
  connectHref,
  connectorConfig,
  parseConnectorAuthorizeUrl,
} from '@/lib/connector-authorize';
import { safeNextPath } from '@/lib/next-path';
import { loadPasswordPolicy } from '@/lib/social-targets';

type Props = { searchParams: Promise<{ email?: string; next?: string; authorize?: string }> };

/**
 * "Esqueci minha senha" (do login) e "Trocar senha" (de Você), na web, igual à
 * tela do app (`apps/mobile/app/forgot-password.tsx`, #541). Logado, o e-mail é
 * o da conta e não muda. No desktop, ao lado do painel do Fatia, menos para
 * quem já está logado (#564).
 *
 * Com `?authorize=` (o login do conector MCP, #565), é o "esqueci a senha" da
 * conta que vai ser conectada: o e-mail fica livre mesmo com a web logada, e no
 * fim o navegador volta ao facade da API.
 */
export default async function ForgotPasswordPage({ searchParams }: Props) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const connect = parseConnectorAuthorizeUrl(params.authorize, connectorConfig());
  const [user, passwordPolicy] = await Promise.all([
    connect ? null : getCurrentUser(),
    loadPasswordPolicy(),
  ]);
  const signedIn = Boolean(user?.email);
  const backHref = connect
    ? connectHref('/connect', params.authorize!)
    : signedIn
      ? (next ?? '/you')
      : `/login?${new URLSearchParams({ modo: 'entrar', ...(next ? { next } : {}) }).toString()}`;

  return (
    <AuthLayout brand={!signedIn}>
      <AuthColumn>
        <Link
          href={backHref}
          className="-ml-1 flex h-11 items-center gap-1 self-start pr-3 text-sm font-semibold text-primary"
        >
          <ChevronLeft aria-hidden size={20} />
          Voltar
        </Link>
        <h1 className="anim-up font-display text-[28px] font-bold leading-tight tracking-[-0.02em] lg:text-[32px]">
          {signedIn ? 'Trocar senha' : 'Esqueci minha senha'}
        </h1>
        <ForgotPasswordForm
          initialEmail={signedIn ? user!.email : (params.email?.trim().slice(0, 320) ?? '')}
          lockedEmail={signedIn}
          next={next}
          passwordPolicy={passwordPolicy}
          connect={connect ? params.authorize : undefined}
        />
        {/* Empata com o espaço de cima da coluna: no desktop o bloco fica no meio. */}
        <div aria-hidden className="hidden md:block md:flex-1" />
      </AuthColumn>
    </AuthLayout>
  );
}
