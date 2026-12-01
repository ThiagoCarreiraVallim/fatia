'use client';

import { useId } from 'react';
import type { AnswerValue, SnapshotQuestion } from '@fatia/api-client';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

// A cor da comunidade (`--brand`), como as pranchas Al-S7; na folha do fim do
// treino (Al-T5b), o verde do treino.
const pick = (on: boolean, compact?: boolean) =>
  cn(
    'anim-press flex items-center justify-center px-3 font-bold transition-colors duration-fast',
    compact ? 'min-h-11 rounded-2xl text-sm' : 'min-h-16 rounded-[20px] text-lg',
    on
      ? compact
        ? 'bg-primary text-primary-foreground'
        : 'bg-brand text-brand-foreground'
      : 'bg-muted text-foreground hover:bg-accent',
  );

/**
 * Uma pergunta do questionário (#391, Al-S7 e Al-T5b), em qualquer tipo:
 * escala de 1 a 5, sim/não, escolha, número e texto. Tocar de novo na opção
 * marcada desmarca (a opcional pode ficar em branco).
 */
export function QuestionField({
  question,
  value,
  onChange,
  compact,
}: {
  question: SnapshotQuestion;
  value: AnswerValue | undefined;
  onChange: (v: AnswerValue | undefined) => void;
  /** Na folha do fim do treino: o texto da pergunta menor. */
  compact?: boolean;
}) {
  const id = useId();
  const label = (
    <span
      id={id}
      className={cn(
        'block text-foreground',
        compact ? 'text-sm font-bold' : 'font-display text-[28px] font-bold leading-tight',
      )}
    >
      {question.text}
      {compact && !question.required && (
        <span className="ml-2 text-xs font-normal text-muted-foreground">opcional</span>
      )}
    </span>
  );

  if (question.type === 'SCALE') {
    return (
      <div className="space-y-3">
        {label}
        <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={
                n === 1 && question.minLabel
                  ? `1, ${question.minLabel}`
                  : n === 5 && question.maxLabel
                    ? `5, ${question.maxLabel}`
                    : String(n)
              }
              onClick={() => onChange(value === n ? undefined : n)}
              className={pick(value === n, compact)}
            >
              {n}
            </button>
          ))}
        </div>
        {(question.minLabel || question.maxLabel) && (
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{question.minLabel}</span>
            <span>{question.maxLabel}</span>
          </div>
        )}
      </div>
    );
  }

  if (question.type === 'YES_NO') {
    return (
      <div className="space-y-3">
        {label}
        <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-2 gap-2">
          {[
            { l: 'Não', v: false },
            { l: 'Sim', v: true },
          ].map((o) => (
            <button
              key={o.l}
              type="button"
              role="radio"
              aria-checked={value === o.v}
              onClick={() => onChange(value === o.v ? undefined : o.v)}
              className={pick(value === o.v, compact)}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (question.type === 'CHOICE') {
    return (
      <div className="space-y-3">
        {label}
        <div role="radiogroup" aria-labelledby={id} className="flex flex-col gap-2">
          {question.options.map((o) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={value === o}
              onClick={() => onChange(value === o ? undefined : o)}
              className={cn(pick(value === o, compact), 'justify-start text-left text-base')}
            >
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (question.type === 'NUMBER') {
    return (
      <label className="block space-y-3">
        {label}
        <span className="flex items-center gap-2">
          <Input
            type="number"
            inputMode="decimal"
            aria-labelledby={id}
            value={typeof value === 'number' ? String(value) : ''}
            onChange={(e) => {
              const t = e.target.value.replace(',', '.');
              const n = Number(t);
              onChange(t === '' || !Number.isFinite(n) ? undefined : n);
            }}
            className="h-12 max-w-40 text-lg"
          />
          {question.unit && <span className="text-sm text-muted-foreground">{question.unit}</span>}
        </span>
      </label>
    );
  }

  return (
    <label className="block space-y-3">
      {label}
      <Textarea
        aria-labelledby={id}
        value={typeof value === 'string' ? value : ''}
        maxLength={1000}
        rows={compact ? 2 : 4}
        onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
        placeholder="Escreva aqui"
      />
    </label>
  );
}
