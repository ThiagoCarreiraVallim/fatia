'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import {
  ASSESSMENT_SECTIONS,
  ApiError,
  PERFORMER_LABEL,
  SECTION_HINT,
  SECTION_LABEL,
  type AssessmentPerformer,
  type AssessmentSection,
  type PanelMember,
  teamAssessmentsApi,
} from '@fatia/api-client';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const REPEATS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Uma vez' },
  { value: 30, label: '30 dias' },
  { value: 60, label: '60 dias' },
  { value: 90, label: '90 dias' },
];
/** Chips de pessoa antes de pedir a busca. */
const CHIPS_WITHOUT_SEARCH = 8;

const inDays = (n: number) => {
  const d = new Date(Date.now() + n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? n;

const segBtn = (on: boolean) =>
  cn(
    'flex min-h-9 flex-1 items-center justify-center rounded-[8px] px-2 text-[13px] font-semibold',
    on ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
  );

/**
 * "Pedir avaliação" (Pn-17, Pn-17c, #383): para quem, o que medir, métrica
 * própria (nome e unidade), prazo, repetição e quem faz. Nenhuma medida passa
 * por aqui: o pedido é da equipe, o resultado é da pessoa.
 */
export function AssessmentRequestForm({
  groupId,
  members,
  preselected = [],
  onDone,
  onCancel,
}: {
  groupId: string;
  members: PanelMember[];
  preselected?: string[];
  onDone: () => void;
  onCancel?: () => void;
}) {
  const qc = useQueryClient();
  const people = useMemo(
    () =>
      members
        // Só quem compartilha algo com quem pede: sem vínculo, o pedido inteiro cairia.
        .filter(
          (m) =>
            m.role === 'MEMBER' && m.status === 'ACTIVE' && (m.scopesGrantedToMe?.length ?? 0) > 0,
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [members],
  );
  const [who, setWho] = useState<Set<string>>(new Set(preselected));
  const [filter, setFilter] = useState('');
  const [sections, setSections] = useState<Set<AssessmentSection>>(
    new Set(['WEIGHT_HEIGHT', 'CIRCUMFERENCES']),
  );
  const [metrics, setMetrics] = useState<Array<{ name: string; unit: string }>>([]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: '', unit: 'cm' });
  const [dueOn, setDueOn] = useState(inDays(7));
  const [repeat, setRepeat] = useState<number | null>(30);
  const [performer, setPerformer] = useState<AssessmentPerformer>('MEMBER');

  const send = useMutation({
    mutationFn: () =>
      teamAssessmentsApi.createRequests(groupId, {
        membershipIds: [...who],
        sections: [...sections],
        customMetrics: metrics.length ? metrics : undefined,
        dueOn,
        repeatEveryDays: repeat ?? undefined,
        performer,
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['community', 'org', groupId] });
      onDone();
    },
  });

  const toggle = <T,>(set: Set<T>, v: T, apply: (s: Set<T>) => void) => {
    const next = new Set(set);
    if (next.has(v)) next.delete(v);
    else next.add(v);
    apply(next);
  };
  const addMetric = () => {
    const name = draft.name.trim();
    const unit = draft.unit.trim();
    if (!name || !unit || metrics.length >= 5) return;
    setMetrics((m) => [...m, { name, unit }]);
    setDraft({ name: '', unit: 'cm' });
    setAdding(false);
  };
  const search = people.length > CHIPS_WITHOUT_SEARCH;
  const shown = people.filter((p) => p.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const nothing = sections.size === 0 && metrics.length === 0;
  const chosen = people.filter((p) => who.has(p.membershipId));
  const error =
    send.error instanceof ApiError
      ? send.error.isNotFound
        ? 'Alguém da lista saiu da comunidade ou não compartilha nada com você. Tire e tente de novo.'
        : send.error.message
      : send.error
        ? 'Não deu para pedir. Tente de novo.'
        : null;

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (who.size && !nothing) send.mutate();
      }}
    >
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <fieldset className="space-y-2">
          <legend className="mb-2 text-[13px] text-muted-foreground">Para</legend>
          {search && (
            <Input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Buscar pessoa"
              aria-label="Buscar pessoa"
            />
          )}
          <div className="flex flex-wrap gap-1.5">
            {shown.map((p) => {
              const on = who.has(p.membershipId);
              return (
                <button
                  key={p.membershipId}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={p.name}
                  onClick={() => toggle(who, p.membershipId, setWho)}
                  className={cn(
                    'min-h-9 rounded-lg border px-3 text-[13px] font-semibold',
                    on
                      ? 'border-[hsl(var(--primary)/0.7)] bg-[hsl(var(--primary)/0.1)] text-primary'
                      : 'border-border text-foreground hover:bg-muted',
                  )}
                >
                  {firstName(p.name)}
                </button>
              );
            })}
            {people.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setWho(
                    who.size === people.length
                      ? new Set()
                      : new Set(people.map((p) => p.membershipId)),
                  )
                }
                className="min-h-9 rounded-lg border border-border px-3 text-[13px] font-semibold hover:bg-muted"
              >
                {who.size === people.length
                  ? 'Tirar todos'
                  : `Todos que eu acompanho (${people.length})`}
              </button>
            )}
          </div>
          {shown.length === 0 && <p className="text-sm text-muted-foreground">Ninguém.</p>}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-[13px] text-muted-foreground">O que medir</legend>
          <div className="divide-y divide-subtle rounded-xl border border-subtle">
            {ASSESSMENT_SECTIONS.map((s) => (
              <label key={s} className="flex min-h-11 items-center gap-3 px-3 text-sm">
                <input
                  type="checkbox"
                  checked={sections.has(s)}
                  onChange={() => toggle(sections, s, setSections)}
                  className="h-4 w-4 accent-[hsl(var(--primary))]"
                />
                <span className="flex-1">{SECTION_LABEL[s]}</span>
                <span className="text-xs text-muted-foreground">{SECTION_HINT[s]}</span>
              </label>
            ))}
            {metrics.map((m, i) => (
              <div key={`${m.name}-${i}`} className="flex min-h-11 items-center gap-3 px-3 text-sm">
                <input
                  type="checkbox"
                  checked
                  aria-label={`Tirar ${m.name}`}
                  onChange={() => setMetrics((all) => all.filter((_, j) => j !== i))}
                  className="h-4 w-4 accent-[hsl(var(--primary))]"
                />
                <span className="flex-1">{`${m.name} (${m.unit})`}</span>
                <span className="rounded-md border border-[hsl(var(--warning)/0.6)] px-1.5 text-xs text-warning">
                  métrica própria
                </span>
              </div>
            ))}
            <div className="space-y-2 p-3">
              {adding ? (
                <div className="flex items-center gap-2">
                  <Input
                    autoFocus
                    value={draft.name}
                    maxLength={60}
                    aria-label="Nome da métrica"
                    onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addMetric();
                      }
                    }}
                    placeholder="Ex.: Circunferência do tórax"
                    className="flex-1"
                  />
                  <Input
                    value={draft.unit}
                    maxLength={15}
                    aria-label="Unidade"
                    onChange={(e) => setDraft((d) => ({ ...d, unit: e.target.value }))}
                    className="w-16 text-center"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={addMetric}
                    disabled={!draft.name.trim() || !draft.unit.trim()}
                  >
                    Adicionar
                  </Button>
                  <button
                    type="button"
                    aria-label="Fechar"
                    onClick={() => setAdding(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted"
                  >
                    <X size={14} aria-hidden />
                  </button>
                </div>
              ) : (
                metrics.length < 5 && (
                  <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-primary"
                  >
                    <Plus size={14} aria-hidden /> Métrica própria
                  </button>
                )
              )}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Métricas próprias aparecem para o aluno em “Pedidas por você”.
          </p>
        </fieldset>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] text-muted-foreground">Prazo</span>
            <Input
              type="date"
              value={dueOn}
              min={inDays(0)}
              onChange={(e) => setDueOn(e.target.value)}
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <span id="repetir" className="text-[13px] text-muted-foreground">
              Repetir
            </span>
            <div
              role="radiogroup"
              aria-labelledby="repetir"
              className="flex gap-0.5 rounded-[10px] bg-card p-[3px] shadow-[inset_0_0_0_1px_hsl(var(--border))]"
            >
              {REPEATS.map((r) => (
                <button
                  key={r.label}
                  type="button"
                  role="radio"
                  aria-checked={repeat === r.value}
                  onClick={() => setRepeat(r.value)}
                  className={segBtn(repeat === r.value)}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span id="quem-faz" className="text-[13px] text-muted-foreground">
            Quem faz
          </span>
          <div
            role="radiogroup"
            aria-labelledby="quem-faz"
            className="flex gap-0.5 rounded-[10px] bg-card p-[3px] shadow-[inset_0_0_0_1px_hsl(var(--border))]"
          >
            {(['TEAM', 'MEMBER'] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={performer === p}
                onClick={() => setPerformer(p)}
                className={segBtn(performer === p)}
              >
                {PERFORMER_LABEL[p]}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Chega em Para você, com o prazo. Se a pessoa fizer sozinha, aparece aqui como feita por
            ela. O resultado só aparece para quem ela compartilha Corpo.
          </p>
        </div>
        {error && <Banner tone="danger" title={error} />}
      </div>

      <div className="flex justify-end gap-2 border-t border-subtle p-4">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={send.isPending || who.size === 0 || nothing}>
          {send.isPending
            ? 'Pedindo...'
            : chosen.length === 1
              ? `Pedir para ${firstName(chosen[0]!.name)}`
              : chosen.length > 1
                ? `Pedir para ${chosen.length} pessoas`
                : 'Pedir avaliação'}
        </Button>
      </div>
    </form>
  );
}
