import Link from 'next/link';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AccountForm } from '@/components/auth/account-form';
import { AuthColumn, AuthGlow, AuthLayout } from '@/components/auth/auth-layout';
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
 * da conta que vai conectar (pode ser outra), e continua logado na web. No
 * desktop, a mesma moldura do `/login`, com o painel do Fatia (#564).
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
        {/* Empata com o espaço de cima da coluna: no desktop o bloco fica no meio. */}
        <div aria-hidden className="hidden md:block md:flex-1" />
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
      {/*
        A única tela com aviso de privacidade no fluxo, por decisão do dono (#571): a IA conectada
        lê e grava dado de saúde, e a OpenAI (§4.2c) pede o aviso "at or before the point of
        collection". Texto visível perto do Entrar e do Google, sem caixa nem passo a mais.
      */}
      <div
        role="note"
        aria-label="Dados de saúde"
        className="anim-up rounded-[14px] bg-card px-4 py-3 text-[13px] leading-relaxed text-muted-foreground"
      >
        Ao conectar, a sua IA vai ler e registrar no Fatia os seus dados de saúde, como alimentação,
        treino e peso. Se você pedir, ela também pode compartilhar esses dados com a sua academia ou
        professor. Veja como cuidamos deles na{' '}
        <Link href="/privacy" className="font-semibold text-foreground underline">
          Política de Privacidade
        </Link>
        .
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
    <AuthLayout>
      <AuthColumn className="overflow-hidden md:overflow-visible">
        <AuthGlow />
        {children}
      </AuthColumn>
    </AuthLayout>
  );
}
