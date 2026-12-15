import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AccountForm } from '@/components/auth/account-form';
import {
  connectorConfig,
  connectorSocialUrl,
  parseConnectorAuthorizeUrl,
} from '@/lib/connector-authorize';
import { loadPasswordPolicy, loadSocialTargets } from '@/lib/social-targets';

type Props = { searchParams: Promise<{ authorize?: string }> };

export const metadata: Metadata = {
  title: 'Conectar sua IA · Fatia',
  // A URL leva o `state` e o desafio PKCE de uma autorização em andamento.
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

/**
 * O login do conector MCP (Claude e outras IAs) na tela do Fatia, e não na do
 * Logto (#565, ADR 056). O facade da API manda o navegador para cá com a
 * autorização do app MCP em `?authorize=`; o formulário é o mesmo do login da
 * web, e o servidor da web roda a Experience API contra essa autorização. No
 * fim o navegador volta ao callback do facade, que devolve a pessoa à IA.
 *
 * Não usa nem mexe na sessão da web: quem já está logado aqui digita a senha
 * da conta que vai conectar (pode ser outra), e continua logado na web.
 */
export default async function ConnectPage({ searchParams }: Props) {
  const params = await searchParams;
  const connect = parseConnectorAuthorizeUrl(params.authorize, connectorConfig());

  if (!connect) {
    return (
      <Shell>
        <h1 className="anim-up font-display text-[30px] font-bold leading-[1.1] tracking-[-0.02em]">
          Este link de conexão não vale mais
        </h1>
        <p className="text-sm text-muted-foreground">
          Volte ao app da sua IA (o Claude, por exemplo) e peça para conectar o Fatia de novo. O
          link de conexão dura 10 minutos.
        </p>
      </Shell>
    );
  }

  const [socialTargets, passwordPolicy] = await Promise.all([
    loadSocialTargets(),
    loadPasswordPolicy(),
  ]);
  const socialHrefs = Object.fromEntries(
    socialTargets.map((target) => [target, connectorSocialUrl(connect, target)]),
  );

  return (
    <Shell>
      <div className="relative flex flex-col gap-3">
        <span
          aria-hidden
          className="anim-pop font-display text-[28px] font-bold tracking-tight text-primary"
        >
          Fatia
        </span>
        <h1 className="anim-up font-display text-[34px] font-bold leading-[1.05] tracking-[-0.03em]">
          Conecte sua IA
          <br />
          ao Fatia.
        </h1>
        <p className="anim-up text-sm text-muted-foreground">
          Entre com a sua conta do Fatia. Depois você volta para a sua IA, já conectada para
          registrar refeições e treinos.
        </p>
      </div>
      <div className="mt-2">
        <AccountForm
          next={null}
          mode="login"
          socialTargets={socialTargets}
          passwordPolicy={passwordPolicy}
          connect={{ authorize: params.authorize!, socialHrefs }}
        />
      </div>
      <div className="flex-1" />
      <p className="text-center text-xs text-faint">
        Ao continuar você aceita os{' '}
        <Link href="/terms" className="underline">
          Termos
        </Link>{' '}
        e a{' '}
        <Link href="/privacy" className="underline">
          Privacidade
        </Link>
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3.5 overflow-hidden px-6 pb-8 pt-[calc(env(safe-area-inset-top)+3rem)]">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-[90px] top-10 h-[300px] w-[300px] rounded-full bg-[radial-gradient(circle,hsl(var(--primary)/0.25),transparent_70%)]"
      />
      {children}
    </div>
  );
}
