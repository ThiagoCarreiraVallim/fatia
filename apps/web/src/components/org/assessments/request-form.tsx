'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import {
  ASSESSMENT_SECTIONS,
  ApiError,
  PERFORMER_LABEL,
  SECTION_LABEL,
  teamAssessmentsApi,
  type AssessmentPerformer,
  type AssessmentSection,
  type PanelMember,
} from '@fatia/api-client';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const REPEATS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Única' },
  { value: 30, label: 'A cada 30 dias' },
  { value: 60, label: 'A cada 60 dias' },
  { value: 90, label: 'A cada 90 dias' },
];

const inDays = (n: number) => {
  const d = new Date(Date.now() + n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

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
}: {
  groupId: string;
  members: PanelMember[];
  preselected?: string[];
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const people = useMemo(
    () =>
      members
        .filter((m) => m.role === 'MEMBER' && m.status === 'ACTIVE')
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [members],
  );
  const [who, setWho] = useState<Set<string>>(new Set(preselected));
  const [filter, setFilter] = useState('');
  const [sections, setSections] = useState<Set<AssessmentSection>>(
    new Set(['WEIGHT_HEIGHT', 'CIRCUMFERENCES']),
  );
  const [metrics, setMetrics] = useState<Array<{ name: string; unit: string }>>([]);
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
  };
  const shown = people.filter((p) => p.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const nothing = sections.size === 0 && metrics.length === 0;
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
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (who.size && !nothing) send.mutate();
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold">{`Para quem · ${who.size}`}</legend>
        <Input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Buscar pessoa"
          aria-label="Buscar pessoa"
        />
        <div className="max-h-48 overflow-y-auto rounded-xl border border-subtle">
          {shown.map((p) => (
            <label
              key={p.membershipId}
              className="flex min-h-11 items-center gap-2 border-b border-subtle px-3 text-sm last:border-0"
            >
              <input
                type="checkbox"
                checked={who.has(p.membershipId)}
                onChange={() => toggle(who, p.membershipId, setWho)}
                className="h-4 w-4 accent-[hsl(var(--primary))]"
              />
              {p.name}
            </label>
          ))}
          {shown.length === 0 && <p className="p-3 text-sm text-muted-foreground">Ninguém.</p>}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold">O que medir</legend>
        <div className="flex flex-wrap gap-2">
          {ASSESSMENT_SECTIONS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={sections.has(s)}
              onClick={() => toggle(sections, s, setSections)}
              className={cn(
                'min-h-9 rounded-chip px-3 text-[13px] font-semibold',
                sections.has(s)
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              {SECTION_LABEL[s]}
            </button>
          ))}
        </div>
        {metrics.map((m, i) => (
          <div
            key={`${m.name}-${i}`}
            className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-sm"
          >
            <span>{`${m.name} (${m.unit})`}</span>
            <button
              type="button"
              aria-label={`Tirar ${m.name}`}
              onClick={() => setMetrics((all) => all.filter((_, j) => j !== i))}
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-surface-3"
            >
              <X size={14} aria-hidden />
            </button>
          </div>
        ))}
        {metrics.length < 5 && (
          <div className="flex items-end gap-2">
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-xs text-muted-foreground">Métrica própria</span>
              <Input
                value={draft.name}
                maxLength={60}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                placeholder="Ex.: Circunferência do tórax"
              />
            </label>
            <label className="flex w-20 flex-col gap-1">
              <span className="text-xs text-muted-foreground">Unidade</span>
              <Input
                value={draft.unit}
                maxLength={15}
                onChange={(e) => setDraft((d) => ({ ...d, unit: e.target.value }))}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Adicionar métrica"
              onClick={addMetric}
              disabled={!draft.name.trim() || !draft.unit.trim()}
            >
              <Plus size={16} aria-hidden />
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          A pessoa vê a métrica própria em “Pedidas por você”.
        </p>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold">Prazo</span>
          <Input
            type="date"
            value={dueOn}
            min={inDays(0)}
            onChange={(e) => setDueOn(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold">Repetir</span>
          <select
            value={repeat ?? ''}
            onChange={(e) => setRepeat(e.target.value ? Number(e.target.value) : null)}
            className="h-10 rounded-md border border-input bg-transparent px-2 text-sm"
          >
            {REPEATS.map((r) => (
              <option key={r.label} value={r.value ?? ''}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold">Quem faz</legend>
        {(['MEMBER', 'TEAM'] as const).map((p) => (
          <label key={p} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="radio"
              name="performer"
              checked={performer === p}
              onChange={() => setPerformer(p)}
              className="h-4 w-4 accent-[hsl(var(--primary))]"
            />
            {PERFORMER_LABEL[p]}
            <span className="text-xs text-muted-foreground">
              {p === 'MEMBER'
                ? '· ela preenche e envia'
                : '· você registra com ela, e ela confirma no app'}
            </span>
          </label>
        ))}
      </fieldset>

      <p className="text-xs text-muted-foreground">
        O resultado só aparece para quem a pessoa compartilha Corpo. O pedido e o prazo, a equipe
        sempre vê.
      </p>
      {error && <Banner tone="danger" title={error} />}
      <Button type="submit" disabled={send.isPending || who.size === 0 || nothing}>
        {send.isPending
          ? 'Pedindo...'
          : who.size > 1
            ? `Pedir para ${who.size} pessoas`
            : 'Pedir avaliação'}
      </Button>
    </form>
  );
}
