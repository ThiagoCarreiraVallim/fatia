'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  formatDecimal,
  progressApi,
  weightDeltaSinceLabel,
  weightDraft,
  weightSheetBase,
  weightSheetSeries,
  weightSparkPath,
  WEIGHT_STEP_KG,
} from '@fatia/api-client';
import { DiscardGuard } from '@/components/ui/discard-guard';
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer';
import { ValueStepper } from '@/components/progress/value-stepper';
import { Icon } from '@/components/ui/icon';
import { hojeIso } from '@/lib/dias';
import { cn } from '@/lib/utils';

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Peso (prancha Al-H4-Peso): − e + de 0,1 kg em torno do último registro, a
 * diferença para a pesagem anterior e o traço de 30 dias que termina no valor
 * escolhido. Salvar no mesmo dia corrige o registro de hoje em vez de duplicar.
 */
export function WeightSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const today = hojeIso();
  const qc = useQueryClient();
  const progress = useQuery({
    queryKey: ['progress', 'weight', 30],
    queryFn: () => progressApi.weight(30),
    enabled: open,
  });
  const base = weightSheetBase(progress.data, today);
  const loggedToday = base.todayLogId !== null;
  const reference = base.reference;

  const [kg, setKg] = useState<string | null>(null);
  // Fechar descarta o ajuste: a próxima abertura parte do último registro.
  const close = (o: boolean) => {
    if (!o) setKg(null);
    onOpenChange(o);
  };
  const { input, value, dirty, shown, decimals } = weightDraft(kg, base.startKg);

  const save = useMutation({
    mutationFn: (weightKg: number) =>
      base.todayLogId
        ? progressApi.updateWeight(base.todayLogId, { weightKg })
        : progressApi.createWeight({ weightKg }),
    onSuccess: (_, savedKg) => {
      void qc.invalidateQueries({ queryKey: ['progress', 'weight'] });
      void qc.invalidateQueries({ queryKey: ['weight-logs'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast(`Peso salvo: ${weightDraft(null, savedKg).shown} kg`);
      close(false);
    },
    onError: () => toast('Não deu para salvar o peso. Tente de novo.'),
  });

  const delta = reference && value !== null ? round1(value - reference.weightKg) : null;
  const points = base.points;
  const path = weightSparkPath(
    value === null ? points : weightSheetSeries(points, value, loggedToday),
    300,
    60,
  );
  const disabled = save.isPending || progress.isLoading || value === null;

  return (
    <Drawer open={open} onOpenChange={close}>
      <DrawerContent className="gap-4 overflow-y-auto px-4 pb-8 pt-3 min-[390px]:px-6 [&>*]:shrink-0">
        <DiscardGuard dirty={!save.isPending && dirty} />
        <div className="flex items-center justify-between">
          <DrawerTitle className="font-display text-h2">Peso</DrawerTitle>
          <span className="inline-flex h-9 items-center gap-1.5 rounded-chip bg-card px-3.5 text-sm font-semibold text-muted-foreground">
            <Icon name="cal" size={16} />
            Hoje
          </span>
        </div>
        <DrawerDescription className="sr-only">
          Ajuste o peso de hoje de 0,1 em 0,1 kg e salve.
        </DrawerDescription>

        <div className="flex flex-col items-center gap-2">
          <ValueStepper
            id="today-weight"
            label="Peso (kg)"
            size="xl"
            unit="kg"
            value={input}
            onChange={setKg}
            step={WEIGHT_STEP_KG}
            decimals={decimals}
            base={base.startKg}
            invalid={value === null}
          />
          <div className="flex min-h-6 items-center justify-center">
            {value === null && (
              <span id="today-weight-error" role="alert" className="text-sm text-danger">
                Peso inválido
              </span>
            )}
            {delta !== null && reference && (
              <span
                className={cn(
                  'inline-flex min-h-[22px] items-center rounded-pill px-2.5 text-[11px] font-extrabold uppercase tracking-[0.04em]',
                  delta <= 0
                    ? 'bg-primary-soft text-primary'
                    : 'bg-[hsl(var(--warning)/0.14)] text-warning',
                )}
              >
                {weightDeltaSinceLabel(delta, reference.date, today)}
              </span>
            )}
          </div>
        </div>

        {points.length > 0 && (
          <div className="flex flex-col gap-2 rounded-card bg-muted px-[18px] py-4">
            <div className="flex items-center justify-between">
              <span className="text-b2">30 dias</span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {formatDecimal(points[0])} → {shown}
              </span>
            </div>
            <svg viewBox="0 0 300 60" width="100%" height="60" aria-hidden>
              <path
                d={path}
                fill="none"
                stroke="hsl(var(--primary))"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={100}
                className="anim-ring"
                style={{ strokeDasharray: 100 }}
              />
            </svg>
          </div>
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (value !== null) save.mutate(value);
          }}
          className="anim-press inline-flex min-h-[52px] w-full items-center justify-center rounded-field bg-primary text-[15px] font-bold text-primary-foreground disabled:opacity-50"
        >
          {value === null ? 'Salvar' : `Salvar ${shown} kg`}
        </button>
      </DrawerContent>
    </Drawer>
  );
}
