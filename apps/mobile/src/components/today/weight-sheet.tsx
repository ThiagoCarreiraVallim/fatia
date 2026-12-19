import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { hojeIso } from '@/components/nutrition/helpers';
import { Drawer, DrawerScrollView } from '@/components/ui/drawer';
import { ValueStepper } from '@/components/progress/value-stepper';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { haptic } from '@/theme/haptics';
import { DiscardGuard } from '@/components/ui/confirm-drawer';
import { colors } from '@/theme/colors';
import { dsEase } from '@/theme/motion';
import { TABULAR } from './parts';
import { polylineLength } from './spark';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const round1 = (n: number) => Math.round(n * 10) / 10;
const SPARK_W = 300;
const SPARK_H = 60;

/** O traço de 30 dias se desenha da esquerda para a direita (1,4 s). */
function Spark({ d }: { d: string }) {
  const length = polylineLength(d);
  const drawn = useSharedValue(0);
  useEffect(() => {
    drawn.value = 0;
    drawn.value = withTiming(1, {
      duration: 1400,
      easing: dsEase,
      reduceMotion: ReduceMotion.System,
    });
  }, [drawn]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - drawn.value) }));
  return (
    <Svg width="100%" height={SPARK_H} viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}>
      <AnimatedPath
        d={d}
        fill="none"
        stroke={colors.primary}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={length}
        animatedProps={props}
      />
    </Svg>
  );
}

/**
 * Peso (prancha Al-H4-Peso), espelho de
 * `apps/web/src/components/today/weight-sheet.tsx`: − e + de 0,1 kg em torno do
 * último registro, a diferença para a pesagem anterior e o traço de 30 dias.
 * Salvar no mesmo dia corrige o registro de hoje em vez de duplicar.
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
  const toast = useToast();
  const progress = useQuery({
    queryKey: ['progress', 'weight', 30],
    queryFn: () => progressApi.weight(30),
    enabled: open,
  });
  const base = weightSheetBase(progress.data, today);
  const loggedToday = base.todayLogId !== null;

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
      haptic('success');
      toast.show({ message: `Peso salvo: ${weightDraft(null, savedKg).shown} kg` });
      close(false);
    },
    onError: () => toast.show({ message: 'Não deu para salvar o peso. Tente de novo.' }),
  });

  const reference = base.reference;
  const delta = reference && value !== null ? round1(value - reference.weightKg) : null;
  const disabled = save.isPending || progress.isLoading || value === null;
  const path = weightSparkPath(
    value === null ? base.points : weightSheetSeries(base.points, value, loggedToday),
    SPARK_W,
    SPARK_H,
  );
  const ok = delta !== null && delta <= 0;

  return (
    <Drawer open={open} onOpenChange={close}>
      <DiscardGuard dirty={!save.isPending && dirty} />
      <DrawerScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 32, gap: 16 }}
      >
        <View className="flex-row items-center justify-between pt-1">
          <Text accessibilityRole="header" className="font-display text-h2 text-foreground">
            Peso
          </Text>
          <View className="h-9 flex-row items-center gap-1.5 rounded-chip bg-card px-3.5">
            <Icon name="cal" size={16} color={colors.mutedForeground} />
            <Text className="text-sm font-semibold text-muted-foreground">Hoje</Text>
          </View>
        </View>

        <View className="gap-2">
          <ValueStepper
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
          <View className="min-h-[24px] items-center justify-center">
            {value === null && (
              <Text accessibilityRole="alert" className="text-sm text-danger">
                Peso inválido
              </Text>
            )}
            {delta !== null && reference ? (
              <View
                className="min-h-[22px] items-center justify-center rounded-pill px-2.5 py-1"
                style={{ backgroundColor: `${ok ? colors.primary : colors.warning}24` }}
              >
                <Text
                  className="text-[11px] font-extrabold uppercase tracking-[0.44px]"
                  style={{ color: ok ? colors.primaryText : colors.warning }}
                >
                  {weightDeltaSinceLabel(delta, reference.date, today)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {base.points.length > 0 ? (
          <View className="gap-2 rounded-card bg-muted px-[18px] py-4">
            <View className="flex-row flex-wrap items-center justify-between">
              <Text className="text-b2 text-foreground">30 dias</Text>
              <Text style={TABULAR} className="text-xs text-muted-foreground">
                {formatDecimal(base.points[0]!)} → {shown}
              </Text>
            </View>
            {open ? <Spark d={path} /> : null}
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => {
            if (value !== null) save.mutate(value);
          }}
          className="min-h-[52px] items-center justify-center rounded-field bg-primary"
          style={{ opacity: disabled ? 0.5 : 1 }}
        >
          <Text className="text-center text-[15px] font-bold text-primary-foreground">
            {value === null ? 'Salvar' : `Salvar ${shown} kg`}
          </Text>
        </Pressable>
      </DrawerScrollView>
    </Drawer>
  );
}
