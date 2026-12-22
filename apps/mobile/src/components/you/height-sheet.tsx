import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { Button, Drawer, DrawerScrollView, DrawerTitle, FormMessage } from '@/components/ui';
import { ValueStepper } from '@/components/progress/value-stepper';
import { DiscardGuard } from '@/components/ui/confirm-drawer';
import { Text } from '@/components/ui/text';
import { haptic } from '@/theme/haptics';

const START_CM = 170;
const invalidHint = `Entre ${HEIGHT_MIN_CM} e ${HEIGHT_MAX_CM} cm.`;

/** A folha "Estatura" de Você (prancha Al-V1): menos, o número, mais e Salvar. */
export function HeightSheet({
  open,
  onOpenChange,
  heightCm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  heightCm: number | null;
}) {
  const { bottom } = useSafeAreaInsets();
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
      haptic('success');
      close(false);
    },
  });

  return (
    <Drawer open={open} onOpenChange={close}>
      <DiscardGuard dirty={!save.isPending && input !== String(base)} />
      <DrawerScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 4,
          paddingBottom: bottom + 20,
          gap: 16,
        }}
      >
        <DrawerTitle>Estatura</DrawerTitle>
        <ValueStepper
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
          invalidHint={invalidHint}
        />
        {showError && (
          <Text accessibilityRole="alert" className="text-center text-sm text-danger">
            {invalidHint}
          </Text>
        )}
        <FormMessage>{save.error ? 'Não deu para salvar. Tente de novo.' : undefined}</FormMessage>
        <Button
          size="xl"
          className="w-full"
          disabled={value === null}
          loading={save.isPending}
          onPress={() => {
            if (value !== null && !save.isPending) save.mutate(value);
          }}
        >
          Salvar
        </Button>
      </DrawerScrollView>
    </Drawer>
  );
}
