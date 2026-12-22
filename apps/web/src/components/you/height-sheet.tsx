'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  HEIGHT_MAX_CM,
  HEIGHT_MIN_CM,
  heightInputHasError,
  parseHeightCm,
  stepHeight,
  usersApi,
} from '@fatia/api-client';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { ValueStepper } from '@/components/progress/value-stepper';
import { DiscardGuard } from '@/components/ui/discard-guard';

/** Sem estatura salva, o contador parte daqui. */
const START_CM = 170;
const invalidHint = `Entre ${HEIGHT_MIN_CM} e ${HEIGHT_MAX_CM} cm.`;

/**
 * A folha "Estatura" de Você (prancha Al-V1): menos, o número grande, mais e
 * Salvar. De 1 em 1 cm, entre 100 e 250.
 */
export function HeightSheet({
  open,
  onOpenChange,
  heightCm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  heightCm: number | null;
}) {
  const base = Math.round(heightCm ?? START_CM);
  const [draft, setDraft] = useState<string | null>(null);
  const input = draft ?? String(base);
  const [editing, setEditing] = useState(false);
  const value = parseHeightCm(input);
  const showError = heightInputHasError(input, editing);
  function close(next: boolean) {
    if (!next) {
      setDraft(null);
      setEditing(false);
    }
    onOpenChange(next);
  }

  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (heightCm: number) => usersApi.updateMe({ heightCm }),
    onSuccess: (me) => {
      qc.setQueryData(['users', 'me'], me);
      close(false);
    },
  });

  return (
    <Drawer open={open} onOpenChange={close}>
      <DrawerContent className="gap-4 overflow-y-auto px-5 pb-6 [&>*]:shrink-0">
        <DrawerHeader className="px-0">
          <DrawerTitle className="font-display text-xl font-bold">Estatura</DrawerTitle>
        </DrawerHeader>
        <DiscardGuard dirty={!save.isPending && input !== String(base)} />
        <ValueStepper
          id="height-cm"
          label="Estatura (cm)"
          unit="cm"
          size="xl"
          value={input}
          base={base}
          step={1}
          decimals={0}
          onChange={setDraft}
          adjust={stepHeight}
          invalid={value === null}
          showError={showError}
          onFocusChange={setEditing}
        />
        {showError && (
          <p id="height-cm-error" role="alert" className="text-center text-sm text-danger">
            {invalidHint}
          </p>
        )}
        {save.error && (
          <p role="alert" className="mb-2 text-sm text-danger">
            Não deu para salvar. Tente de novo.
          </p>
        )}
        <Button
          size="xl"
          full
          disabled={save.isPending || value === null}
          onClick={() => {
            if (value !== null) save.mutate(value);
          }}
        >
          {save.isPending ? 'Salvando…' : 'Salvar'}
        </Button>
      </DrawerContent>
    </Drawer>
  );
}
