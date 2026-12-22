import { surface } from '@fatia/design';
import { usePageLink } from '@/components/layout/page-focus';
import { SwitchTrack } from '@/components/ui/selection';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import type { IconName } from '@fatia/design';
import { ChipIcon } from '@/components/today/parts';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';
import { cn } from '@/components/ui/utils';

/**
 * As listas de Você (prancha Al-V1) — réplica de
 * `apps/web/src/components/you/you-list.tsx`: título em caixa alta e um cartão
 * com linhas de 52 pt, ícone apagado, rótulo, detalhe e a seta.
 */
export function YouSection({ title, children }: { title: string; children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View className="gap-2">
      <Text
        accessibilityRole="header"
        className="font-sans-bold text-xs uppercase tracking-[0.72px] text-faint"
      >
        {title}
      </Text>
      <View className={`overflow-hidden ${surface.card}`}>
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 ? <View className="h-px bg-border" /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

export function YouRow({
  icon,
  label,
  subtitle,
  detail,
  kind = 'link',
  on,
  disabled,
  onPress,
  accessibilityLabel,
}: {
  icon: IconName;
  label: string;
  subtitle?: string;
  /** Texto abaixo do nome ou selo antes da seta. */
  detail?: ReactNode;
  kind?: 'link' | 'action' | 'toggle';
  /** Só em `toggle`. */
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const link = usePageLink(onPress);
  return (
    <Pressable
      accessibilityRole={kind === 'toggle' ? 'switch' : kind === 'link' ? 'link' : 'button'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={
        [subtitle, typeof detail === 'string' ? detail : null].filter(Boolean).join('. ') ||
        undefined
      }
      accessibilityState={kind === 'toggle' ? { checked: !!on, disabled } : { disabled }}
      disabled={disabled}
      {...(kind === 'toggle' ? { onPress } : link)}
      className={cn(
        'min-h-[52px] flex-row items-center gap-3 px-3.5 py-3 active:bg-surface-3',
        disabled && 'opacity-60',
      )}
    >
      <ChipIcon icon={icon} tone="neutral" size={34} />
      <View className="flex-1">
        <Text className="font-sans-semibold text-[15px] text-foreground">{label}</Text>
        {subtitle ? <Text className="text-b2 text-muted-foreground">{subtitle}</Text> : null}
        {typeof detail === 'string' ? (
          <Text className="text-[13px] text-muted-foreground">{detail}</Text>
        ) : null}
      </View>
      {typeof detail !== 'string' ? detail : null}
      {kind === 'toggle' ? <ToggleTrack on={!!on} /> : null}
      {kind === 'link' ? <Icon name="chevR" size={20} color={colors.faintForeground} /> : null}
    </Pressable>
  );
}

/** O trilho do interruptor, só desenho: a linha inteira é o toque. */
export function ToggleTrack({ on }: { on: boolean }) {
  return <SwitchTrack checked={on} />;
}
