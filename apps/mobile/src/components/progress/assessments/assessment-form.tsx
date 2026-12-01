import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ASSESSMENT_INPUT_FIELDS,
  ASSESSMENT_SECTIONS,
  ApiError,
  SECTION_HINT,
  SECTION_LABEL,
  assessmentDay,
  assessmentInputFrom,
  assessmentKeys,
  assessmentsApi,
  filledFormSections,
  measureError,
  requestedProgress,
  type AssessmentField,
  type AssessmentForm as FormValues,
  type AssessmentRequest,
  type AssessmentSection,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { SeletorDeDia } from '@/components/progress/seletor-de-dia';
import { Button, Input, cn } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';

/** Hoje no relógio do aparelho, YYYY-MM-DD. */
function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] ?? 'A equipe';

/**
 * "Nova avaliação" (Al-G3) e a avaliação pedida (Al-G3b), #383 — réplica de
 * `apps/web/src/components/progress/assessments/assessment-form.tsx`. Campos
 * digitáveis com teclado numérico, a faixa conferida ao sair do campo.
 */
export function AssessmentFormScreen({ request }: { request?: AssessmentRequest }) {
  const router = useRouter();
  const qc = useQueryClient();
  const today = todayLocal();
  const [form, setForm] = useState<FormValues>({});
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [takenOn, setTakenOn] = useState(today);
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const asked = useMemo(() => new Set<AssessmentSection>(request?.sections ?? []), [request]);
  const [open, setOpen] = useState<Set<AssessmentSection>>(
    () => new Set(request ? request.sections : ['WEIGHT_HEIGHT']),
  );

  const filled = filledFormSections(form);
  const progress = request ? requestedProgress(request, form, custom) : null;
  const { input, errors, empty } = assessmentInputFrom(form, custom);
  const hasErrors = Object.keys(errors).length > 0;
  const who = request ? firstName(request.requestedByName) : null;

  const save = useMutation({
    mutationFn: () => {
      const body = { ...input, takenOn, notes: notes.trim() || undefined };
      return request ? assessmentsApi.submit(request.id, body) : assessmentsApi.create(body);
    },
    onSuccess: async (a) => {
      await qc.invalidateQueries({ queryKey: assessmentKeys.all });
      await qc.invalidateQueries({ queryKey: ['progress'] });
      await qc.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/progress/assessments/${a.id}` as never);
    },
  });

  const toggle = (s: AssessmentSection) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  const field = (f: AssessmentField & { key: keyof FormValues }) => {
    const err = touched[f.key] || tried ? measureError(f, form[f.key]) : null;
    return (
      <View key={f.key} className="w-[48%] gap-1.5">
        <Text className="text-[13px] font-semibold text-muted-foreground">{f.label}</Text>
        <View className="flex-row items-center rounded-field bg-muted pr-3">
          <Input
            accessibilityLabel={`${f.label}, em ${f.unit}`}
            keyboardType={f.integer ? 'number-pad' : 'decimal-pad'}
            value={form[f.key] ?? ''}
            onChangeText={(t) => setForm((v) => ({ ...v, [f.key]: t }))}
            onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))}
            className={cn(
              'h-11 flex-1 border-0 bg-transparent text-base tabular-nums',
              err && 'text-danger',
            )}
          />
          <Text className="text-[12px] text-muted-foreground">{f.unit}</Text>
        </View>
        {err ? <Text className="text-[12px] font-semibold text-danger">{err}</Text> : null}
      </View>
    );
  };

  const section = (s: AssessmentSection) => {
    const isOpen = open.has(s);
    const done = filled.includes(s);
    return (
      <View key={s} className="rounded-card bg-card">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          onPress={() => toggle(s)}
          className="min-h-[52px] flex-row items-center gap-3 px-4"
        >
          <View
            className={cn(
              'h-6 w-6 items-center justify-center rounded-full',
              done ? 'bg-primary' : 'bg-muted',
            )}
          >
            <Icon
              name={done ? 'check' : 'plus'}
              size={14}
              color={done ? colors.primaryForeground : colors.mutedForeground}
            />
          </View>
          <Text className="flex-1 font-sans-bold text-[15px] text-foreground">
            {SECTION_LABEL[s]}
          </Text>
          {request && asked.has(s) ? (
            <Text className="rounded-chip bg-warning/15 px-2 py-0.5 font-sans-bold text-[11px] text-warning">
              pedida
            </Text>
          ) : null}
          <View style={isOpen ? { transform: [{ rotate: '180deg' }] } : undefined}>
            <Icon name="chevD" size={18} color={colors.mutedForeground} />
          </View>
        </Pressable>
        {isOpen ? (
          <View className="gap-3 px-4 pb-4">
            <Text className="text-[13px] text-muted-foreground">{SECTION_HINT[s]}</Text>
            <View className="flex-row flex-wrap justify-between gap-y-3">
              {ASSESSMENT_INPUT_FIELDS.filter((f) => f.section === s).map(field)}
            </View>
          </View>
        ) : null}
      </View>
    );
  };

  const apiError =
    save.error instanceof ApiError
      ? save.error.message
      : save.error
        ? 'Não deu para salvar. Tente de novo.'
        : null;

  const submit = () => {
    setTried(true);
    if (!hasErrors && !empty) save.mutate();
  };

  return (
    <Screen
      title={request ? request.title : undefined}
      footer={
        <Button size="xl" loading={save.isPending} onPress={submit}>
          {request ? `Enviar para ${who}` : 'Salvar avaliação'}
        </Button>
      }
    >
      <View className="gap-3 px-4 pb-8 pt-2">
        {request ? (
          <>
            <View className="gap-1 rounded-card border border-warning/45 bg-warning/10 p-4">
              <Text className="font-sans-bold text-[15px] text-foreground">
                {`${who} pediu até ${assessmentDay(request.dueOn)}`}
              </Text>
              <Text className="text-[13px] text-muted-foreground">
                {`${who} vê só o que você enviar aqui, e só enquanto você compartilhar Corpo com ${request.groupName}.`}
              </Text>
            </View>
            <View className="flex-row items-center justify-between pt-1">
              <Text className="font-display text-[17px] text-foreground">{`Pedidas por ${who}`}</Text>
              <Text className="font-sans-bold text-[13px] text-muted-foreground">
                {`${progress!.done}/${progress!.total}`}
              </Text>
            </View>
            {request.customMetrics.length > 0 ? (
              <View className="gap-3 rounded-card bg-card p-4">
                {request.customMetrics.map((m) => (
                  <View key={m.id} className="gap-1.5">
                    <Text className="text-[13px] font-semibold text-muted-foreground">
                      {m.name}
                    </Text>
                    <View className="flex-row items-center rounded-field bg-muted pr-3">
                      <Input
                        accessibilityLabel={`${m.name}, em ${m.unit}`}
                        keyboardType="decimal-pad"
                        value={custom[m.id] ?? ''}
                        onChangeText={(t) => setCustom((c) => ({ ...c, [m.id]: t }))}
                        className="h-11 flex-1 border-0 bg-transparent text-base"
                      />
                      <Text className="text-[12px] text-muted-foreground">{m.unit}</Text>
                    </View>
                    {errors[m.id] ? (
                      <Text className="text-[12px] font-semibold text-danger">{errors[m.id]}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}
            {ASSESSMENT_SECTIONS.filter((s) => asked.has(s)).map(section)}
            <Text className="pt-2 font-display text-[17px] text-foreground">Opcionais</Text>
            {ASSESSMENT_SECTIONS.filter((s) => !asked.has(s)).map(section)}
          </>
        ) : (
          <>
            <View className="flex-row items-center justify-between">
              <Text className="flex-1 text-[13px] text-muted-foreground">
                Tudo é opcional. Preencha só o que mediu.
              </Text>
              <Text className="font-sans-bold text-[13px] text-muted-foreground">{`${filled.length}/5`}</Text>
            </View>
            {ASSESSMENT_SECTIONS.map(section)}
          </>
        )}

        <View className="gap-3 rounded-card bg-card p-4">
          <SeletorDeDia dia={takenOn} hoje={today} onChange={setTakenOn} />
          <View className="gap-1.5">
            <Text className="text-sm font-medium text-foreground">Observações</Text>
            <Input
              value={notes}
              maxLength={1000}
              onChangeText={setNotes}
              placeholder="Ex.: medida pela manhã"
            />
          </View>
        </View>

        {apiError ? (
          <Text accessibilityRole="alert" className="text-[13px] font-semibold text-danger">
            {apiError}
          </Text>
        ) : null}
        {empty && tried ? (
          <Text className="text-[13px] font-semibold text-danger">
            Preencha ao menos uma medida.
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}
