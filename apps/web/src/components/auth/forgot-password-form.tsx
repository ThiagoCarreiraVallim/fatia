'use client';

import { useState, type FormEvent } from 'react';
import {
  DEFAULT_PASSWORD_POLICY,
  passwordIssueMessage,
  passwordIssues,
  type PasswordPolicy,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import { AUTH_INPUT, CodeField, ErrorText, PasswordField, Spinner, postAuth } from './auth-fields';

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

/**
 * "Esqueci minha senha" e "Trocar senha" (Você) na web, igual ao app (#541,
 * ADR 051): o código vai ao e-mail pela Experience API do Logto, conduzida pelo
 * servidor da web, e a senha nova é digitada aqui. No fim já entra com ela.
 */
export function ForgotPasswordForm({
  initialEmail,
  lockedEmail,
  next,
  passwordPolicy = DEFAULT_PASSWORD_POLICY,
  connect,
}: {
  initialEmail: string;
  /** Logado: o e-mail da conta, sem edição. */
  lockedEmail: boolean;
  next: string | null;
  passwordPolicy?: PasswordPolicy;
  /** A autorização do conector MCP (#565): no fim, entra no conector, não na web. */
  connect?: string;
}) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const policy = passwordPolicy;

  const issues = passwordIssues(policy, password, { email });
  const issueText =
    password.length > 0 && issues[0] ? passwordIssueMessage(issues[0], policy) : null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      if (!EMAIL.test(email.trim())) return setMessage('Confira o e-mail.');
      const res = await postAuth('reset-code', { email: email.trim() });
      if (!res.ok) return setMessage(res.error);
      setCode('');
      setStep('code');
    });

  const onSendCode = (e: FormEvent) => {
    e.preventDefault();
    void sendCode();
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (issues[0]) {
      setMessage(passwordIssueMessage(issues[0], policy));
      return;
    }
    void run(async () => {
      const res = await postAuth(
        'reset',
        connect ? { code, password, connect } : next ? { code, password, next } : { code, password },
      );
      if (!res.ok) return setMessage(res.error);
      window.location.assign(res.redirectTo ?? next ?? '/');
    });
  };

  const spinner = busy ? <Spinner /> : null;

  return (
    <div className="flex flex-col gap-3.5">
      {step === 'email' ? (
        <form onSubmit={onSendCode} className="flex flex-col gap-3.5" noValidate>
          <p className="text-sm text-muted-foreground">
            Mandamos um código para o seu e-mail. Com ele você escolhe uma senha nova.
          </p>
          <input
            aria-label="E-mail"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="E-mail"
            readOnly={lockedEmail}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${AUTH_INPUT} read-only:text-muted-foreground`}
          />
          <Button
            type="submit"
            size="xl"
            full
            disabled={busy || !email.trim()}
            aria-busy={busy || undefined}
          >
            {spinner}
            Enviar código
          </Button>
        </form>
      ) : (
        <form onSubmit={save} className="flex flex-col gap-3.5" noValidate>
          <p className="text-sm text-muted-foreground">
            Digite o código que chegou em {email.trim().toLowerCase()} e a senha nova.
          </p>
          <CodeField value={code} onChange={setCode} />
          <PasswordField label="Senha nova" value={password} onChange={setPassword} isNew />
          {issueText && issueText !== message ? (
            <p className="text-xs text-muted-foreground">{issueText}</p>
          ) : null}
          <Button
            type="submit"
            size="xl"
            full
            disabled={busy || code.length < 6 || !password}
            aria-busy={busy || undefined}
          >
            {spinner}
            Salvar senha nova
          </Button>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="self-center"
            disabled={busy}
            onClick={() => void sendCode()}
          >
            Reenviar código
          </Button>
        </form>
      )}
      <ErrorText message={message} />
    </div>
  );
}
