import { Pressable, View, useWindowDimensions } from 'react-native';
import { DrawerTextInput } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';
import { parseAmount } from './parse';

/**
 * O número grande com − e + da prancha Al-G7 — réplica de
 * `apps/web/src/components/progress/value-stepper.tsx`. Continua digitável: o − e o +
 * são para o ajuste fino.
 */
export function ValueStepper({
  label,
  value,
  onChange,
  step,
  base,
  unit,
  decimals,
  placeholder,
  invalid,
  showError = invalid,
  onFocusChange,
  adjust,
  invalidHint = 'Peso inválido',
  size = 'lg',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  step: number;
  /** Ponto de partida do − e + com o campo vazio (o último registro). */
  base: number | null;
  unit: string;
  decimals: number;
  placeholder?: string;
  /** `lg`: o número grande do G7. `sm`: o `.stepper` compacto do G10 (− 68 kg +). */
  size?: 'lg' | 'sm' | 'xl';
  invalid?: boolean;
  showError?: boolean;
  onFocusChange?: (focused: boolean) => void;
  invalidHint?: string;
  adjust?: (current: number, delta: number) => number;
}) {
  const { width, fontScale } = useWindowDimensions();
  const large = size === 'xl';
  const adjustment = large ? ' ' + String(step).replace('.', ',') + ' ' + unit : '';
  const shownValue = value.trim() ? Number(value.replace(',', '.')) : (base ?? 0);
  const cannotStep = (delta: number) =>
    !!adjust && ((!!invalid && !!value.trim()) || adjust(shownValue, delta) === shownValue);
  const lowerLimit = cannotStep(-step);
  const upperLimit = cannotStep(step);
  const bump = (dir: 1 | -1) => {
    const current = value.trim() === '' ? (base ?? 0) : parseAmount(value);
    if (current === null) return;
    const next = adjust ? adjust(current, dir * step) : Math.max(0, current + dir * step);
    onChange(decimals ? next.toFixed(decimals).replace('.', ',') : String(Math.round(next)));
  };
  const stacked = large && (width < 390 || fontScale > 1.15);
  const field = (fontSize: number) => (
    <DrawerTextInput
      accessibilityLabel={label}
      selectTextOnFocus={large}
      returnKeyType={large ? 'done' : undefined}
      onFocus={() => onFocusChange?.(true)}
      onBlur={() => onFocusChange?.(false)}
      accessibilityHint={showError ? invalidHint : undefined}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={colors.placeholder}
      selectionColor={large ? `${colors.primary}38` : colors.primary}
      cursorColor={colors.primary}
      keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
      style={{
        minWidth: fontSize,
        minHeight: 44,
        flexShrink: large ? 1 : 0,
        fontVariant: ['tabular-nums'],
        // No grande, colado na unidade (70,2kg); no compacto, no meio da pílula.
        textAlign: fontSize > 20 ? 'right' : 'center',
        fontSize,
        fontFamily: 'Sora_700Bold',
        color: colors.foreground,
        paddingVertical: 0,
      }}
    />
  );
  if (size === 'sm') {
    return (
      <View className="flex-row items-center gap-1.5 rounded-[14px] bg-muted p-1">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Menos${adjustment}`}
          disabled={lowerLimit}
          accessibilityState={{ disabled: lowerLimit }}
          onPress={() => bump(-1)}
          className="h-10 w-10 items-center justify-center rounded-[12px] bg-card"
        >
          <View style={{ width: 12, height: 2, backgroundColor: colors.foreground }} />
        </Pressable>
        <View className="min-w-[56px] flex-row items-baseline justify-center gap-1">
          {field(18)}
          <Text className="font-display text-[18px] text-foreground">{unit}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mais${adjustment}`}
          disabled={upperLimit}
          accessibilityState={{ disabled: upperLimit }}
          onPress={() => bump(1)}
          className="h-10 w-10 items-center justify-center rounded-[12px] bg-card"
        >
          <Icon name="plus" size={16} color={colors.foreground} />
        </Pressable>
      </View>
    );
  }
  const amount = (
    <View
      className={
        large
          ? 'min-w-0 flex-row items-baseline justify-center'
          : 'min-w-[150px] flex-row items-baseline justify-center'
      }
      style={large && !stacked ? { flex: 1 } : undefined}
    >
      {field(large ? (stacked ? 46 : 54) : 44)}
      <Text className="font-display text-[22px] text-muted-foreground">{unit}</Text>
    </View>
  );
  return (
    <View className="gap-2">
      {stacked && amount}
      <View
        className={
          large
            ? 'flex-row items-center justify-evenly'
            : 'flex-row items-center justify-center gap-4'
        }
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Menos${adjustment}`}
          disabled={lowerLimit}
          accessibilityState={{ disabled: lowerLimit }}
          onPress={() => bump(-1)}
          className={
            large
              ? 'h-14 w-14 items-center justify-center rounded-field disabled:opacity-40 bg-muted'
              : 'h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-muted'
          }
        >
          <View style={{ width: 12, height: 2, backgroundColor: colors.foreground }} />
        </Pressable>
        {!stacked && amount}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mais${adjustment}`}
          disabled={upperLimit}
          accessibilityState={{ disabled: upperLimit }}
          onPress={() => bump(1)}
          className={
            large
              ? 'h-14 w-14 items-center justify-center rounded-field disabled:opacity-40 bg-primary'
              : 'h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-muted'
          }
        >
          <Icon name="plus" color={large ? colors.primaryForeground : colors.foreground} />
        </Pressable>
      </View>
    </View>
  );
}
