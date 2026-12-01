'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  invalidateSessionLists,
  distanceToMeters,
  distanceUnitLabel,
  getRpeInfo,
  loadFieldValue,
  loadToKg,
  loadUnitLabel,
  metersToDistance,
  parseClock,
  workoutApi,
  type SessionSet,
} from '@fatia/api-client';
import { useUnitPrefs } from '@/components/you/use-unit-prefs';
import { formatClock, formatNumber, parseDecimalInput } from './format';
import { RpeBadge } from './rpe-badge';

export function SetRow({
  set,
  index,
  isCardio,
  sessionId,
  showDelete,
}: {
  set: SessionSet;
  index: number;
  isCardio: boolean;
  sessionId?: string;
  showDelete: boolean;
}) {
  const editable = !!sessionId;
  const qc = useQueryClient();
  // Campos na unidade da pessoa (#387); o que vai para a API volta a kg e metros.
  const units = useUnitPrefs();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const update = useMutation({
    mutationFn: (body: Parameters<typeof workoutApi.updateSet>[2]) => {
      if (!sessionId) throw new Error('Comece o treino antes de registrar a série.');
      return workoutApi.updateSet(sessionId, set.id, body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workout', 'active'] });
      qc.invalidateQueries({ queryKey: ['workout', 'session', sessionId] });
      invalidateSessionLists(qc);
    },
  });

  const remove = useMutation({
    mutationFn: () => {
      if (!sessionId) throw new Error('Comece o treino antes de registrar a série.');
      return workoutApi.deleteSet(sessionId, set.id);
    },
    onSuccess: () => {
      setConfirmOpen(false);
      qc.invalidateQueries({ queryKey: ['workout', 'active'] });
      qc.invalidateQueries({ queryKey: ['workout', 'session', sessionId] });
      invalidateSessionLists(qc);
    },
  });

  // Rótulo de cada campo para o leitor de tela: a linha não tem cabeçalho próprio.
  const label = (field: string) => `Série ${index + 1}: ${field}`;

  const gridCols = showDelete
    ? 'grid-cols-[36px_1fr_1fr_1fr_32px]'
    : 'grid-cols-[40px_1fr_1fr_1fr]';

  return (
    <div className={`grid ${gridCols} items-center gap-2 text-sm`}>
      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-sm font-bold text-foreground">
        {index + 1}
      </div>
      {isCardio ? (
        <>
          <DurationCell
            label={label('duração')}
            seconds={set.durationSeconds}
            editable={editable}
            onChange={(seconds) => update.mutate({ durationSeconds: seconds })}
          />
          <NumberCell
            label={label(`distância em ${distanceUnitLabel(units.distanceUnit)}`)}
            value={
              set.distanceMeters == null
                ? null
                : metersToDistance(set.distanceMeters, units.distanceUnit)
            }
            editable={editable}
            suffix={units.distanceUnit === 'M' ? 'm' : ` ${distanceUnitLabel(units.distanceUnit)}`}
            onChange={(d) =>
              update.mutate({
                distanceMeters: d == null ? d : distanceToMeters(d, units.distanceUnit),
              })
            }
          />
          <NumberCell
            label={label('frequência cardíaca média')}
            value={set.avgHeartRate}
            editable={editable}
            onChange={(avgHeartRate) => update.mutate({ avgHeartRate })}
          />
        </>
      ) : (
        <>
          <NumberCell
            label={label('repetições')}
            value={set.reps}
            editable={editable}
            onChange={(reps) => update.mutate({ reps })}
          />
          <NumberCell
            label={label(`carga em ${loadUnitLabel(units.loadUnit)}`)}
            value={set.weightKg == null ? null : loadFieldValue(set.weightKg, units.loadUnit)}
            editable={editable}
            step="0.5"
            onChange={(w) =>
              update.mutate({ weightKg: w == null ? w : loadToKg(w, units.loadUnit) })
            }
          />
          <RpeCell
            label={label('esforço (RPE)')}
            value={set.rpe}
            editable={editable}
            onChange={(rpe) => update.mutate({ rpe })}
          />
        </>
      )}
      {showDelete && (
        <button
          type="button"
          // Pergunta antes, como no app: a lixeira fica ao lado do campo que o
          // polegar acabou de digitar, e a API não tem desfazer.
          onClick={() => setConfirmOpen(true)}
          disabled={remove.isPending}
          className="alvo-toque flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:text-danger disabled:opacity-50"
          aria-label={`Excluir série ${index + 1}`}
        >
          <Trash2 size={14} />
        </button>
      )}
      {showDelete && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={`Excluir série ${index + 1}?`}
          description="A série sai do treino e do volume da sessão."
          confirmLabel="Excluir"
          pendingLabel="Excluindo..."
          pending={remove.isPending}
          onConfirm={() => remove.mutate()}
        />
      )}
    </div>
  );
}

/**
 * Rascunho local de uma célula, reespelhado quando a prop comprometida muda.
 *
 * As três células abaixo faziam isto com `useEffect(() => setLocal(...), [value])`,
 * o que pinta um quadro com o valor velho antes de corrigir e é o que o
 * `react-hooks/set-state-in-effect` acusa (#187). O ajuste durante o render faz o
 * React reprocessar o componente antes de pintar, e a comparação é exatamente a
 * mesma que estava no array de dependências — mesmos momentos de reset, um quadro
 * a menos. Não há passagem de montagem porque o `useState` já inicializa com
 * `format(value)`: no efeito, a rodada de montagem era um no-op.
 *
 * `format` precisa ser pura — roda no render.
 */
function useMirroredDraft<T>(value: T, format: (value: T) => string) {
  const [draft, setDraft] = useState(() => format(value));
  const [previous, setPrevious] = useState(value);
  if (!Object.is(value, previous)) {
    setPrevious(value);
    setDraft(format(value));
  }
  return [draft, setDraft] as const;
}

// Vírgula decimal, como no app: "82,5" é como a pessoa escreve a carga.
const asText = (n: number | null): string => (n != null ? formatNumber(n) : '');

/** Segundos em `m:ss`. No escopo do módulo para poder ser passada ao hook acima. */
const asClockText = (seconds: number | null): string =>
  seconds != null ? formatClock(seconds) : '';

function NumberCell({
  label,
  value,
  editable,
  step,
  max,
  suffix,
  onChange,
}: {
  value: number | null;
  editable: boolean;
  step?: string;
  max?: number;
  suffix?: string;
  onChange: (n: number | undefined) => void;
  label: string;
}) {
  const [local, setLocal] = useMirroredDraft(value, asText);

  if (!editable) {
    return (
      <div className="text-foreground tabular-nums">
        {value != null ? `${formatNumber(value)}${suffix ?? ''}` : '—'}
      </div>
    );
  }

  function commit() {
    if (local.trim() === '') {
      if (value != null) onChange(undefined);
      return;
    }
    const n = parseDecimalInput(local);
    if (n == null || (max != null && n > max)) {
      setLocal(asText(value));
      return;
    }
    if (n !== value) onChange(n);
  }

  return (
    <Input
      aria-label={label}
      value={local}
      inputMode="decimal"
      step={step}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      placeholder="—"
      className="h-9 border-border bg-subtle px-2 text-center text-sm font-bold tabular-nums backdrop-blur-sm focus-visible:border-primary/40 focus-visible:bg-muted"
    />
  );
}

function RpeCell({
  label,
  value,
  editable,
  onChange,
}: {
  label: string;
  value: number | null;
  editable: boolean;
  onChange: (n: number | undefined) => void;
}) {
  const [local, setLocal] = useMirroredDraft(value, asText);

  if (!editable) {
    return (
      <div>
        <RpeBadge value={value} />
      </div>
    );
  }

  function commit() {
    if (local.trim() === '') {
      if (value != null) onChange(undefined);
      return;
    }
    const n = parseDecimalInput(local);
    if (n == null || n < 0 || n > 10) {
      setLocal(asText(value));
      return;
    }
    if (n !== value) onChange(n);
  }

  const info = getRpeInfo(value);

  return (
    <div className="relative">
      <Input
        aria-label={label}
        value={local}
        inputMode="decimal"
        step="0.5"
        onChange={(e) => setLocal(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        placeholder="—"
        className="h-9 border-border bg-subtle px-2 pl-7 text-center text-sm font-bold tabular-nums backdrop-blur-sm focus-visible:border-primary/40 focus-visible:bg-muted"
      />
      {info && (
        <span
          aria-hidden
          className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-sm leading-none"
        >
          {info.emoji}
        </span>
      )}
    </div>
  );
}

function DurationCell({
  label,
  seconds,
  editable,
  onChange,
}: {
  label: string;
  seconds: number | null;
  editable: boolean;
  onChange: (n: number | undefined) => void;
}) {
  const [local, setLocal] = useMirroredDraft(seconds, asClockText);

  if (!editable) {
    return <div className="text-foreground tabular-nums">{asClockText(seconds) || '—'}</div>;
  }

  function commit() {
    if (local.trim() === '') {
      if (seconds != null) onChange(undefined);
      return;
    }
    // A mesma leitura do card de cardio e do app: aceita `h:mm:ss`, e não só
    // `m:ss` — uma corrida de 1h10 não cabia na linha da série.
    const total = parseClock(local);
    if (total == null) {
      setLocal(asClockText(seconds));
      return;
    }
    if (total !== seconds) onChange(total);
  }

  return (
    <Input
      aria-label={label}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      placeholder="m:ss"
      className="h-9 border-border bg-subtle px-2 text-center text-sm font-bold tabular-nums backdrop-blur-sm focus-visible:border-primary/40 focus-visible:bg-muted"
    />
  );
}
