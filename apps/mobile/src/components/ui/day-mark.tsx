import { View } from 'react-native';
import { calendar } from '@fatia/design';
import { Text } from './text';
import { cn } from './utils';

/** Letra e número são um alvo só. O ponto distingue registro de seleção sem depender da cor. */
export function DayMark({
  weekday,
  day,
  selected,
  done,
  tone = 'primary',
}: {
  weekday: string;
  day: number;
  selected: boolean;
  done?: boolean;
  tone?: 'primary' | 'brand';
}) {
  const brand = selected && tone === 'brand';
  return (
    <>
      <Text
        className={cn(
          'text-[11px] font-sans-semibold',
          selected ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {weekday}
      </Text>
      <View
        style={{ width: calendar.diameter, height: calendar.diameter }}
        className={cn(
          'items-center justify-center rounded-full border',
          brand
            ? 'border-brand bg-brand'
            : selected
              ? 'border-input bg-surface-3'
              : done
                ? 'border-primary-text bg-background'
                : 'border-border bg-background',
        )}
      >
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontVariant: ['tabular-nums'] }}
          className={cn(
            'text-[15px] font-display-semibold',
            brand
              ? 'text-brand-foreground'
              : done && !selected
                ? 'text-primary-text'
                : 'text-foreground',
          )}
        >
          {day}
        </Text>
        {done ? (
          <View
            className={cn(
              'absolute bottom-[3px] h-[4px] w-[4px] rounded-full',
              brand ? 'bg-brand-foreground' : 'bg-primary-text',
            )}
          />
        ) : null}
      </View>
    </>
  );
}
