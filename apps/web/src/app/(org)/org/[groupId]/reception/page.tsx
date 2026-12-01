'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Maximize2, QrCode } from 'lucide-react';
import {
  ApiError,
  CHECKIN_REFRESH_SECONDS,
  checkinApi,
  groupCan,
  nthVisitLabel,
  orgApi,
  receptionHours,
  shortPanelDate,
  type PanelMember,
  type ReceptionView,
  type ReceptionVisit,
} from '@fatia/api-client';
import { useOrgGroup } from '@/components/org/org-shell';
import { orgKeys } from '@/components/community/query-keys';
import { InviteQr } from '@/components/org/invite-qr';
import { PanelPageHead, PanelStat } from '@/components/org/panel-bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** A recepção relê os números a cada 30 s: o balcão fica aberto o dia todo. */
const RECEPTION_REFRESH_MS = 30_000;
const SUGGESTIONS_MAX = 6;

const receptionKey = (groupId: string) => [...orgKeys.all(groupId), 'reception'] as const;
const qrKey = (groupId: string) => [...orgKeys.all(groupId), 'checkin-qr'] as const;

const num = (n: number) => n.toLocaleString('pt-BR');
const decimal = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

const RULES: [string, string][] = [
  ['Um QR novo a cada 30 s', 'cada QR vale só 30 s depois de aparecer'],
  ['1 visita por dia por pessoa, no fuso da comunidade', 'ler duas vezes não conta em dobro'],
];

/**
 * Segundos até o próximo QR. Conta a partir de cada QR novo, e não do relógio,
 * para o número não pular quando a resposta chega atrasada.
 */
function useRenewCountdown(updatedAt: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!updatedAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [updatedAt]);
  const elapsed = updatedAt ? Math.max(0, Math.floor((now - updatedAt) / 1000)) : 0;
  return Math.max(0, CHECKIN_REFRESH_SECONDS - elapsed);
}

/**
 * Tela cheia de verdade para o tablet do balcão: pede a Fullscreen API e, sem
 * ela (iPad no Safari, iframe), fica o overlay fixo por cima de tudo. Esc ou o
 * botão saem; sair da tela cheia pelo navegador também fecha o overlay.
 */
function useKiosk() {
  const [open, setOpen] = useState(false);
  const lock = useRef<{ release: () => Promise<void> } | null>(null);

  const close = () => {
    setOpen(false);
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  };

  const enter = () => {
    setOpen(true);
    const el = document.documentElement;
    if (typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen().catch(() => undefined);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onChange = () => {
      if (!document.fullscreenElement) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onChange);
    // O tablet não apaga a tela com o QR aberto, quando o navegador deixa.
    const wake = (
      navigator as Navigator & {
        wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> };
      }
    ).wakeLock;
    wake
      ?.request('screen')
      .then((l) => {
        lock.current = l;
      })
      .catch(() => undefined);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onChange);
      void lock.current?.release().catch(() => undefined);
      lock.current = null;
    };
  }, [open]);

  return { open, enter, close };
}

/**
 * Recepção e check-in (#390, Pn-20): o QR que renova a cada 30 s, as visitas
 * do dia e os pedidos para entrar. A recepção vê só nome, foto e hora (a API
 * não manda mais nada); "Agora na academia" é estimativa, nunca lista.
 */
export default function OrgReceptionPage() {
  const g = useOrgGroup();
  const pode = groupCan(g, 'checkin.manage');
  const aprova = groupCan(g, 'member.approve');
  const recusa = groupCan(g, 'member.remove');
  const qc = useQueryClient();
  const kiosk = useKiosk();

  const qr = useQuery({
    queryKey: qrKey(g.id),
    queryFn: () => checkinApi.qr(g.id),
    enabled: pode,
    staleTime: 0,
    refetchInterval: CHECKIN_REFRESH_SECONDS * 1000,
    refetchIntervalInBackground: true,
  });
  const recepcao = useQuery({
    queryKey: receptionKey(g.id),
    queryFn: () => checkinApi.reception(g.id),
    enabled: pode,
    refetchInterval: RECEPTION_REFRESH_MS,
  });
  const membros = useQuery({
    queryKey: orgKeys.members(g.id),
    queryFn: () => orgApi.members(g.id),
    enabled: pode,
  });
  const segundos = useRenewCountdown(qr.data ? qr.dataUpdatedAt : 0);

  const pedidos = (membros.data ?? []).filter((m) => m.status === 'INVITED' && m.role !== 'OWNER');
  const ativos = (membros.data ?? []).filter((m) => m.status === 'ACTIVE');

  const refreshMembers = () => {
    void qc.invalidateQueries({ queryKey: orgKeys.members(g.id) });
    void qc.invalidateQueries({ queryKey: orgKeys.panelCounts(g.id) });
  };
  const aprovar = useMutation({
    mutationFn: (m: PanelMember) => orgApi.approve(g.id, m.membershipId, 'MEMBER'),
    onSuccess: (_r, m) => {
      toast(`${m.name} aprovado · entra no app agora`);
      refreshMembers();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para aprovar agora.')),
  });
  const recusar = useMutation({
    mutationFn: (m: PanelMember) => orgApi.removeMember(g.id, m.membershipId),
    onSuccess: () => {
      toast('Pedido recusado');
      refreshMembers();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para recusar agora.')),
  });

  if (!pode) {
    return (
      <EmptyState
        icon={QrCode}
        title="A recepção é do dono, do admin e da recepção"
        description="Peça a quem é dono da comunidade para mudar o seu papel."
      />
    );
  }

  const r = recepcao.data;

  return (
    <div className="space-y-4">
      <PanelPageHead
        title="Recepção e check-in"
        subtitle="O aluno lê o QR no app e a visita fica registrada. A recepção vê nome, foto e horário, nunca dados de treino, corpo ou alimentação."
        action={
          <Button variant="outline" size="sm" onClick={kiosk.enter} disabled={!qr.data}>
            <Maximize2 aria-hidden className="h-4 w-4" /> Abrir em tela cheia
          </Button>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <section
            aria-label="QR da recepção"
            className="flex flex-col items-center gap-3 rounded-2xl border border-subtle bg-card p-5 text-center"
          >
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              QR da recepção
            </span>
            {qr.data ? (
              <InviteQr
                url={qr.data.url}
                size={260}
                label="QR de check-in"
                className="h-auto w-full max-w-[260px] rounded-3xl"
              />
            ) : qr.isError ? (
              <p role="alert" className="py-10 text-sm text-muted-foreground">
                {apiMessage(qr.error, 'Não deu para gerar o QR agora.')}
              </p>
            ) : (
              <Skeleton className="aspect-square w-full max-w-[260px] rounded-3xl" />
            )}
            <b className="text-[15px] tabular-nums" aria-live="off">
              {qr.data ? `Renova em ${segundos} s` : ' '}
            </b>
            <span className="text-[13px] text-muted-foreground">
              Um QR novo a cada 30 s: foto do QR não serve para fazer check-in de casa.
            </span>
          </section>

          <section className="space-y-2 rounded-2xl border border-subtle bg-card p-4">
            <b className="block text-[15px]">Regras do check-in</b>
            <ul aria-label="Regras do check-in" className="space-y-1">
              {RULES.map(([t, d]) => (
                <li key={t} className="flex min-h-12 items-start gap-3 py-1">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-text">
                    <Check aria-hidden className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <b className="block text-sm">{t}</b>
                    <span className="block text-[13px] text-muted-foreground">{d}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">Valem sempre; não há o que desligar.</p>
          </section>
        </div>

        <div className="min-w-0 space-y-4">
          {recepcao.isError && !r ? (
            <ErrorState
              message={apiMessage(recepcao.error, 'Não deu para carregar a recepção agora.')}
              onRetry={() => void recepcao.refetch()}
            />
          ) : !r ? (
            <Skeleton className="h-28 rounded-2xl bg-card" />
          ) : (
            <Indicators r={r} pending={membros.data ? pedidos.length : null} aprova={aprova} />
          )}

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <LastVisits groupId={g.id} r={r} members={ativos} />
            <div className="min-w-0 space-y-4">
              {r && <ByHour r={r} />}
              {aprova && pedidos.length > 0 && (
                <section
                  aria-labelledby="pedidos"
                  className="space-y-2.5 rounded-2xl border border-subtle bg-card p-4"
                >
                  <h2 id="pedidos" className="font-semibold">
                    Pedidos para entrar
                  </h2>
                  <ul className="space-y-2">
                    {pedidos.map((m) => (
                      <li key={m.membershipId} className="space-y-2 rounded-xl bg-muted p-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar name={m.name} url={null} />
                          <span className="min-w-0">
                            <b className="block truncate text-sm">{m.name}</b>
                            <span className="block text-[13px] text-muted-foreground">
                              {m.joinedAt
                                ? `pediu em ${shortPanelDate(m.joinedAt)}`
                                : 'pediu para entrar'}
                            </span>
                          </span>
                        </div>
                        <div className="flex gap-2">
                          {recusa && (
                            <Button
                              variant="secondary"
                              size="xs"
                              className="flex-1"
                              aria-label={`Recusar ${m.name}`}
                              disabled={recusar.isPending}
                              onClick={() => recusar.mutate(m)}
                            >
                              Recusar
                            </Button>
                          )}
                          <Button
                            size="xs"
                            className="flex-1"
                            aria-label={`Aprovar ${m.name}`}
                            disabled={aprovar.isPending}
                            onClick={() => aprovar.mutate(m)}
                          >
                            Aprovar
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>

      {kiosk.open && qr.data && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="QR de check-in em tela cheia"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 overflow-y-auto bg-background p-6 text-center"
        >
          <p className="font-display text-2xl font-bold sm:text-4xl">{g.name}</p>
          <div className="rounded-[28px] bg-white p-3">
            <InviteQr
              url={qr.data.url}
              size={560}
              label="QR de check-in"
              className="h-auto w-[min(72vmin,560px)]"
            />
          </div>
          <p className="text-xl font-bold tabular-nums sm:text-2xl">{`Renova em ${segundos} s`}</p>
          <p className="max-w-md text-sm text-muted-foreground sm:text-base">
            Abra o app Fatia e leia o QR para registrar a visita.
          </p>
          <Button variant="outline" onClick={kiosk.close}>
            Sair da tela cheia
          </Button>
        </div>
      )}
    </div>
  );
}

function Indicators({
  r,
  pending,
  aprova,
}: {
  r: ReceptionView;
  pending: number | null;
  aprova: boolean;
}) {
  const cards = [
    {
      label: 'Visitas hoje',
      value: num(r.today),
      sub: r.peakHour == null ? 'sem pico ainda' : `pico entre ${r.peakHour}h e ${r.peakHour + 1}h`,
    },
    {
      label: 'Agora na academia',
      value: `~${num(r.presentEstimate)}`,
      sub: 'estimado pelas últimas 2 h',
    },
    {
      label: 'Visitas no mês',
      value: num(r.month),
      sub:
        r.perActiveMember == null
          ? 'por membro ativo: —'
          : `${decimal(r.perActiveMember)} por membro ativo`,
    },
    {
      label: 'Pedidos para entrar',
      value: pending == null ? '—' : num(pending),
      sub: aprova ? 'a recepção pode aprovar' : 'quem aprova é a equipe',
    },
  ];
  return (
    <ul aria-label="Indicadores da recepção" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {cards.map((k) => (
        <li key={k.label} className="min-w-0">
          <PanelStat label={k.label} value={k.value} sub={k.sub} className="h-full" />
        </li>
      ))}
    </ul>
  );
}

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta
      <img src={url} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
    );
  }
  return (
    <span
      aria-hidden
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-3 text-xs font-bold"
    >
      {initials(name)}
    </span>
  );
}

function visitLine(v: ReceptionVisit): string | null {
  const parts = [
    v.nthInMonth > 1 ? nthVisitLabel(v.nthInMonth, { short: true }) : null,
    v.source === 'MANUAL'
      ? v.registeredBy
        ? `registrado à mão por ${v.registeredBy}`
        : 'registrado à mão'
      : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

/** "Últimas visitas" com o registro à mão: escolhe a pessoa entre os membros ativos. */
function LastVisits({
  groupId,
  r,
  members,
}: {
  groupId: string;
  r: ReceptionView | undefined;
  members: PanelMember[];
}) {
  const qc = useQueryClient();
  const [busca, setBusca] = useState('');
  const [escolhido, setEscolhido] = useState<PanelMember | null>(null);
  const [aberto, setAberto] = useState(false);

  const q = plain(busca.trim());
  const sugestoes =
    q && !escolhido
      ? members.filter((m) => plain(m.name).includes(q)).slice(0, SUGGESTIONS_MAX)
      : [];

  const registrar = useMutation({
    mutationFn: (m: PanelMember) => checkinApi.manual(groupId, m.membershipId),
    onSuccess: (res, m) => {
      toast(
        res.alreadyRegistered
          ? `${m.name} já tinha visita registrada hoje`
          : `Visita registrada · ${m.name} · ${nthVisitLabel(res.nthInMonth, { short: true })}`,
      );
      setBusca('');
      setEscolhido(null);
      void qc.invalidateQueries({ queryKey: receptionKey(groupId) });
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para registrar a visita agora.')),
  });

  const escolher = (m: PanelMember) => {
    setEscolhido(m);
    setBusca(m.name);
    setAberto(false);
  };

  return (
    <section
      aria-labelledby="ultimas"
      className="min-w-0 rounded-2xl border border-subtle bg-card p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 id="ultimas" className="font-semibold">
          Últimas visitas
        </h2>
        <span className="text-[13px] text-muted-foreground">só nome, foto e hora</span>
      </div>

      <form
        className="relative flex gap-2 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (escolhido) registrar.mutate(escolhido);
          else if (sugestoes[0]) escolher(sugestoes[0]);
        }}
      >
        <Input
          role="combobox"
          aria-label="Registrar visita à mão · buscar membro"
          aria-expanded={aberto && sugestoes.length > 0}
          aria-controls="recepcao-sugestoes"
          aria-autocomplete="list"
          autoComplete="off"
          placeholder="Registrar visita à mão · buscar membro"
          className="h-11 min-w-0 flex-1"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setEscolhido(null);
            setAberto(true);
          }}
          onFocus={() => setAberto(true)}
        />
        <Button
          type="submit"
          size="xs"
          className="h-11"
          disabled={!escolhido || registrar.isPending}
        >
          Registrar
        </Button>
        {aberto && sugestoes.length > 0 && (
          <ul
            id="recepcao-sugestoes"
            role="listbox"
            aria-label="Membros ativos"
            className="absolute inset-x-0 top-full z-20 -mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-lg"
          >
            {sugestoes.map((m) => (
              <li
                key={m.membershipId}
                role="option"
                aria-selected={false}
                tabIndex={-1}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-muted"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => escolher(m)}
              >
                {m.name}
              </li>
            ))}
          </ul>
        )}
      </form>

      {!r ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : r.last.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Ninguém registrou visita hoje ainda.
        </p>
      ) : (
        <ul aria-label="Últimas visitas">
          {r.last.map((v) => {
            const line = visitLine(v);
            return (
              <li
                key={v.visitId}
                className="flex min-h-[52px] items-center gap-3 border-b border-border py-1.5 last:border-0"
              >
                <Avatar name={v.name} url={v.avatarUrl} />
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm">{v.name}</b>
                  {line && <span className="block text-[13px] text-muted-foreground">{line}</span>}
                </span>
                {v.nthInMonth === 1 && (
                  <Badge variant="trial" className="shrink-0 whitespace-nowrap">
                    primeira visita
                  </Badge>
                )}
                <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                  {v.time}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** "Por hora · hoje": de 6h a 22h, o pico em destaque. */
function ByHour({ r }: { r: ReceptionView }) {
  const horas = receptionHours(r.byHour);
  const max = Math.max(1, ...horas.map((h) => h.count));
  const vazio = horas.every((h) => h.count === 0);
  return (
    <section
      aria-labelledby="por-hora"
      className="space-y-2.5 rounded-2xl border border-subtle bg-card p-4"
    >
      <h2 id="por-hora" className="font-semibold">
        Por hora · hoje
      </h2>
      {vazio ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Sem visitas hoje ainda.</p>
      ) : (
        <ul
          aria-label="Visitas por hora hoje"
          className="flex h-[120px] items-end gap-[3px] sm:gap-[5px]"
        >
          {horas.map((h, i) => (
            <li
              key={h.hour}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
            >
              <span className="sr-only">
                {`${h.label}: ${h.count} ${h.count === 1 ? 'visita' : 'visitas'}${h.peak ? ', pico' : ''}`}
              </span>
              <i
                aria-hidden
                data-peak={h.peak ? 'true' : undefined}
                className={cn('block w-full rounded-[5px]', h.peak ? 'bg-primary' : 'bg-surface-3')}
                style={{ height: `${Math.max(2, Math.round((h.count / max) * 100))}%` }}
              />
              <span
                aria-hidden
                className={cn(
                  'text-[10px] leading-none text-muted-foreground',
                  // No celular, uma hora sim, outra não: 17 rótulos não cabem.
                  i % 2 === 1 && 'max-sm:invisible',
                )}
              >
                {h.label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
