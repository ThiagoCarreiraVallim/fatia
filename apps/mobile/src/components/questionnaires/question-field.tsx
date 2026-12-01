import { Pressable, View } from 'react-native';
import type { AnswerValue, SnapshotQuestion } from '@fatia/api-client';
import { Input, cn } from '@/components/ui';
import { Text } from '@/components/ui/text';

function Option({
  label,
  selected,
  onPress,
  a11y,
  className,
  compact,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  a11y?: string;
  className?: string;
  /** Na folha do fim do treino (Al-T5b): menor, no verde do treino. */
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      className={cn(
        'items-center justify-center px-3 active:opacity-80',
        compact ? 'min-h-12 rounded-2xl' : 'min-h-16 rounded-[20px]',
        selected ? (compact ? 'bg-primary' : 'bg-brand') : 'bg-muted',
        className,
      )}
    >
      <Text
        className={cn(
          'font-sans-bold',
          compact ? 'text-base' : 'text-lg',
          selected
            ? compact
              ? 'text-primary-foreground'
              : 'text-brand-foreground'
            : 'text-foreground',
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Uma pergunta do questionário (#391, Al-S7 e Al-T5b), em qualquer tipo.
 * Réplica de `apps/web/src/components/questionnaires/question-field.tsx`.
 * Tocar de novo na opção marcada desmarca.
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
  compact?: boolean;
}) {
  const label = (
    <Text
      className={cn(
        'text-foreground',
        compact ? 'text-sm font-bold' : 'font-display text-[28px] font-bold leading-9',
      )}
    >
      {question.text}
      {compact && !question.required ? (
        <Text className="text-xs font-normal text-muted-foreground">{'  opcional'}</Text>
      ) : null}
    </Text>
  );

  if (question.type === 'SCALE') {
    return (
      <View className="gap-3" accessibilityRole="radiogroup" accessibilityLabel={question.text}>
        {label}
        <View className="flex-row gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <Option
              compact={compact}
              key={n}
              label={String(n)}
              selected={value === n}
              className="flex-1"
              a11y={
                n === 1 && question.minLabel
                  ? `1, ${question.minLabel}`
                  : n === 5 && question.maxLabel
                    ? `5, ${question.maxLabel}`
                    : String(n)
              }
              onPress={() => onChange(value === n ? undefined : n)}
            />
          ))}
        </View>
        {question.minLabel || question.maxLabel ? (
          <View className="flex-row justify-between">
            <Text className="text-[11px] text-muted-foreground">{question.minLabel}</Text>
            <Text className="text-[11px] text-muted-foreground">{question.maxLabel}</Text>
          </View>
        ) : null}
      </View>
    );
  }

  if (question.type === 'YES_NO') {
    return (
      <View className="gap-3" accessibilityRole="radiogroup" accessibilityLabel={question.text}>
        {label}
        <View className="flex-row gap-2">
          {[
            { l: 'Não', v: false },
            { l: 'Sim', v: true },
          ].map((o) => (
            <Option
              compact={compact}
              key={o.l}
              label={o.l}
              selected={value === o.v}
              className="flex-1"
              onPress={() => onChange(value === o.v ? undefined : o.v)}
            />
          ))}
        </View>
      </View>
    );
  }

  if (question.type === 'CHOICE') {
    return (
      <View className="gap-3" accessibilityRole="radiogroup" accessibilityLabel={question.text}>
        {label}
        <View className="gap-2">
          {question.options.map((o) => (
            <Option
              compact={compact}
              key={o}
              label={o}
              selected={value === o}
              className="items-start"
              onPress={() => onChange(value === o ? undefined : o)}
            />
          ))}
        </View>
      </View>
    );
  }

  if (question.type === 'NUMBER') {
    return (
      <View className="gap-3">
        {label}
        <View className="flex-row items-center gap-2">
          <Input
            keyboardType="decimal-pad"
            accessibilityLabel={question.text}
            value={typeof value === 'number' ? String(value).replace('.', ',') : ''}
            onChangeText={(t) => {
              const n = Number(t.replace(',', '.'));
              onChange(t === '' || !Number.isFinite(n) ? undefined : n);
            }}
            className="w-36 rounded-2xl border-border text-lg"
          />
          {question.unit ? (
            <Text className="text-sm text-muted-foreground">{question.unit}</Text>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View className="gap-3">
      {label}
      <Input
        multiline
        accessibilityLabel={question.text}
        value={typeof value === 'string' ? value : ''}
        maxLength={1000}
        onChangeText={(t) => onChange(t === '' ? undefined : t)}
        placeholder="Escreva aqui"
        className={cn(
          'rounded-2xl border-border text-base',
          compact ? 'min-h-[64px]' : 'min-h-[120px]',
        )}
        style={{ textAlignVertical: 'top' }}
      />
    </View>
  );
}
