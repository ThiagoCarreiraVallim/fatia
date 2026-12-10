import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { getCurrentUser } from '@/lib/auth-server';
import { safeNextPath } from '@/lib/next-path';
import { loadPasswordPolicy } from '@/lib/social-targets';

type Props = { searchParams: Promise<{ email?: string; next?: string }> };

/**
 * "Esqueci minha senha" (do login) e "Trocar senha" (de Você), na web, igual à
 * tela do app (`apps/mobile/app/forgot-password.tsx`, #541). Logado, o e-mail é
 * o da conta e não muda.
 */
export default async function ForgotPasswordPage({ searchParams }: Props) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const [user, passwordPolicy] = await Promise.all([getCurrentUser(), loadPasswordPolicy()]);
  const signedIn = Boolean(user?.email);
  const backHref = signedIn
    ? (next ?? '/you')
    : `/login?${new URLSearchParams({ modo: 'entrar', ...(next ? { next } : {}) }).toString()}`;

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3.5 px-6 pb-8 pt-[calc(env(safe-area-inset-top)+3rem)]">
      <Link
        href={backHref}
        className="-ml-1 flex h-11 items-center gap-1 self-start pr-3 text-sm font-semibold text-primary"
      >
        <ChevronLeft aria-hidden size={20} />
        Voltar
      </Link>
      <h1 className="anim-up font-display text-[28px] font-bold leading-tight tracking-[-0.02em]">
        {signedIn ? 'Trocar senha' : 'Esqueci minha senha'}
      </h1>
      <ForgotPasswordForm
        initialEmail={signedIn ? user!.email : (params.email?.trim().slice(0, 320) ?? '')}
        lockedEmail={signedIn}
        next={next}
        passwordPolicy={passwordPolicy}
      />
    </div>
  );
}
