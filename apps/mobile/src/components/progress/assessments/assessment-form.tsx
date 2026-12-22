import { surface } from '@fatia/design';
import { usePageDiscard } from '@/components/ui/use-page-discard';
import { haptic } from '@/theme/haptics';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ASSESSMENT_INPUT_FIELDS,
  ASSESSMENT_SECTIONS,
  ApiError,
  BODY_SECTIONS,
  SECTION_LABEL,
  assessmentDay,
  assessmentInputFrom,
  assessmentKeys,
  assessmentsApi,
  filledFormSections,
  initialsOf,
  measureError,
  requestedProgress,
  requestedRows,
  sectionSummary,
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
 * `apps/web/src/components/progress/assessments/assessment-form.tsx`: seções
 * em acordeão, uma aberta por vez, com o resumo do preenchido na linha; no
 * pedido, o bloco "Pedidas pela Helena" com os testes e as métricas em linha.
 */
export function AssessmentFormScreen({ request }: { request?: AssessmentRequest }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [today] = useState(todayLocal);
  const [form, setForm] = useState<FormValues>({});
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [takenOn, setTakenOn] = useState(today);
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState(false);
  const askedBody = (request?.sections ?? []).filter((s) => s !== 'TESTS');
  const rows = request ? requestedRows(request) : [];
  const [open, setOpen] = useState<AssessmentSection | null>(
    request ? (askedBody[0] ?? null) : 'WEIGHT_HEIGHT',
  );

  const filled = filledFormSections(form);
  const bodyFilled = filled.filter((s) => BODY_SECTIONS.includes(s)).length;
  const progress = request ? requestedProgress(request, form, custom) : null;
  const { input, errors, empty } = assessmentInputFrom(form, custom);
  const hasErrors = Object.keys(errors).length > 0;
  const who = request ? firstName(request.requestedByName) : null;

  const dirty =
    takenOn !== today ||
    notes !== '' ||
    Object.values(form).some(Boolean) ||
    Object.values(custom).some(Boolean);
  const save = useMutation({
    mutationFn: () => {
      const body = { ...input, takenOn, notes: notes.trim() || undefined };
      return request ? assessmentsApi.submit(request.id, body) : assessmentsApi.create(body);
    },
    onSuccess: async (a) => {
      haptic('success');
      await qc.invalidateQueries({ queryKey: assessmentKeys.all });
      await qc.invalidateQueries({ queryKey: ['progress'] });
      await qc.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/progress/assessments/${a.id}` as never);
    },
  });

  const { back } = usePageDiscard(
    dirty && !save.isPending && !save.isSuccess,
    '/progress/assessments',
  );
  const section = (s: AssessmentSection) => {
    const isOpen = open === s;
    const done = filled.includes(s);
    return (
      <View
        key={s}
        className={`${surface.card}`}
        style={isOpen ? { borderWidth: 1.5, borderColor: colors.borderStrong } : undefined}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          onPress={() => setOpen(isOpen ? null : s)}
          className="min-h-[68px] flex-row items-center gap-4 px-4"
        >
          <View
            className={cn(
              'h-7 w-7 items-center justify-center rounded-full',
              done ? 'bg-primary' : 'border-2 border-border-strong',
            )}
          >
            {done ? <Icon name="check" size={14} color={colors.primaryForeground} /> : null}
          </View>
          <View className="min-w-0 flex-1">
            <Text className="font-sans-bold text-[15px] text-foreground">{SECTION_LABEL[s]}</Text>
            <Text className="text-[13px] text-muted-foreground">{sectionSummary(s, form)}</Text>
          </View>
          <View style={isOpen ? { transform: [{ rotate: '180deg' }] } : undefined}>
            <Icon name="chevD" size={18} color={colors.mutedForeground} />
          </View>
        </Pressable>
        {isOpen ? (
          <View className="flex-row flex-wrap justify-between gap-3 px-4 pb-4">
            {ASSESSMENT_INPUT_FIELDS.filter((f) => f.section === s).map((f) => {
              const err = touched[f.key] || tried ? measureError(f, form[f.key]) : null;
              return (
                <View key={f.key} className="min-w-[120px] grow basis-[46%] gap-2">
                  <Text className="text-[13px] font-semibold text-muted-foreground">
                    {`${f.label} (${f.unit})`}
                  </Text>
                  <Input
                    accessibilityLabel={`${f.label}, em ${f.unit}`}
                    keyboardType={f.integer ? 'number-pad' : 'decimal-pad'}
                    placeholder="—"
                    value={form[f.key] ?? ''}
                    onChangeText={(t) => setForm((v) => ({ ...v, [f.key]: t }))}
                    onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))}
                    className={cn(
                      'h-[52px] rounded-field border-0 bg-muted px-4 text-base',
                      err && 'border border-danger',
                    )}
                  />
                  {err ? (
                    <Text className="text-[12px] font-semibold text-danger">{err}</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    );
  };

  const row = (p: {
    id: string;
    label: string;
    hint?: string;
    unit: string;
    value: string;
    onChange: (v: string) => void;
    error: string | null;
    integer?: boolean;
  }) => (
    <View key={p.id} className="flex-row items-center gap-3 border-t border-border py-2.5">
      <View className="min-w-0 flex-1">
        <Text className="font-sans-bold text-[15px] text-foreground">{p.label}</Text>
        {p.hint ? <Text className="text-[12px] text-muted-foreground">{p.hint}</Text> : null}
        {p.error ? <Text className="text-[12px] font-semibold text-danger">{p.error}</Text> : null}
      </View>
      <Input
        accessibilityLabel={`${p.label}, em ${p.unit}`}
        keyboardType={p.integer ? 'number-pad' : 'decimal-pad'}
        placeholder={p.unit}
        value={p.value}
        onChangeText={p.onChange}
        className="min-h-11 w-24 rounded-field border-0 bg-muted text-center text-base"
      />
    </View>
  );

  const apiError =
    save.error instanceof ApiError
      ? save.error.message
      : save.error
        ? 'Não deu para salvar. Tente de novo.'
        : null;

  const submit = () => {
    setTried(true);
    if (!hasErrors && !empty && !save.isPending) save.mutate();
  };

  return (
    <Screen
      onBack={back}
      title={request ? request.title : undefined}
      actions={
        <Text
          accessibilityLabel={`${bodyFilled} de 5 seções`}
          className="px-1 font-sans-semibold text-[13px] text-muted-foreground"
        >
          {`${bodyFilled}/5`}
        </Text>
      }
      footer={
        <Button size="xl" className="flex-1" loading={save.isPending} onPress={submit}>
          {request ? `Enviar para a ${who}` : 'Salvar avaliação'}
        </Button>
      }
    >
      <View className="gap-3 px-4 pb-8 pt-2">
        {request ? (
          <>
            <View className="flex-row items-center gap-3 rounded-card bg-warning/15 px-4 py-3.5">
              <View className="h-7 w-7 items-center justify-center rounded-full bg-info/25">
                <Text className="font-sans-bold text-[11px] text-info">
                  {initialsOf(request.requestedByName ?? 'Equipe')}
                </Text>
              </View>
              <View className="min-w-0 flex-1">
                <Text className="font-sans-bold text-[15px] text-foreground">
                  {`Pedida pela ${who} · até ${assessmentDay(request.dueOn)}`}
                </Text>
                <Text className="text-[13px] text-muted-foreground">
                  Ela vê só o que você enviar aqui, enquanto você compartilhar Corpo.
                </Text>
              </View>
            </View>
            <View
              className="gap-2 rounded-card p-4"
              style={{ borderWidth: 1.5, borderColor: colors.warning }}
            >
              <View className="flex-row flex-wrap items-center justify-between gap-1 pb-1">
                <Text className="font-sans-bold text-[15px] text-foreground">{`Pedidas pela ${who}`}</Text>
                <Text className="font-sans-semibold text-[13px] text-muted-foreground">
                  {`${progress!.done}/${progress!.total}`}
                </Text>
              </View>
              {rows.map((f) =>
                row({
                  id: f.key,
                  label: f.label,
                  hint: f.hint,
                  unit: f.unit,
                  integer: f.integer,
                  value: form[f.key] ?? '',
                  onChange: (v) => setForm((x) => ({ ...x, [f.key]: v })),
                  error: tried ? measureError(f, form[f.key]) : null,
                }),
              )}
              {request.customMetrics.map((m) =>
                row({
                  id: m.id,
                  label: m.name,
                  unit: m.unit,
                  value: custom[m.id] ?? '',
                  onChange: (v) => setCustom((c) => ({ ...c, [m.id]: v })),
                  error: errors[m.id] ?? null,
                }),
              )}
              {askedBody.length > 0 ? (
                <View className="gap-2 pt-1">{askedBody.map(section)}</View>
              ) : null}
            </View>
            <Text className="pt-1 text-[13px] text-muted-foreground">
              Também pode enviar o resto, se quiser. Tudo opcional.
            </Text>
            {ASSESSMENT_SECTIONS.filter((s) => !request.sections.includes(s)).map(section)}
          </>
        ) : (
          <>
            <Text className="text-[13px] text-muted-foreground">
              Tudo opcional. Toque numa seção para abrir.
            </Text>
            {ASSESSMENT_SECTIONS.map(section)}
          </>
        )}

        <View className={`gap-3 ${surface.card} p-4`}>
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
