import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { timing } from '@/theme/motion';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Text } from './text';
import { haptic } from '@/theme/haptics';
import { cn } from './utils';

/**
 * Controles de seleção do DS v2 (prancha Componentes · Seleção), os mesmos da
 * web (`apps/web/src/components/ui/selection.tsx`). Cada um diz ao leitor de
 * tela o papel e o estado; o toque dá o retorno leve nas mudanças de seleção.
 */

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Nome do grupo para o leitor de tela. */
  label: string;
  className?: string;
}) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= 1.5 && options.length > 2;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className={cn('gap-1 rounded-field bg-muted p-1', !stacked && 'flex-row', className)}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (on) return;
              haptic('selection');
              onChange(o.value);
            }}
            className={cn(
              'min-h-[44px] items-center justify-center rounded-[12px] px-1 py-1',
              !stacked && 'flex-1',
              on && 'border border-border-strong bg-surface-3',
            )}
          >
            <Text
              className={cn(
                'text-center text-sm',
                on ? 'font-sans-bold text-foreground' : 'font-sans-semibold text-muted-foreground',
              )}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  feedback = true,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  feedback?: boolean;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => {
        if (feedback) haptic('selection');
        onCheckedChange(!checked);
      }}
      className="h-[44px] w-[52px] justify-center active:opacity-80"
    >
      <SwitchTrack checked={checked} />
    </Pressable>
  );
}

export function SwitchTrack({ checked }: { checked: boolean }) {
  const x = useSharedValue(checked ? 22 : 0);
  useEffect(() => {
    x.set(withTiming(checked ? 22 : 0, timing('fast')));
  }, [checked, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      pointerEvents="none"
      className={cn(
        'h-[30px] w-[52px] justify-center rounded-pill border px-[3px]',
        checked ? 'border-primary bg-primary' : 'border-input bg-surface-3',
      )}
    >
      <Animated.View
        style={style}
        className={cn(
          'h-[22px] w-[22px] rounded-pill',
          checked ? 'bg-primary-foreground' : 'bg-foreground',
        )}
      />
    </View>
  );
}

export function Chip({
  label,
  selected = false,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        'min-h-[44px] items-center justify-center rounded-pill px-4 py-1 active:opacity-80',
        selected ? 'bg-foreground' : 'bg-card',
      )}
    >
      <Text
        className={cn(
          'font-sans-semibold text-[13px]',
          selected ? 'text-background' : 'text-foreground',
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}
