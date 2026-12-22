import Link from 'next/link';
import { AccountForm } from '@/components/auth/account-form';
import { AuthColumn, AuthGlow, AuthLayout } from '@/components/auth/auth-layout';
import { safeNextPath } from '@/lib/next-path';
import { loadPasswordPolicy, loadSocialTargets } from '@/lib/social-targets';

type Props = { searchParams: Promise<{ next?: string; modo?: string; erro?: string }> };

/** `?erro=entrar`: o retorno do Logto falhou (o callback manda para cá, #493). */
const LOGIN_ERROR_TEXT = 'Não deu para entrar agora. Tente de novo.';

/**
 * Onb-01b · Conta direta: criar conta ou entrar com e-mail e senha nesta tela,
 * igual ao app (#541, ADR 051); Google e Apple no navegador. `?next=` (o link de
 * convite, por exemplo) segue junto para a pessoa voltar a ele depois. Os links
 * ao Logto não fazem prefetch: um prefetch dispararia o OAuth antes do clique.
 * No desktop, a mesma coluna ao lado do painel do Fatia (`AuthLayout`, #564).
 */
export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const [socialTargets, passwordPolicy] = await Promise.all([
    loadSocialTargets(),
    loadPasswordPolicy(),
  ]);

  return (
    <AuthLayout>
      <AuthColumn className="overflow-hidden pt-[calc(env(safe-area-inset-top)+1.75rem)] md:overflow-visible">
        <AuthGlow />
        <div className="relative flex flex-col gap-2">
          <span
            aria-hidden
            className="anim-pop font-display text-[26px] font-bold tracking-tight text-primary-text"
          >
            Fatia
          </span>
          <h1 className="anim-up font-display text-[1.8125rem] font-bold leading-[1.13] md:text-[2.125rem] tracking-[-0.03em]">
            Comer e treinar,
            <br />
            registrado em segundos.
          </h1>
        </div>
        <div className="mt-2">
          {params.erro === 'entrar' ? (
            <p role="alert" className="mb-3 text-sm text-danger">
              {LOGIN_ERROR_TEXT}
            </p>
          ) : null}
          <AccountForm
            next={next}
            mode={params.modo === 'entrar' ? 'login' : 'create'}
            socialTargets={socialTargets}
            passwordPolicy={passwordPolicy}
          />
        </div>
        <div className="flex-1" />
        <p className="text-center text-xs text-faint">
          Ao continuar você aceita os{' '}
          <Link
            href="/terms"
            className="inline-flex min-h-11 min-w-11 items-center justify-center underline"
          >
            Termos
          </Link>{' '}
          e a{' '}
          <Link
            href="/privacy"
            className="inline-flex min-h-11 min-w-11 items-center justify-center underline"
          >
            Privacidade
          </Link>
        </p>
      </AuthColumn>
    </AuthLayout>
  );
}
