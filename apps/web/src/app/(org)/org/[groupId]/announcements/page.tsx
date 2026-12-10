'use client';

import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Link from 'next/link';
import { Eye, Lock, Megaphone, Plus, Vote, X } from 'lucide-react';
import {
  friendlyErrorMessage,
  announcementsApi,
  announcementDeliveryLine,
  feedApi,
  moderationApi,
  POLL_MAX_OPTIONS,
  POLL_MIN_VOTES,
  POLL_OPTION_MAX,
  POLL_QUESTION_MAX,
  pollProblem,
  type Announcement,
  type PanelPoll,
  type AnnouncementRepeat,
} from '@fatia/api-client';
import { communityKeys, orgKeys } from '@/components/community/query-keys';
import { headerButtonClass } from '@/components/layout/tab-header';
import { AnnouncementEditor } from '@/components/org/announcement-editor';
import { PanelActions } from '@/components/org/panel-actions';
import { useOrgGroup } from '@/components/org/org-shell';
import { useOptionalSidePanel } from '@/components/org/side-panel';
import { Button, buttonVariants } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

function apiErrorMessage(err: unknown, fallback: string): string {
  return friendlyErrorMessage(err, fallback);
}

const REPEAT_TEXT: Record<AnnouncementRepeat, string> = {
  NONE: '',
  DAILY: 'todo dia',
  WEEKLY: 'toda semana',
  MONTHLY: 'todo mês',
};

/** "Treino da semana · toda semana · 07:00 · notificação". */
function scheduledLine(a: Announcement): string {
  const quando = a.nextRunAt ? new Date(a.nextRunAt) : null;
  const hora = quando
    ? `${quando.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })} · ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : '';
  return [
    REPEAT_TEXT[a.repeat],
    hora,
    a.push ? 'notificação' : 'só no mural',
    a.pin ? 'fixado' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

const POLL_DAYS = [
  { value: '1', label: '1 dia' },
  { value: '3', label: '3 dias' },
  { value: '7', label: '1 semana' },
];

const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTH_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

function pollIsOpen(p: PanelPoll, now: Date): boolean {
  return !p.closed && new Date(p.closesAt) > now;
}

/** O prazo na tabela (Pn-26): "fecha sáb, 15 nov" ou "encerrou 2 nov". */
function pollDeadline(p: PanelPoll, now: Date): string {
  const end = new Date(p.closesAt);
  const day = `${end.getDate()} ${MONTH_SHORT[end.getMonth()]}`;
  if (pollIsOpen(p, now)) return `fecha ${WEEKDAY_SHORT[end.getDay()]}, ${day}`;
  // Encerrada pela equipe antes do prazo: a data do prazo ainda não chegou.
  return end > now ? 'encerrada antes do prazo' : `encerrou ${day}`;
}

/** "8h · 54%": a opção mais votada e a % dela, só com o resultado liberado. */
function topPercent(p: PanelPoll): number | null {
  return p.options.find((o) => o.label === p.top)?.percent ?? null;
}

function PollStatus({ open }: { open: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs shadow-[inset_0_0_0_1px_hsl(var(--border))]">
      <span
        aria-hidden
        className={cn('size-1.5 shrink-0 rounded-full', open ? 'bg-primary' : 'bg-faint')}
      />
      {open ? 'aberta' : 'encerrada'}
    </span>
  );
}

function TopBar({ percent }: { percent: number }) {
  return (
    <span
      aria-hidden
      className="inline-block h-1.5 w-5 shrink-0 overflow-hidden rounded-full bg-surface-3"
    >
      <span className="block h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
    </span>
  );
}

type OptionDraft = { key: number; label: string };

/**
 * Nova enquete (Pn-26b), no painel lateral: pergunta, de 2 a 4 opções
 * numeradas (com remover), o prazo e como o resultado aparece. Sai no mural em
 * nome da comunidade.
 */
function PollForm({
  groupId,
  onDone,
  inPanel,
}: {
  groupId: string;
  onDone: () => void;
  inPanel: boolean;
}) {
  const qc = useQueryClient();
  const questionId = useId();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<OptionDraft[]>([
    { key: 0, label: '' },
    { key: 1, label: '' },
  ]);
  const [days, setDays] = useState('3');
  const labels = options.map((o) => o.label);
  const publish = useMutation({
    mutationFn: () =>
      feedApi.create(groupId, {
        kind: 'POLL',
        publishedAs: 'GROUP',
        poll: {
          question: question.trim(),
          options: labels.map((o) => o.trim()).filter(Boolean),
          days: Number(days),
        },
      }),
    onSuccess: () => {
      toast('Enquete publicada no mural.');
      void qc.invalidateQueries({ queryKey: orgKeys.polls(groupId) });
      void qc.invalidateQueries({ queryKey: communityKeys.feed(groupId) });
      onDone();
    },
    onError: (err) => toast(apiErrorMessage(err, 'Não deu para publicar a enquete agora.')),
  });
  const problem = pollProblem(question, labels);
  const nextKey = Math.max(...options.map((o) => o.key)) + 1;
  return (
    <form
      aria-label="Nova enquete"
      className={cn(
        'flex flex-col',
        inPanel ? 'min-h-0 flex-1' : 'overflow-hidden rounded-2xl border border-subtle bg-card',
      )}
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem) publish.mutate();
      }}
    >
      <div className={cn('space-y-5 p-4', inPanel && 'min-h-0 flex-1 overflow-y-auto')}>
        <div className="space-y-1.5">
          <label htmlFor={questionId} className="block text-sm font-medium">
            Pergunta
          </label>
          <Input
            id={questionId}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={POLL_QUESTION_MAX}
            placeholder="Ex.: qual horário para o aulão de sábado?"
          />
        </div>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium">Opções · de 2 a {POLL_MAX_OPTIONS}</legend>
          {options.map((o, i) => (
            <div key={o.key} className="flex items-center gap-2.5">
              <span aria-hidden className="w-3 shrink-0 text-xs tabular-nums text-muted-foreground">
                {i + 1}
              </span>
              <Input
                value={o.label}
                onChange={(e) =>
                  setOptions(
                    options.map((x) => (x.key === o.key ? { ...x, label: e.target.value } : x)),
                  )
                }
                maxLength={POLL_OPTION_MAX}
                aria-label={`Opção ${i + 1}`}
                placeholder="Opção"
                className="flex-1"
              />
              {options.length > 2 && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 shrink-0"
                  aria-label={`Remover opção ${i + 1}`}
                  onClick={() => setOptions(options.filter((x) => x.key !== o.key))}
                >
                  <X size={16} aria-hidden />
                </Button>
              )}
            </div>
          ))}
          {options.length < POLL_MAX_OPTIONS && (
            <Button
              type="button"
              variant="ghost"
              className="ml-4 gap-1.5 px-2 text-primary-text"
              onClick={() => setOptions([...options, { key: nextKey, label: '' }])}
            >
              <Plus size={16} aria-hidden /> Opção
            </Button>
          )}
        </fieldset>
        <div className="space-y-1.5">
          <p aria-hidden className="text-sm font-medium">
            Prazo
          </p>
          <Segmented label="Prazo" value={days} options={POLL_DAYS} onChange={setDays} />
        </div>
        <div className="space-y-1 rounded-card p-3.5 shadow-[inset_0_0_0_1px_hsl(var(--border))]">
          <p className="text-sm font-semibold">Como o resultado aparece</p>
          <p className="text-xs text-muted-foreground">
            Em %, sem nomes. Com menos de {POLL_MIN_VOTES} votos o resultado fica oculto para todos,
            inclusive a equipe. O aluno pode mudar o voto até o prazo.
          </p>
        </div>
      </div>
      <div
        className={cn(
          'flex shrink-0 justify-end gap-2 border-t border-border px-4 py-3',
          inPanel && 'bg-background pb-[max(env(safe-area-inset-bottom),12px)]',
        )}
      >
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={Boolean(problem) || publish.isPending}>
          Publicar no mural
        </Button>
      </div>
    </form>
  );
}

/** O resultado da enquete escolhida (Pn-26, à direita): barras em %, sem nomes. */
function PollResult({ poll: p, now }: { poll: PanelPoll; now: Date }) {
  return (
    <section
      aria-label="Resultado da enquete"
      className="space-y-3 self-start rounded-card bg-card p-5 shadow-[inset_0_0_0_1px_hsl(var(--border))]"
    >
      <div className="space-y-1">
        <h3 className="font-semibold">{p.question}</h3>
        <p className="text-xs text-muted-foreground">{`${pollDeadline(p, now)} · por ${p.author}`}</p>
      </div>
      {p.totalVotes === null ? (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Lock size={16} aria-hidden className="mt-0.5 shrink-0" />
          Resultado oculto · aparece com {POLL_MIN_VOTES} votos ou mais.
        </p>
      ) : (
        <>
          <ul aria-label={`Resultado: ${p.question}`} className="space-y-2">
            {p.options.map((o) => (
              <li
                key={o.label}
                className="relative flex h-10 items-center justify-between gap-3 overflow-hidden rounded-[10px] bg-surface-3 px-3 text-sm font-semibold"
              >
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 bg-[hsl(var(--brand)/0.3)]"
                  style={{ width: `${o.percent ?? 0}%` }}
                />
                <span className="relative min-w-0 break-words">{o.label}</span>
                <span className="relative tabular-nums">{o.percent}%</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            {`${p.totalVotes} votos · sem nomes. Ninguém vê em quem cada pessoa votou.`}
          </p>
        </>
      )}
    </section>
  );
}

/**
 * As enquetes do mural (Pn-26): a tabela com pergunta, opções, votos, a mais
 * votada, o prazo e o status, e o resultado da escolhida ao lado. No celular,
 * a tabela vira lista. Menos de 5 votos não mostra total nem %, para ninguém.
 */
function PollsTable({ polls }: { polls: PanelPoll[] }) {
  // Com o painel lateral aberto sobra pouco espaço: lista, como no celular.
  const compact = Boolean(useOptionalSidePanel()?.content);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const selected = polls.find((p) => p.postId === selectedId) ?? polls[0]!;
  const rowState = (p: PanelPoll) =>
    p.postId === selected.postId
      ? 'bg-[hsl(var(--primary)/0.05)] shadow-[inset_2px_0_0_hsl(var(--primary))]'
      : '';
  return (
    <div className={cn('grid gap-4', !compact && 'xl:grid-cols-[minmax(0,1fr)_360px]')}>
      {!compact && (
        <table
          aria-label="Enquetes do mural"
          className="hidden w-full overflow-hidden rounded-card bg-card text-[13.5px] shadow-[inset_0_0_0_1px_hsl(var(--border))] md:table"
        >
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-border">
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Pergunta
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Opções
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Votos
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Mais votada
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Prazo
              </th>
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {polls.map((p) => {
              const pct = topPercent(p);
              return (
                <tr
                  key={p.postId}
                  className={cn('border-b border-border last:border-0', rowState(p))}
                >
                  <td className="min-w-44 px-3 py-2.5">
                    <button
                      type="button"
                      aria-pressed={p.postId === selected.postId}
                      onClick={() => setSelectedId(p.postId)}
                      className="text-left font-semibold hover:underline"
                    >
                      {p.question}
                    </button>
                    <span className="block text-xs text-muted-foreground">por {p.author}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">
                    {p.options.length} opções
                  </td>
                  {p.totalVotes === null ? (
                    <td colSpan={2} className="px-3 py-2.5 text-xs text-muted-foreground">
                      <span className="flex items-start gap-1.5">
                        <Lock size={14} aria-hidden className="mt-0.5 shrink-0" />
                        amostra pequena demais para mostrar
                      </span>
                    </td>
                  ) : (
                    <>
                      <td className="px-3 py-2.5 tabular-nums text-muted-foreground">
                        {p.totalVotes}
                      </td>
                      <td className="px-3 py-2.5">
                        {p.top && pct !== null && (
                          <span className="flex items-center gap-2 whitespace-nowrap font-semibold">
                            {`${p.top} · ${pct}%`}
                            <TopBar percent={pct} />
                          </span>
                        )}
                      </td>
                    </>
                  )}
                  <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">
                    {pollDeadline(p, now)}
                  </td>
                  <td className="px-3 py-2.5">
                    <PollStatus open={pollIsOpen(p, now)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <ul
        aria-label="Enquetes"
        className={cn('divide-y divide-border rounded-card bg-card', !compact && 'md:hidden')}
      >
        {polls.map((p) => {
          const pct = topPercent(p);
          return (
            <li key={p.postId} className={rowState(p)}>
              <button
                type="button"
                aria-pressed={p.postId === selected.postId}
                onClick={() => setSelectedId(p.postId)}
                className="flex min-h-[72px] w-full items-start gap-3 px-4 py-3 text-left"
              >
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block font-semibold">{p.question}</span>
                  <span className="block text-xs text-muted-foreground">
                    {`por ${p.author} · ${p.options.length} opções`}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {[
                      pollDeadline(p, now),
                      p.totalVotes === null || pct === null
                        ? 'amostra pequena demais para mostrar'
                        : `${p.top} · ${pct}% · ${p.totalVotes} votos`,
                    ].join(' · ')}
                  </span>
                </span>
                <PollStatus open={pollIsOpen(p, now)} />
              </button>
            </li>
          );
        })}
      </ul>

      <PollResult poll={selected} now={now} />
    </div>
  );
}

/**
 * Comunicados e enquetes (#394, pranchas Pn-14 e Pn-26): o dono e o
 * profissional mandam comunicados (agora ou agendados, com repetição) e
 * acompanham as enquetes. O resultado só aparece com 5 votos ou mais, para
 * todo mundo, inclusive a equipe.
 */
export default function OrgAnnouncementsPage() {
  const g = useOrgGroup();
  const qc = useQueryClient();
  const [aberto, setAberto] = useState<'announcement' | 'poll' | null>(null);
  const [cancelar, setCancelar] = useState<Announcement | null>(null);

  const painel = useOptionalSidePanel();
  const novoComunicado = () => {
    if (!painel) return setAberto('announcement');
    painel.open({
      title: 'Novo comunicado',
      subtitle: `Mural de ${g.name}`,
      body: <AnnouncementEditor group={g} onDone={painel.close} />,
    });
  };
  const openPollForm = () => {
    if (!painel) return setAberto('poll');
    painel.open({
      title: 'Nova enquete',
      subtitle: 'vira um cartão de voto no mural',
      body: <PollForm groupId={g.id} onDone={painel.close} inPanel />,
    });
  };

  const recentes = useQuery({
    queryKey: orgKeys.announcementsRecent(g.id),
    queryFn: () => announcementsApi.recent(g.id),
  });
  const agendados = useQuery({
    queryKey: orgKeys.announcements(g.id),
    queryFn: () => announcementsApi.list(g.id),
  });
  const enquetes = useQuery({
    queryKey: orgKeys.polls(g.id),
    queryFn: () => moderationApi.polls(g.id),
  });
  const cancela = useMutation({
    mutationFn: (id: string) => announcementsApi.cancel(g.id, id),
    onSuccess: () => {
      setCancelar(null);
      toast('Comunicado cancelado. Nada mais sai dele.');
      void qc.invalidateQueries({ queryKey: orgKeys.announcements(g.id) });
    },
    onError: (err) => toast(apiErrorMessage(err, 'Não deu para cancelar agora.')),
  });

  const secundarias = (
    <>
      <Link
        href={`/community/${g.id}`}
        className={buttonVariants({ variant: 'outline', size: 'bar' })}
      >
        <Eye aria-hidden /> Ver no mural
      </Link>
      <Button variant="outline" size="bar" onClick={openPollForm} disabled={aberto !== null}>
        <Vote aria-hidden /> Nova enquete
      </Button>
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="hidden min-w-[16rem] flex-1 space-y-1 md:block">
          <h1 className="font-display text-h3 font-bold">Comunicados e enquetes</h1>
          <p className="text-sm text-muted-foreground">
            Avisos no mural e no celular, e perguntas à comunidade.
          </p>
        </div>
        {/* Na barra do topo (Pn-26, #536). No celular, o verde do topo do app é o
            comunicado e as outras duas ficam numa linha aqui. */}
        <PanelActions
          mobile={
            <button
              type="button"
              aria-label="Novo comunicado"
              className={headerButtonClass('lime')}
              onClick={novoComunicado}
              disabled={aberto !== null}
            >
              <Megaphone size={20} aria-hidden />
            </button>
          }
          mobileRow={secundarias}
        >
          {secundarias}
          <Button size="bar" onClick={novoComunicado} disabled={aberto !== null}>
            <Megaphone aria-hidden /> Novo comunicado
          </Button>
        </PanelActions>
      </div>

      {aberto === 'announcement' && (
        <div className="overflow-hidden rounded-2xl border border-subtle bg-card">
          <AnnouncementEditor group={g} onDone={() => setAberto(null)} />
        </div>
      )}
      {aberto === 'poll' && (
        <PollForm groupId={g.id} onDone={() => setAberto(null)} inPanel={false} />
      )}

      <div className="max-w-3xl space-y-6">
        <section className="space-y-2" aria-labelledby="agendados">
          <h2 id="agendados" className="text-sm font-semibold">
            Agendados
          </h2>
          {agendados.isPending ? (
            <Skeleton className="h-16 rounded-2xl" />
          ) : agendados.data?.length ? (
            <ul
              aria-label="Comunicados agendados"
              className="divide-y rounded-2xl border border-subtle bg-card"
            >
              {agendados.data.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0 text-sm">
                    <span className="block truncate font-semibold">{a.title}</span>
                    <span className="block text-xs text-muted-foreground">{scheduledLine(a)}</span>
                  </span>
                  <Button size="sm" variant="outline" onClick={() => setCancelar(a)}>
                    Cancelar
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">Nada agendado.</p>
          )}
        </section>

        <section className="space-y-2" aria-labelledby="enviados">
          <h2 id="enviados" className="text-sm font-semibold">
            Enviados
          </h2>
          {recentes.isPending ? (
            <Skeleton className="h-16 rounded-2xl" />
          ) : recentes.data?.length ? (
            <ul
              aria-label="Comunicados enviados"
              className="divide-y rounded-2xl border border-subtle bg-card"
            >
              {recentes.data.map((a) => (
                <li key={a.id} className="px-4 py-3 text-sm">
                  <span className="block truncate font-semibold">{a.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {[
                      a.lastRunAt
                        ? new Date(a.lastRunAt).toLocaleDateString('pt-BR', {
                            day: 'numeric',
                            month: 'short',
                          })
                        : null,
                      announcementDeliveryLine(a),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">Nenhum comunicado saiu ainda.</p>
          )}
        </section>
      </div>

      <section className="space-y-3" aria-labelledby="enquetes">
        <div className="space-y-0.5">
          <h2 id="enquetes" className="text-base font-semibold">
            Enquetes
          </h2>
          <p className="text-sm text-muted-foreground">
            Pergunte à comunidade. O resultado sai em %, sem nomes.
          </p>
        </div>
        {enquetes.isPending ? (
          <Skeleton className="h-40 rounded-card" />
        ) : enquetes.data?.length ? (
          <PollsTable polls={enquetes.data} />
        ) : (
          <EmptyState
            icon={Vote}
            title="Nenhuma enquete ainda"
            description="A enquete vira um cartão de voto no mural."
            className="max-w-3xl"
          />
        )}
      </section>

      <ConfirmDialog
        open={cancelar !== null}
        onOpenChange={(o) => !o && setCancelar(null)}
        title={`Cancelar “${cancelar?.title ?? ''}”?`}
        description="O que já saiu continua no mural. Os próximos disparos não acontecem."
        confirmLabel="Cancelar comunicado"
        pending={cancela.isPending}
        onConfirm={() => cancelar && cancela.mutate(cancelar.id)}
      />
    </div>
  );
}
