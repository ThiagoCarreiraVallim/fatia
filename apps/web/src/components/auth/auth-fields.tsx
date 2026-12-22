'use client';

import { useId, useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';

/** O campo das telas de conta (Onb-01a/01b): 52 px, fundo do cartão, anel no foco. */
export const AUTH_INPUT =
  'min-h-[52px] w-full rounded-field border-[1.5px] border-border py-2 bg-card px-[18px] text-base text-foreground outline-none placeholder:text-faint focus:border-primary focus:shadow-[0_0_0_4px_hsl(var(--primary-soft))]';

/**
 * Rótulo visível (Onb-01a, o convite) ou só o nome acessível com o placeholder
 * (Onb-01b, a conta direta), como nas duas pranchas.
 */
export function AuthField({
  label,
  labeled,
  children,
}: {
  label: string;
  labeled: boolean;
  children: (props: { id: string; 'aria-label'?: string }) => ReactNode;
}) {
  const id = useId();
  if (!labeled) return <>{children({ id, 'aria-label': label })}</>;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[13px] font-semibold text-muted-foreground">
        {label}
      </label>
      {children({ id })}
    </div>
  );
}

/** Senha com o olho de "Mostrar" (Onb-01a); `isNew` liga o gerador do navegador. */
export function PasswordField({
  value,
  onChange,
  isNew,
  label = 'Senha',
  labeled = false,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  isNew: boolean;
  label?: string;
  labeled?: boolean;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <AuthField label={label} labeled={labeled}>
      {(a11y) => (
        <div className="flex h-[52px] w-full items-center rounded-field border-[1.5px] border-transparent bg-card pr-1.5 focus-within:border-primary focus-within:shadow-[0_0_0_4px_hsl(var(--primary-soft))]">
          <input
            {...a11y}
            type={visible ? 'text' : 'password'}
            autoComplete={isNew ? 'new-password' : 'current-password'}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={256}
            placeholder={placeholder ?? label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent pl-[18px] text-base text-foreground outline-none placeholder:text-faint"
          />
          <button
            type="button"
            aria-label={visible ? 'Esconder senha' : 'Mostrar senha'}
            aria-pressed={visible}
            onClick={() => setVisible((v) => !v)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {visible ? <EyeOff aria-hidden size={20} /> : <Eye aria-hidden size={20} />}
          </button>
        </div>
      )}
    </AuthField>
  );
}

/** O código de 6 dígitos do e-mail, com o preenchimento automático do sistema. */
export function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      aria-label="Código do e-mail"
      placeholder="000000"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      autoFocus
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      className={cn(
        AUTH_INPUT,
        'h-16 text-center font-display text-[28px] font-bold tracking-[0.3em] placeholder:tracking-[0.3em]',
      )}
    />
  );
}

/** O erro do fluxo, em português, anunciado ao leitor de tela. */
export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-center text-[13px] font-semibold text-danger">
      {message}
    </p>
  );
}

/** Rodinha dentro do botão enquanto o servidor fala com o Logto. */
export function Spinner() {
  return (
    <span
      aria-hidden
      className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}

/** Chama `/api/auth/<ação>` e devolve o corpo, ou a frase de erro do servidor. */
export async function postAuth(
  action: 'sign-in' | 'sign-up-code' | 'sign-up' | 'reset-code' | 'reset',
  body: Record<string, unknown>,
): Promise<{ ok: true; redirectTo?: string } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/auth/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; redirectTo?: string };
    if (!res.ok) {
      return { ok: false, error: data.error ?? 'Não foi possível concluir agora. Tente de novo.' };
    }
    return { ok: true, redirectTo: data.redirectTo };
  } catch {
    return { ok: false, error: 'Sem conexão com o servidor. Confira a internet.' };
  }
}
