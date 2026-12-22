'use client';

import Link from 'next/link';
import { useState, type CSSProperties, type FormEvent } from 'react';
import {
  DEFAULT_PASSWORD_POLICY,
  cleanName,
  passwordIssueMessage,
  passwordIssues,
  type PasswordPolicy,
  type SocialTarget,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { connectHref } from '@/lib/connector-authorize';
import { signInHref } from '@/lib/next-path';
import {
  AUTH_INPUT,
  AuthField,
  CodeField,
  ErrorText,
  PasswordField,
  Spinner,
  postAuth,
} from './auth-fields';

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

/**
 * A etapa 1 do onboarding (Onb-01a e Onb-01b), igual ao app (#541, ADR 051):
 * criar conta (nome, e-mail e senha, com o código que chega no e-mail) e entrar
 * (e-mail e senha), tudo nesta tela. O servidor da web conduz a Experience API
 * do Logto (`/api/auth/*`); a senha nunca vai à tela do Logto nem fica guardada.
 * Google e Apple continuam no navegador (`direct_sign_in`), só com o conector
 * configurado.
 */
export function AccountForm({
  next,
  mode: initialMode = 'create',
  showModeSwitch = true,
  createLabel = 'Criar conta',
  ctaStyle,
  socialTargets,
  passwordPolicy = DEFAULT_PASSWORD_POLICY,
  labeled = false,
  connect,
}: {
  next: string | null;
  /** Os conectores configurados no Logto (`loadSocialTargets`); vazio = sem botões. */
  socialTargets: SocialTarget[];
  /** A política de senha do Logto (`loadPasswordPolicy`), avisada enquanto digita. */
  passwordPolicy?: PasswordPolicy;
  mode?: 'create' | 'login';
  showModeSwitch?: boolean;
  createLabel?: string;
  /** A cor da comunidade no botão principal (Onb-01a). */
  ctaStyle?: CSSProperties;
  /** Rótulos visíveis sobre os campos (Onb-01a); sem eles, só o placeholder (Onb-01b). */
  labeled?: boolean;
  /**
   * Login do conector MCP (#565, ADR 056): a autorização do facade vai junto em
   * cada envio, e Google e Apple usam os links dela. Sem isto, é o login da web.
   */
  connect?: { authorize: string; socialHrefs: Partial<Record<SocialTarget, string>> };
}) {
  const [mode, setMode] = useState(initialMode);
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const create = mode === 'create';
  const policy = passwordPolicy;

  const issues = passwordIssues(policy, password, { name, email });
  const issueText =
    create && password.length > 0 && issues[0] ? passwordIssueMessage(issues[0], policy) : null;
  const showIssue =
    issueText && (touched || password.length >= policy.length.min) && issueText !== message;

  const withNext = (body: Record<string, unknown>) =>
    connect ? { ...body, connect: connect.authorize } : next ? { ...body, next } : body;
  const socialHref = (target: SocialTarget) =>
    connect ? connect.socialHrefs[target] : signInHref(next, undefined, { social: target });

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const go = (redirectTo: string | undefined) => window.location.assign(redirectTo ?? next ?? '/');

  const validate = (): string | null => {
    if (create && !cleanName(name)) return 'Diga seu nome.';
    if (!EMAIL.test(email.trim())) return 'Confira o e-mail.';
    if (!password) return 'Digite a senha.';
    if (create && issues[0]) return passwordIssueMessage(issues[0], policy);
    return null;
  };

  const requestCode = () =>
    run(async () => {
      const res = await postAuth('sign-up-code', { email: email.trim() });
      if (!res.ok) return setMessage(res.error);
      setCode('');
      setStep('code');
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    const invalid = validate();
    if (invalid) {
      setMessage(invalid);
      return;
    }
    if (create) {
      void requestCode();
      return;
    }
    void run(async () => {
      const res = await postAuth('sign-in', withNext({ email: email.trim(), password }));
      if (!res.ok) return setMessage(res.error);
      go(res.redirectTo);
    });
  };

  const confirmCode = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const res = await postAuth('sign-up', withNext({ code, password, name: cleanName(name) }));
      if (!res.ok) return setMessage(res.error);
      go(res.redirectTo);
    });
  };

  const cta = (label: string, disabled = false) => (
    <Button
      type="submit"
      size="xl"
      full
      style={ctaStyle}
      disabled={busy || disabled}
      aria-busy={busy || undefined}
      // Na cor da comunidade (Onb-01a) o brilho verde do primário não combina.
      className={cn('anim-up', ctaStyle && 'shadow-none')}
    >
      {busy ? <Spinner /> : null}
      {label}
    </Button>
  );

  if (step === 'code') {
    return (
      <form onSubmit={confirmCode} className="flex flex-col gap-3.5" noValidate>
        <h2 className="font-display text-xl font-bold text-foreground">Confira seu e-mail</h2>
        <p className="text-sm text-muted-foreground">
          Mandamos um código de 6 dígitos para {email.trim().toLowerCase()}. Digite aqui para criar
          a conta.
        </p>
        <CodeField value={code} onChange={setCode} />
        {cta(createLabel, code.length < 6)}
        <ErrorText message={message} />
        <div className="flex items-center justify-between">
          <Button
            type="button"
            variant="link"
            size="sm"
            disabled={busy}
            onClick={() => {
              setStep('form');
              setMessage(null);
            }}
          >
            Voltar
          </Button>
          <Button
            type="button"
            variant="link"
            size="sm"
            disabled={busy}
            onClick={() => void requestCode()}
          >
            Reenviar código
          </Button>
        </div>
      </form>
    );
  }

  const forgotHref = (() => {
    if (connect) {
      const href = connectHref('/forgot-password', connect.authorize);
      return email.trim() ? `${href}&${new URLSearchParams({ email: email.trim() })}` : href;
    }
    const q = new URLSearchParams();
    if (email.trim()) q.set('email', email.trim());
    if (next) q.set('next', next);
    const qs = q.toString();
    return `/forgot-password${qs ? `?${qs}` : ''}`;
  })();

  return (
    <div className="flex flex-col gap-3.5">
      {showModeSwitch && (
        <div
          role="tablist"
          aria-label="Conta"
          className="anim-up flex gap-1 rounded-field bg-muted p-1"
        >
          {(
            [
              ['create', 'Criar conta'],
              ['login', 'Entrar'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => {
                setMode(value);
                setMessage(null);
              }}
              // O segmento da prancha (`.seg .on`): a aba ativa no tom de superfície
              // mais alto, com 44 px ou mais quando a fonte cresce.
              className={cn(
                'min-h-11 min-w-0 flex-1 rounded-xl border border-transparent px-1 py-1 text-sm font-semibold transition-colors duration-fast',
                mode === value
                  ? 'border-border-strong bg-surface-3 text-foreground'
                  : 'text-muted-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={submit} className="flex flex-col gap-3.5" noValidate>
        <div className="anim-up flex flex-col gap-3" style={{ '--i': 1 } as CSSProperties}>
          {create && (
            <AuthField label="Seu nome" labeled={labeled}>
              {(a11y) => (
                <input
                  {...a11y}
                  autoComplete="name"
                  maxLength={80}
                  placeholder={labeled ? 'Como te chamam' : 'Seu nome'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={AUTH_INPUT}
                />
              )}
            </AuthField>
          )}
          <AuthField label="E-mail" labeled={labeled}>
            {(a11y) => (
              <input
                {...a11y}
                type="email"
                autoComplete={create ? 'email' : 'username'}
                autoCapitalize="none"
                spellCheck={false}
                placeholder={labeled ? 'voce@email.com' : 'E-mail'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={AUTH_INPUT}
              />
            )}
          </AuthField>
          <PasswordField
            value={password}
            onChange={setPassword}
            isNew={create}
            labeled={labeled}
            placeholder={labeled && create ? `${policy.length.min}+ caracteres` : undefined}
          />
          {showIssue ? <p className="text-xs text-muted-foreground">{issueText}</p> : null}
        </div>
        {cta(create ? createLabel : 'Entrar')}
        <ErrorText message={message} />
      </form>
      {!create && (
        <Link
          href={forgotHref}
          prefetch={false}
          className="inline-flex min-h-11 items-center self-center py-1 text-[13px] font-semibold text-muted-foreground underline underline-offset-4"
        >
          Esqueci minha senha
        </Link>
      )}
      {socialTargets.length > 0 && (
        <>
          <div className="flex items-center gap-3 text-xs text-faint">
            <i aria-hidden className="h-px flex-1 bg-subtle" />
            ou
            <i aria-hidden className="h-px flex-1 bg-subtle" />
          </div>
          <div
            className={cn(
              'grid gap-3',
              socialTargets.length > 1 && 'grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))]',
            )}
          >
            {socialTargets.includes('google') && socialHref('google') && (
              <Link
                href={socialHref('google')!}
                prefetch={false}
                aria-label="Google"
                className="flex min-h-12 items-center justify-center gap-2 rounded-field py-2 bg-card text-sm font-bold"
              >
                <GoogleIcon />
                Google
              </Link>
            )}
            {socialTargets.includes('apple') && socialHref('apple') && (
              <Link
                href={socialHref('apple')!}
                prefetch={false}
                aria-label="Apple"
                className="flex min-h-12 items-center justify-center gap-2 rounded-field py-2 bg-[#e5e2e1] text-sm font-bold text-[#111]"
              >
                <AppleIcon />
                Apple
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** O "G" do Google nas quatro cores oficiais. */
function GoogleIcon() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 48 48">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/** A maçã da Apple (Sign in with Apple). */
function AppleIcon() {
  return (
    <svg aria-hidden width="16" height="18" viewBox="0 0 384 512">
      <path
        fill="#111"
        d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"
      />
    </svg>
  );
}
