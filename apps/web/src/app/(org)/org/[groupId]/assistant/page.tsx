'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowUp,
  AtSign,
  Check,
  ChevronDown,
  ChevronRight,
  MessageCircle,
  Plus,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react';
import {
  ApiError,
  friendlyErrorMessage,
  sendsApi,
  STAFF_MESSAGE_MAX,
  STAFF_NEVER,
  STAFF_SUGGESTIONS,
  STAFF_TOOL_GROUPS,
  staffAssistantApi,
  staffConversationBucket,
  staffQuotaRenewsLabel,
  staffWhatsappLink,
  type StaffAction,
  type StaffAssistantState,
  type StaffCard,
  type StaffConversation,
  type StaffConversationItem,
  type StaffMessage,
} from '@fatia/api-client';
import { orgKeys } from '@/components/community/query-keys';
import { useOrgGroup } from '@/components/org/org-shell';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/**
 * O assistente da equipe (#411, Pn-36 a Pn-36d). A conversa é só de quem
 * pergunta; o que ele consulta passa pela API com a identidade dela, e toda
 * ação vira um cartão que só acontece no "Confirmar e enviar".
 */
export default function StaffAssistantPage() {
  const g = useOrgGroup();
  const state = useQuery({
    queryKey: orgKeys.assistant(g.id),
    queryFn: () => staffAssistantApi.state(g.id),
    retry: false,
  });

  if (state.isPending) return <Skeleton className="h-[70vh] rounded-card bg-card" />;
  if (state.isError) {
    const demo = state.error instanceof ApiError && state.error.status === 403;
    return (
      <EmptyState
        icon={Sparkles}
        title={demo ? 'A demonstração não usa IA' : 'Não deu para abrir o assistente'}
        description={
          demo
            ? 'Na comunidade de demonstração o assistente fica desligado. Abra a sua comunidade para conversar com ele.'
            : 'Tente de novo em alguns instantes.'
        }
        action={
          demo ? undefined : (
            <Button variant="outline" onClick={() => void state.refetch()}>
              Tentar de novo
            </Button>
          )
        }
      />
    );
  }
  const st = state.data;
  if (!st.canUse) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Seu papel não usa o assistente"
        description="O assistente da equipe é do dono, do admin e dos profissionais. Quem muda os papéis é o dono, em Equipe."
        action={
          <Button asChild variant="outline">
            <Link href={`/org/${g.id}/team`}>Ver Equipe e permissões</Link>
          </Button>
        }
      />
    );
  }
  return <Assistant state={st} />;
}

// ---------------------------------------------------------------- casca

function Assistant({ state }: { state: StaffAssistantState }) {
  const g = useOrgGroup();
  const [busca, setBusca] = useState('');
  const [atual, setAtual] = useState<string>(() => crypto.randomUUID());
  const [nova, setNova] = useState(true);
  const [listaAberta, setListaAberta] = useState(false);
  const conversas = useQuery({
    queryKey: orgKeys.assistantConversations(g.id, busca.trim()),
    queryFn: () => staffAssistantApi.list(g.id, busca.trim() || undefined),
    enabled: state.accepted,
  });

  const abrir = (id: string) => {
    setAtual(id);
    setNova(false);
    setListaAberta(false);
  };
  const novaConversa = () => {
    setAtual(crypto.randomUUID());
    setNova(true);
    setListaAberta(false);
  };

  return (
    <div className="flex h-[calc(100dvh-17rem)] min-h-[420px] md:h-[calc(100dvh-7.5rem)] md:min-h-[560px] overflow-hidden rounded-card bg-card">
      <aside
        aria-label="Conversas"
        className={cn(
          'w-full shrink-0 flex-col gap-2 border-r border-subtle p-3 md:flex md:w-[248px]',
          listaAberta ? 'flex' : 'hidden',
        )}
      >
        <Button variant="outline" className="w-full" onClick={novaConversa}>
          <Plus aria-hidden className="h-4 w-4" />
          Nova conversa
        </Button>
        <label className="flex h-9 items-center gap-2 rounded-lg bg-muted px-2.5 text-[13px] text-muted-foreground">
          <Search aria-hidden className="h-3.5 w-3.5" />
          <span className="sr-only">Buscar conversas</span>
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar conversas"
            className="w-full bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
          />
        </label>
        <ConversationList
          items={conversas.data ?? []}
          current={nova ? null : atual}
          onOpen={abrir}
          loading={state.accepted && conversas.isPending}
        />
        <QuotaBox state={state} />
      </aside>

      <section
        aria-label="Assistente da equipe"
        className={cn('min-w-0 flex-1 flex-col', listaAberta ? 'hidden md:flex' : 'flex')}
      >
        {state.accepted ? (
          <Thread
            key={atual}
            conversationId={atual}
            isNew={nova}
            onStarted={() => setNova(false)}
            onShowList={() => setListaAberta(true)}
            quotaOut={state.quota?.state === 'limit'}
          />
        ) : (
          <Consent state={state} />
        )}
      </section>
    </div>
  );
}

const BUCKETS = [
  ['today', 'Hoje'],
  ['week', 'Esta semana'],
  ['older', 'Antes'],
] as const;

function ConversationList({
  items,
  current,
  onOpen,
  loading,
}: {
  items: StaffConversationItem[];
  current: string | null;
  onOpen: (id: string) => void;
  loading: boolean;
}) {
  if (loading) return <Skeleton className="h-40 flex-1 rounded-lg" />;
  const grupos = BUCKETS.map(([key, label]) => ({
    key,
    label,
    items: items.filter((c) => staffConversationBucket(c.updatedAt) === key),
  })).filter((b) => b.items.length > 0);
  return (
    <nav aria-label="Histórico" className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
      {grupos.length === 0 ? (
        <p className="px-2 py-3 text-[13px] text-muted-foreground">Nenhuma conversa ainda.</p>
      ) : (
        grupos.map((b) => (
          <div key={b.key} className="mb-2">
            <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              {b.label}
            </p>
            {b.items.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onOpen(c.id)}
                aria-current={c.id === current ? 'true' : undefined}
                className={cn(
                  'block w-full truncate rounded-lg px-2.5 py-2 text-left text-[13.5px]',
                  c.id === current
                    ? 'bg-muted font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                {c.title}
              </button>
            ))}
          </div>
        ))
      )}
    </nav>
  );
}

function QuotaBox({ state }: { state: StaffAssistantState }) {
  const q = state.quota;
  if (!q) return null;
  const alerta = q.state !== 'ok';
  return (
    <div className="rounded-xl border border-subtle p-3 text-[12.5px]">
      <div className="flex items-center justify-between">
        <span className="text-muted-foreground">Cota do mês</span>
        <b className={cn('tabular-nums', alerta && 'text-warning')}>{`${q.usedPercent}%`}</b>
      </div>
      <div
        role="progressbar"
        aria-label="Cota do mês do assistente"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={q.usedPercent}
        className="my-2 h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <span
          className={cn('block h-full rounded-full', alerta ? 'bg-warning' : 'bg-primary')}
          style={{ width: `${q.usedPercent}%` }}
        />
      </div>
      <p className="text-muted-foreground">
        {`${staffQuotaRenewsLabel(q.renewsOn)} · histórico guardado ${state.retentionDays} dias`}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- aceite (Pn-36b)

const ACEITE = [
  'Ele usa só os dados que cada aluno compartilhou, por categoria.',
  'Números de grupo só com 5 pessoas ou mais.',
  'Não compara corpo entre pessoas e não dá diagnóstico.',
  'Toda ação (enviar, pedir, criar) pede a sua confirmação.',
];

function Consent({ state }: { state: StaffAssistantState }) {
  const g = useOrgGroup();
  const qc = useQueryClient();
  const ligar = useMutation({
    mutationFn: () => staffAssistantApi.accept(g.id),
    onSuccess: (st) => qc.setQueryData(orgKeys.assistant(g.id), st),
    onError: (err) => toast(friendlyErrorMessage(err, 'Não deu para ligar o assistente agora.')),
  });
  const esperaDono = !state.isOwner && !state.ownerEnabled;
  return (
    <div className="flex flex-1 flex-col">
      <Header title="Assistente da equipe" />
      <div className="flex flex-1 items-end justify-center overflow-y-auto p-4 sm:p-6">
        <div className="w-full max-w-[590px] rounded-card border border-subtle bg-background/40 p-5 sm:p-7">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/15 text-primary-text">
            <Sparkles aria-hidden className="h-5 w-5" />
          </span>
          <h2 className="mt-4 font-display text-xl font-bold">Assistente da equipe</h2>
          <p className="mt-2 text-[13.5px] text-muted-foreground">
            Pergunte em português e peça ações, como no app do aluno. Antes de ligar, confirme:
          </p>
          <ul className="mt-3 space-y-2.5 text-[13.5px]">
            {[
              ...ACEITE,
              `As conversas ficam no histórico da equipe por ${state.retentionDays} dias.`,
              `As mensagens vão ao ${state.provider}, que processa e não guarda.`,
            ].map((t) => (
              <li key={t} className="flex gap-2.5">
                <Check
                  aria-hidden
                  className="mt-0.5 h-4 w-4 shrink-0 rounded bg-primary p-0.5 text-primary-foreground"
                />
                {t}
              </li>
            ))}
          </ul>
          {esperaDono ? (
            <p className="mt-5 rounded-xl bg-muted p-3 text-[13px] text-muted-foreground">
              O dono da comunidade ainda não ligou o assistente. Quando ele ligar, você aceita aqui.
            </p>
          ) : (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button onClick={() => ligar.mutate()} disabled={ligar.isPending}>
                <Check aria-hidden className="h-4 w-4" />
                {ligar.isPending ? 'Ligando...' : 'Ligar o assistente'}
              </Button>
              <Button asChild variant="ghost">
                <Link href={`/org/${g.id}`}>Agora não</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- conversa

function Header({ title, onShowList }: { title: string; onShowList?: () => void }) {
  return (
    <div className="flex min-h-14 items-center gap-2 border-b border-subtle px-4 sm:px-6">
      {onShowList ? (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 md:hidden"
          onClick={onShowList}
          aria-label="Ver conversas"
        >
          <ChevronRight aria-hidden className="h-4 w-4 rotate-180" />
        </Button>
      ) : null}
      <h1 className="truncate font-display text-[15px] font-bold">{title}</h1>
    </div>
  );
}

function Thread({
  conversationId,
  isNew,
  onStarted,
  onShowList,
  quotaOut,
}: {
  conversationId: string;
  isNew: boolean;
  onStarted: () => void;
  onShowList: () => void;
  quotaOut: boolean;
}) {
  const g = useOrgGroup();
  const qc = useQueryClient();
  const [ferramentas, setFerramentas] = useState(false);
  // Só a pergunta que ainda espera resposta. A resposta e a pergunta entram no
  // cache da conversa: recarregar do servidor substitui, em vez de somar (o
  // `extra` antigo somava e duplicava as mensagens).
  const [pending, setPending] = useState<StaffMessage | null>(null);
  const [titulo, setTitulo] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);

  const conversationKey = orgKeys.assistantConversation(g.id, conversationId);
  const conversa = useQuery({
    queryKey: conversationKey,
    queryFn: () => staffAssistantApi.get(g.id, conversationId),
    enabled: !isNew,
  });

  const enviar = useMutation({
    mutationFn: (message: string) => staffAssistantApi.send(g.id, { conversationId, message }),
    onMutate: (message) => {
      const question: StaffMessage = {
        id: `local-${Date.now()}`,
        role: 'user',
        content: message,
        steps: [],
        cards: [],
        createdAt: new Date().toISOString(),
      };
      setPending(question);
      return { question };
    },
    onSuccess: (turno, _message, context) => {
      qc.setQueryData<StaffConversation>(conversationKey, (old) => ({
        id: conversationId,
        title: turno.title,
        messages: [
          ...(old?.messages ?? []),
          ...(context?.question ? [context.question] : []),
          turno.message,
        ],
      }));
      setPending(null);
      setTitulo(turno.title);
      onStarted();
      void qc.invalidateQueries({ queryKey: orgKeys.assistant(g.id) });
      void qc.invalidateQueries({
        queryKey: ['community', 'org', g.id, 'assistant', 'conversations'],
      });
    },
    onError: (err) => {
      setPending(null);
      toast(friendlyErrorMessage(err, 'O assistente não respondeu agora. Tente de novo.'));
    },
  });

  const mensagens = useMemo(
    () => [...(conversa.data?.messages ?? []), ...(pending ? [pending] : [])],
    [conversa.data, pending],
  );

  useEffect(() => {
    fim.current?.scrollIntoView?.({ block: 'end' });
  }, [mensagens.length, enviar.isPending]);

  const nome = titulo ?? conversa.data?.title ?? 'Assistente da equipe';

  return (
    <>
      <Header title={nome} onShowList={onShowList} />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto flex max-w-[780px] flex-col gap-5">
          {!isNew && conversa.isPending ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : mensagens.length === 0 ? (
            <Empty onPick={(t) => enviar.mutate(t)} disabled={enviar.isPending || quotaOut} />
          ) : (
            mensagens.map((m) => <Bubble key={m.id} message={m} />)
          )}
          {enviar.isPending ? (
            <p role="status" className="flex items-center gap-2 text-[13px] text-muted-foreground">
              <Sparkles aria-hidden className="h-4 w-4 animate-pulse text-primary-text" />
              Consultando...
            </p>
          ) : null}
          {ferramentas ? <ToolsPanel onClose={() => setFerramentas(false)} /> : null}
          <div ref={fim} />
        </div>
      </div>
      <Composer
        disabled={enviar.isPending || quotaOut}
        quotaOut={quotaOut}
        onSend={(t) => enviar.mutate(t)}
        onTools={() => setFerramentas((v) => !v)}
        toolsOpen={ferramentas}
      />
    </>
  );
}

function Empty({ onPick, disabled }: { onPick: (t: string) => void; disabled: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary/15 text-primary-text">
        <Sparkles aria-hidden className="h-5 w-5" />
      </span>
      <div>
        <h2 className="font-display text-lg font-bold">O que você quer saber hoje?</h2>
        <p className="mt-1 text-[13.5px] text-muted-foreground">
          Pergunte sobre quem você acompanha ou peça uma ação. Nada acontece sem a sua confirmação.
        </p>
      </div>
      <div className="grid w-full max-w-[560px] gap-2 sm:grid-cols-2">
        {STAFF_SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={disabled}
            onClick={() => onPick(s)}
            className="rounded-xl border border-subtle px-3.5 py-3 text-left text-[13.5px] hover:bg-muted/60 disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function Bubble({ message }: { message: StaffMessage }) {
  if (message.role === 'user') {
    return (
      <p className="max-w-[85%] self-end whitespace-pre-wrap rounded-2xl bg-muted px-4 py-2.5 text-[14px]">
        {message.content}
      </p>
    );
  }
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary-text">
        <Sparkles aria-hidden className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        {message.steps.length > 0 ? <Steps steps={message.steps} /> : null}
        {message.content ? (
          <p className="whitespace-pre-wrap text-[14px] leading-relaxed">
            <Rich text={message.content} />
          </p>
        ) : null}
        {message.cards.map((c, i) => (
          <CardView key={i} card={c} />
        ))}
      </div>
    </div>
  );
}

/** Só o negrito do modelo (`**x**`), como texto: nada de HTML vindo da resposta. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\*\*[^*\n]+\*\*)/g)
        .map((parte, i) =>
          /^\*\*[^*\n]+\*\*$/.test(parte) ? <b key={i}>{parte.slice(2, -2)}</b> : parte,
        )}
    </>
  );
}

function Steps({ steps }: { steps: StaffMessage['steps'] }) {
  const [aberto, setAberto] = useState(false);
  const n = steps.length;
  return (
    <div className="border-l-2 border-subtle pl-3">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="flex items-center gap-1 text-[13px] font-semibold text-primary-text"
      >
        <ChevronDown
          aria-hidden
          className={cn('h-3.5 w-3.5 transition-transform', !aberto && '-rotate-90')}
        />
        {n === 1 ? 'Consultei 1 coisa' : `Consultei ${n} coisas`}
      </button>
      {aberto ? (
        <ul className="mt-1 space-y-0.5 text-[12.5px] text-muted-foreground">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-1.5">
              {s.ok ? (
                <Check aria-hidden className="h-3 w-3 text-primary-text" />
              ) : (
                <X aria-hidden className="h-3 w-3 text-destructive" />
              )}
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function CardView({ card }: { card: StaffCard }) {
  if (card.type === 'at_risk') return <AtRiskCard card={card} />;
  if (card.type === 'invites') return <InvitesCard card={card} />;
  return <ActionCard initial={card.action} />;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

function AtRiskCard({ card }: { card: Extract<StaffCard, { type: 'at_risk' }> }) {
  const g = useOrgGroup();
  return (
    <div className="overflow-hidden rounded-xl border border-subtle">
      <div className="flex items-center gap-2 border-b border-subtle px-3.5 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.08em]">
        <TriangleAlert aria-hidden className="h-3.5 w-3.5 text-warning" />
        {`Em risco · ${card.riskDays} dias ou mais sem treino`}
        <Link
          href={`/org/${g.id}/review`}
          className="ml-auto normal-case tracking-normal text-primary-text"
        >
          Abrir
        </Link>
      </div>
      {card.rows.length === 0 ? (
        <p className="px-3.5 py-3 text-[13px] text-muted-foreground">
          Ninguém em risco entre quem compartilha com você.
        </p>
      ) : (
        <ul>
          {card.rows.map((r) => (
            <li
              key={r.membershipId}
              className="flex items-center gap-3 border-b border-subtle px-3.5 py-2.5 last:border-b-0"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-bold">
                {initials(r.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">{r.name}</span>
                <span className="block text-[12px] text-muted-foreground">{`há ${r.days} dias`}</span>
              </span>
              {r.whatsapp ? (
                <a
                  href={staffWhatsappLink(
                    r.whatsapp,
                    `Oi, ${r.name.split(' ')[0]}! Sentimos sua falta por aqui.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden items-center gap-1 text-[13px] text-primary-text sm:flex"
                >
                  <MessageCircle aria-hidden className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              ) : null}
              <Link
                href={`/org/${g.id}/members/${r.membershipId}`}
                className="text-[13px] font-medium"
              >
                Ficha
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="border-t border-subtle px-3.5 py-2 text-right text-[12px] text-muted-foreground">
        só quem compartilha aparece por nome
      </p>
    </div>
  );
}

function InvitesCard({ card }: { card: Extract<StaffCard, { type: 'invites' }> }) {
  const g = useOrgGroup();
  return (
    <div className="overflow-hidden rounded-xl border border-subtle">
      <div className="flex items-center gap-2 border-b border-subtle px-3.5 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.08em]">
        Convites sem aceite
        <Link
          href={`/org/${g.id}/activation`}
          className="ml-auto normal-case tracking-normal text-primary-text"
        >
          Abrir
        </Link>
      </div>
      <ul>
        {card.rows.map((r) => (
          <li
            key={r.email}
            className="flex items-center justify-between gap-3 border-b border-subtle px-3.5 py-2 text-[13.5px] last:border-b-0"
          >
            <span className="truncate">{r.email}</span>
            <span className="shrink-0 text-[12px] text-muted-foreground">{`há ${r.days} dias`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function ActionCard({ initial }: { initial: StaffAction }) {
  const g = useOrgGroup();
  const [a, setA] = useState(initial);
  const decidir = useMutation({
    mutationFn: (ok: boolean) =>
      ok ? staffAssistantApi.confirm(g.id, a.id) : staffAssistantApi.reject(g.id, a.id),
    onSuccess: (novo) => {
      setA(novo);
      if (novo.status === 'FAILED') toast(novo.error ?? 'O envio falhou.');
    },
    onError: (err) => toast(friendlyErrorMessage(err, 'Não deu para decidir o cartão agora.')),
  });
  const pendente = a.status === 'PENDING' && !a.expired;
  const nomes = a.recipients.map((r) => r.name);
  const para =
    nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border',
        pendente ? 'border-primary/70' : 'border-subtle',
      )}
    >
      <div className="flex items-center gap-2.5 px-3.5 py-3">
        <Send aria-hidden className="h-4 w-4 text-primary-text" />
        <h3 className="text-[14.5px] font-semibold">Enviar plano</h3>
        {pendente ? (
          <span className="ml-auto rounded-md border border-subtle px-2 py-0.5 text-[12px]">
            pede confirmação
          </span>
        ) : null}
      </div>
      <dl className="grid grid-cols-[88px_1fr] gap-x-3 gap-y-2 px-3.5 pb-3 text-[13.5px]">
        <dt className="text-muted-foreground">Plano</dt>
        <dd className="font-semibold">{a.plan.title}</dd>
        <dt className="text-muted-foreground">Para</dt>
        <dd>{para}</dd>
        <dt className="text-muted-foreground">Como</dt>
        <dd>flexível, junto ao plano atual; começa quando cada um aceitar</dd>
      </dl>
      <div className="border-t border-subtle px-3.5 py-3">
        {pendente ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="min-w-0 flex-1"
              onClick={() => decidir.mutate(true)}
              disabled={decidir.isPending}
            >
              <Check aria-hidden className="h-4 w-4" />
              {decidir.isPending ? 'Enviando...' : 'Confirmar e enviar'}
            </Button>
            <Button asChild variant="outline">
              <Link href={`/org/${g.id}/send`}>Editar</Link>
            </Button>
            <Button
              variant="ghost"
              onClick={() => decidir.mutate(false)}
              disabled={decidir.isPending}
            >
              Recusar
            </Button>
          </div>
        ) : (
          <p
            className={cn(
              'flex items-center gap-1.5 text-[13px] font-medium',
              a.status === 'CONFIRMED' ? 'text-primary-text' : 'text-muted-foreground',
            )}
          >
            {a.status === 'CONFIRMED' ? <Check aria-hidden className="h-4 w-4" /> : null}
            {a.status === 'CONFIRMED'
              ? `Confirmado · enviado às ${hora(a.decidedAt ?? a.createdAt)} · aparece quando cada um aceitar`
              : a.status === 'REJECTED'
                ? 'Recusado · nada foi enviado'
                : a.status === 'FAILED'
                  ? `Não foi enviado: ${a.error ?? 'erro'}`
                  : 'O cartão venceu · peça de novo ao assistente'}
          </p>
        )}
      </div>
    </div>
  );
}

function ToolsPanel({ onClose }: { onClose: () => void }) {
  return (
    <section
      aria-labelledby="ferramentas"
      className="overflow-hidden rounded-xl border border-subtle"
    >
      <div className="flex items-center justify-between gap-2 border-b border-subtle px-4 py-3">
        <h2 id="ferramentas" className="text-[14px] font-semibold">
          Ferramentas do assistente da equipe
        </h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Fechar ferramentas">
          <X aria-hidden className="h-4 w-4" />
        </Button>
      </div>
      <div className="grid sm:grid-cols-3">
        {STAFF_TOOL_GROUPS.map((col) => (
          <div
            key={col.key}
            className="border-b border-subtle p-4 sm:border-b-0 sm:border-r sm:last:border-r-0"
          >
            <p className="text-[13.5px] font-semibold">
              {col.title}{' '}
              <span className="font-normal text-muted-foreground">{`· ${col.hint}`}</span>
            </p>
            <ul className="mt-2.5 space-y-2.5">
              {col.items.map((it) => (
                <li key={it.label} className={cn(!it.ready && 'opacity-55')}>
                  <span className="block text-[13.5px] font-medium">
                    {it.label}
                    {!it.ready ? (
                      <span className="ml-1.5 text-[11px] text-muted-foreground">em breve</span>
                    ) : null}
                  </span>
                  {it.hint ? (
                    <span className="block text-[12px] text-muted-foreground">{it.hint}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="flex gap-2 border-t border-subtle px-4 py-3 text-[12.5px] text-muted-foreground">
        <ShieldCheck aria-hidden className="h-4 w-4 shrink-0" />
        {STAFF_NEVER}
      </p>
    </section>
  );
}

function Composer({
  disabled,
  quotaOut,
  onSend,
  onTools,
  toolsOpen,
}: {
  disabled: boolean;
  quotaOut: boolean;
  onSend: (t: string) => void;
  onTools: () => void;
  toolsOpen: boolean;
}) {
  const g = useOrgGroup();
  const [texto, setTexto] = useState('');
  const [pessoas, setPessoas] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const lista = useQuery({
    queryKey: ['community', 'org', g.id, 'sends', 'recipients'],
    queryFn: () => sendsApi.recipients(g.id),
    enabled: pessoas,
    retry: false,
  });
  const mandar = () => {
    const t = texto.trim();
    if (!t || disabled) return;
    onSend(t);
    setTexto('');
  };
  const citar = (nome: string) => {
    setTexto((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}@${nome} `);
    setPessoas(false);
    campo.current?.focus();
  };
  return (
    <div className="border-t border-subtle px-4 pb-3 pt-3 sm:px-6">
      <div className="mx-auto max-w-[780px]">
        {quotaOut ? (
          <p
            role="alert"
            className="mb-2 rounded-lg bg-warning/15 px-3 py-2 text-[13px] text-warning"
          >
            A cota do mês do assistente acabou. O painel continua inteiro; o assistente volta quando
            a cota renovar.
          </p>
        ) : null}
        <div className="relative rounded-2xl border border-subtle bg-background/40 p-2.5">
          <label htmlFor="staff-msg" className="sr-only">
            Mensagem para o assistente
          </label>
          <textarea
            id="staff-msg"
            ref={campo}
            rows={2}
            maxLength={STAFF_MESSAGE_MAX}
            value={texto}
            disabled={quotaOut}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                mandar();
              }
            }}
            placeholder="Pergunte ou peça uma ação. Use @ para citar alguém."
            className="w-full resize-none bg-transparent px-1.5 text-[14px] outline-none placeholder:text-muted-foreground"
          />
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={onTools} aria-pressed={toolsOpen}>
              <SlidersHorizontal aria-hidden className="h-3.5 w-3.5" />
              Ferramentas
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPessoas((v) => !v)}
              aria-expanded={pessoas}
            >
              <AtSign aria-hidden className="h-3.5 w-3.5" />
              Pessoa
            </Button>
            <Button
              size="sm"
              className="ml-auto h-9 w-9 p-0"
              onClick={mandar}
              disabled={disabled || !texto.trim()}
              aria-label="Enviar mensagem"
            >
              <ArrowUp aria-hidden className="h-4 w-4" />
            </Button>
          </div>
          {pessoas ? (
            <div
              role="listbox"
              aria-label="Citar pessoa"
              className="absolute bottom-full left-2 mb-2 max-h-60 w-64 overflow-y-auto rounded-xl border border-subtle bg-popover p-1 shadow-lg"
            >
              {lista.isPending ? (
                <p className="px-2 py-2 text-[13px] text-muted-foreground">Carregando...</p>
              ) : !lista.data || lista.data.recipients.length === 0 ? (
                <p className="px-2 py-2 text-[13px] text-muted-foreground">
                  Ninguém compartilha com você ainda.
                </p>
              ) : (
                lista.data.recipients.map((r) => (
                  <button
                    key={r.membershipId}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => citar(r.name)}
                    className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-[13.5px] hover:bg-muted"
                  >
                    {r.name}
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>
        <p className="mt-2 text-center text-[12px] text-muted-foreground">
          Usa só o que cada aluno compartilhou e grupos de 5 ou mais. Toda ação pede sua
          confirmação.
        </p>
      </div>
    </div>
  );
}
