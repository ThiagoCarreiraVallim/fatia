import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  HABIT_FREQUENCY_OPTIONS,
  HABIT_KIND_OPTIONS,
  HABIT_LIMITS,
  habitInputError,
  habitsApi,
  WEEKDAY_SHORT,
  type HabitInput,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { TABULAR } from '@/components/today/parts';
import { Button, Input, Segmented, Switch, useConfirm, useToast } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/components/ui/utils';
import { WEEK_KEY } from '@/components/week/week-view';
import { colors } from '@/theme/colors';
import {
  DEFAULT_REMINDER_TIME,
  HABITS_KEY,
  habitInputForSave,
  parseTargetText,
  stepReminder,
  toggleWeekday,
  withHabitKind,
  type HabitFormMode,
} from './habit-view';

const WEEKDAY_NAMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

const CTA: Record<HabitFormMode, string> = {
  create: 'Criar hábito',
  edit: 'Salvar',
  accept: 'Aceitar com ajuste',
};

/**
 * O formulário de hábito (#390, pranchas Al-S2b e Al-S2c): nome, emoji, tipo,
 * meta, frequência e lembrete. Serve a criar (do zero ou da biblioteca),
 * editar e aceitar com ajuste um hábito da equipe.
 */
export function HabitForm({
  mode,
  initial,
  habitId,
  title,
}: {
  mode: HabitFormMode;
  initial: HabitInput;
  habitId?: string;
  title?: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [input, setInput] = useState<HabitInput>(initial);
  const [targetText, setTargetText] = useState(initial.target == null ? '' : String(initial.target));
  const [tried, setTried] = useState(false);

  const set = (patch: Partial<HabitInput>) => setInput((i) => ({ ...i, ...patch }));
  const leave = () => {
    void qc.invalidateQueries({ queryKey: HABITS_KEY });
    void qc.invalidateQueries({ queryKey: WEEK_KEY });
    if (router.canGoBack()) router.back();
    else router.replace('/habits');
  };

  const save = useMutation({
    mutationFn: (payload: HabitInput) => {
      if (mode === 'create') return habitsApi.create(payload);
      if (mode === 'accept') return habitsApi.accept(habitId!, payload);
      return habitsApi.update(habitId!, payload);
    },
    onSuccess: () => {
      toast.show({
        message: mode === 'create' ? 'Hábito criado' : mode === 'accept' ? 'Hábito aceito' : 'Salvo',
      });
      leave();
    },
  });
  const remove = useMutation({
    mutationFn: () => habitsApi.remove(habitId!),
    onSuccess: () => {
      toast.show({ message: 'Hábito apagado' });
      leave();
    },
    onError: () => toast.show({ message: 'Não deu para apagar. Tente de novo.' }),
  });

  const error = habitInputError(input);
  const busy = save.isPending || remove.isPending;
  const submit = () => {
    setTried(true);
    if (error) return;
    save.mutate(habitInputForSave(input));
  };

  const numeric = input.kind !== 'BOOLEAN';
  const kindHint = HABIT_KIND_OPTIONS.find((o) => o.value === input.kind)?.hint;

  return (
    <Screen
      title={title}
      actions={
        mode === 'edit' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Apagar hábito"
            disabled={busy}
            onPress={() =>
              confirm({
                title: 'Apagar este hábito?',
                description: 'As marcações dele somem junto.',
                confirmLabel: 'Apagar',
                destructive: true,
                onConfirm: () => remove.mutate(),
              })
            }
            className="h-11 w-11 items-center justify-center rounded-[14px] bg-muted active:opacity-80"
          >
            <Icon name="trash" size={16} color={colors.destructive} />
          </Pressable>
        ) : undefined
      }
      footer={
        <Button size="xl" className="flex-1" loading={save.isPending} disabled={busy} onPress={submit}>
          {CTA[mode]}
        </Button>
      }
    >
      <View className="gap-5 px-6 pb-6 pt-2">
        <Field label="Nome">
          <View className="flex-row gap-2">
            <Input
              accessibilityLabel="Emoji"
              placeholder="🙂"
              value={input.emoji ?? ''}
              onChangeText={(t) => set({ emoji: t })}
              maxLength={8}
              className="w-14 text-center text-[18px]"
            />
            <Input
              accessibilityLabel="Nome do hábito"
              placeholder="Ex.: alongar 10 min"
              value={input.name}
              onChangeText={(t) => set({ name: t })}
              maxLength={HABIT_LIMITS.name}
              className="flex-1"
            />
          </View>
          <Text className="text-xs text-faint">O emoji é opcional.</Text>
        </Field>

        <Field label="Tipo">
          <Segmented
            label="Tipo"
            value={input.kind}
            onChange={(kind) => {
              const next = withHabitKind(input, kind);
              setInput(next);
              setTargetText(next.target == null ? '' : String(next.target));
            }}
            options={HABIT_KIND_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
          {kindHint ? <Text className="text-xs text-faint">{kindHint}</Text> : null}
        </Field>

        {numeric ? (
          <Field label="Meta do dia">
            <View className="flex-row items-center gap-2">
              <Stepper
                label="Menos"
                disabled={(input.target ?? 0) <= 1}
                onPress={() => {
                  const t = Math.max(1, (input.target ?? 1) - 1);
                  set({ target: t });
                  setTargetText(String(t));
                }}
              >
                <View className="h-0.5 w-3 bg-foreground" />
              </Stepper>
              <Input
                accessibilityLabel="Meta do dia"
                keyboardType="number-pad"
                value={targetText}
                onChangeText={(t) => {
                  setTargetText(t);
                  set({ target: parseTargetText(t) });
                }}
                maxLength={5}
                className="w-20 text-center font-sans-bold text-base"
                style={TABULAR}
              />
              <Stepper
                label="Mais"
                disabled={(input.target ?? 0) >= HABIT_LIMITS.target}
                onPress={() => {
                  const t = Math.min(HABIT_LIMITS.target, (input.target ?? 0) + 1);
                  set({ target: t });
                  setTargetText(String(t));
                }}
              >
                <Icon name="plus" size={16} color={colors.foreground} />
              </Stepper>
              {input.kind === 'DURATION' ? (
                <Text className="text-b2 text-muted-foreground">min</Text>
              ) : (
                <Input
                  accessibilityLabel="Unidade"
                  placeholder="copos, páginas…"
                  value={input.unit ?? ''}
                  onChangeText={(t) => set({ unit: t })}
                  maxLength={HABIT_LIMITS.unit}
                  className="flex-1"
                />
              )}
            </View>
          </Field>
        ) : null}

        <Field label="Frequência">
          <Segmented
            label="Frequência"
            value={input.frequency}
            onChange={(frequency) => set({ frequency })}
            options={HABIT_FREQUENCY_OPTIONS}
          />
          {input.frequency === 'WEEKDAYS' ? (
            <View className="flex-row justify-between pt-1">
              {WEEKDAY_SHORT.map((d, i) => {
                const on = (input.weekdays ?? []).includes(d.value);
                return (
                  <Pressable
                    key={d.value}
                    accessibilityRole="button"
                    accessibilityLabel={WEEKDAY_NAMES[i]}
                    accessibilityState={{ selected: on }}
                    onPress={() => set({ weekdays: toggleWeekday(input.weekdays ?? [], d.value) })}
                    className={cn(
                      'h-10 w-10 items-center justify-center rounded-full',
                      on ? 'bg-primary' : 'bg-surface-3',
                    )}
                  >
                    <Text
                      className={cn(
                        'font-sans-bold text-sm',
                        on ? 'text-primary-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {d.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {input.frequency === 'TIMES_PER_WEEK' ? (
            <View className="flex-row items-center gap-2 pt-1">
              <Stepper
                label="Menos uma vez"
                disabled={(input.timesPerWeek ?? 1) <= 1}
                onPress={() => set({ timesPerWeek: Math.max(1, (input.timesPerWeek ?? 1) - 1) })}
              >
                <View className="h-0.5 w-3 bg-foreground" />
              </Stepper>
              <Text
                accessibilityLiveRegion="polite"
                className="min-w-10 text-center font-display text-lg text-foreground"
                style={TABULAR}
              >
                {input.timesPerWeek ?? 1}
              </Text>
              <Stepper
                label="Mais uma vez"
                disabled={(input.timesPerWeek ?? 1) >= 7}
                onPress={() => set({ timesPerWeek: Math.min(7, (input.timesPerWeek ?? 0) + 1) })}
              >
                <Icon name="plus" size={16} color={colors.foreground} />
              </Stepper>
              <Text className="text-b2 text-muted-foreground">vezes por semana</Text>
            </View>
          ) : null}
        </Field>

        <Field label="Lembrete">
          <View className="flex-row items-center justify-between">
            <Text className="text-b2 text-foreground">
              {input.reminderTime ? `Lembrete às ${input.reminderTime}` : 'Sem lembrete'}
            </Text>
            <Switch
              label="Lembrete"
              checked={input.reminderTime != null}
              onCheckedChange={(on) => set({ reminderTime: on ? DEFAULT_REMINDER_TIME : null })}
            />
          </View>
          {input.reminderTime ? (
            <View className="flex-row items-center justify-center gap-2.5 rounded-card bg-muted px-4 py-3">
              <ClockColumn
                value={input.reminderTime.slice(0, 2)}
                up="Mais uma hora"
                down="Menos uma hora"
                onUp={() => set({ reminderTime: stepReminder(input.reminderTime ?? null, 1, 0) })}
                onDown={() => set({ reminderTime: stepReminder(input.reminderTime ?? null, -1, 0) })}
              />
              <Text className="font-display text-4xl text-faint">:</Text>
              <ClockColumn
                value={input.reminderTime.slice(3, 5)}
                up="Mais 5 minutos"
                down="Menos 5 minutos"
                onUp={() => set({ reminderTime: stepReminder(input.reminderTime ?? null, 0, 5) })}
                onDown={() => set({ reminderTime: stepReminder(input.reminderTime ?? null, 0, -5) })}
              />
            </View>
          ) : null}
        </Field>

        {tried && error ? (
          <Text accessibilityRole="alert" className="text-sm text-destructive">
            {error}
          </Text>
        ) : null}
        {save.error ? (
          <Text accessibilityRole="alert" className="text-sm text-destructive">
            {save.error instanceof ApiError && save.error.status === 400
              ? save.error.message
              : 'Não deu para salvar. Tente de novo.'}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="text-b2 text-muted-foreground">{label}</Text>
      {children}
    </View>
  );
}

function Stepper({
  label,
  disabled,
  onPress,
  children,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        'h-11 w-11 items-center justify-center rounded-[14px] bg-muted',
        disabled && 'opacity-40',
      )}
    >
      {children}
    </Pressable>
  );
}

function ClockColumn({
  value,
  up,
  down,
  onUp,
  onDown,
}: {
  value: string;
  up: string;
  down: string;
  onUp: () => void;
  onDown: () => void;
}) {
  return (
    <View className="items-center gap-0.5">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={up}
        onPress={onUp}
        className="h-8 w-10 items-center justify-center rounded-full active:bg-surface-3"
      >
        <View style={{ transform: [{ rotate: '180deg' }] }}>
          <Icon name="chevD" size={16} color={colors.foreground} />
        </View>
      </Pressable>
      <Text className="font-display text-[40px] leading-[44px] text-foreground" style={TABULAR}>
        {value}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={down}
        onPress={onDown}
        className="h-8 w-10 items-center justify-center rounded-full active:bg-surface-3"
      >
        <Icon name="chevD" size={16} color={colors.foreground} />
      </Pressable>
    </View>
  );
}
