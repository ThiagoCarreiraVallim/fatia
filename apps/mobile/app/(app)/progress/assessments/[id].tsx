import { surface } from '@fatia/design';
import { View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ASSESSMENT_FIELDS,
  ASSESSMENT_SECTIONS,
  ApiError,
  SECTION_LABEL,
  assessmentDay,
  assessmentKeys,
  assessmentsApi,
  authorLine,
  formatMeasure,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { Button, EmptyState, ErrorState, LoadingState, useConfirm } from '@/components/ui';
import { Text } from '@/components/ui/text';

/** Uma avaliação (#383) — réplica de `apps/web/.../assessments/assessment-detail.tsx`. */
export default function AssessmentDetailScreen() {
  const { fontScale } = useWindowDimensions();
  const router = useRouter();
  const qc = useQueryClient();
  const confirmDialog = useConfirm();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: assessmentKeys.one(id), queryFn: () => assessmentsApi.get(id) });

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: assessmentKeys.all });
    await qc.invalidateQueries({ queryKey: ['progress'] });
    await qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const confirm = useMutation({ mutationFn: () => assessmentsApi.confirm(id), onSuccess: refresh });
  const remove = useMutation({
    mutationFn: () => assessmentsApi.remove(id),
    onSuccess: async () => {
      await refresh();
      router.back();
    },
  });

  if (q.isLoading) {
    return (
      <Screen>
        <LoadingState label="Abrindo a avaliação…" />
      </Screen>
    );
  }
  if (q.isError || !q.data) {
    const gone = q.error instanceof ApiError && q.error.isNotFound;
    return (
      <Screen>
        {gone ? (
          <EmptyState title="Avaliação não encontrada" />
        ) : (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        )}
      </Screen>
    );
  }
  const a = q.data;
  const who = a.authorName?.trim().split(/\s+/)[0] ?? 'A equipe';

  const askRemove = () =>
    confirmDialog({
      title: a.confirmed ? 'Apagar esta avaliação?' : 'Descartar esta avaliação?',
      description: a.confirmed
        ? 'As medidas saem do histórico, e o peso dela sai do gráfico.'
        : 'Ela não entra no seu histórico. A equipe pode registrar de novo.',
      confirmLabel: a.confirmed ? 'Apagar' : 'Descartar',
      destructive: true,
      onConfirm: () => remove.mutate(),
    });

  return (
    <Screen
      title={`Avaliação de ${assessmentDay(a.takenOn)}`}
      footer={
        !a.confirmed ? (
          <Button size="xl" loading={confirm.isPending} onPress={() => confirm.mutate()}>
            Confirmar avaliação
          </Button>
        ) : undefined
      }
    >
      <View className="gap-3 px-4 pb-8 pt-2">
        {!a.confirmed ? (
          <View className="gap-1 rounded-card border border-info/45 bg-info/10 p-4">
            <Text className="font-sans-bold text-[15px] text-foreground">
              {`${who} registrou esta avaliação com você`}
            </Text>
            <Text className="text-[13px] text-muted-foreground">
              Confira os valores. Ela só entra no seu histórico, no peso e na comparação quando você
              confirmar.
            </Text>
          </View>
        ) : null}
        <Text className="font-sans-semibold text-[15px] text-foreground">
          {`${assessmentDay(a.takenOn)} · ${authorLine(a)}${
            a.requestedByName ? ` · pedida por ${a.requestedByName.split(' ')[0]}` : ''
          }`}
        </Text>
        {ASSESSMENT_SECTIONS.filter((s) => a.sections.includes(s)).map((s) => (
          <View key={s} className={`gap-2 ${surface.card} p-4`}>
            <Text className="font-sans-bold text-[15px] text-foreground">{SECTION_LABEL[s]}</Text>
            <View className="flex-row flex-wrap gap-y-2.5">
              {ASSESSMENT_FIELDS.filter((f) => f.section === s && a.values[f.key] !== null).map(
                (f) => (
                  <View key={f.key} className={fontScale > 1.35 ? 'w-full' : 'w-1/2 pr-2'}>
                    <Text className="text-[13px] text-muted-foreground">{f.label}</Text>
                    <Text className="font-display text-[18px] text-foreground">
                      {formatMeasure(a.values[f.key], f.key)}
                      <Text className="text-[12px] text-muted-foreground">{` ${f.unit}`}</Text>
                    </Text>
                  </View>
                ),
              )}
            </View>
          </View>
        ))}
        {a.custom.length > 0 ? (
          <View className={`gap-2 ${surface.card} p-4`}>
            <Text className="font-sans-bold text-[15px] text-foreground">Pedidas pela equipe</Text>
            <View className="flex-row flex-wrap gap-y-2.5">
              {a.custom.map((c) => (
                <View
                  key={`${c.name}|${c.unit}`}
                  className={fontScale > 1.35 ? 'w-full' : 'w-1/2 pr-2'}
                >
                  <Text className="text-[13px] text-muted-foreground">{c.name}</Text>
                  <Text className="font-display text-[18px] text-foreground">
                    {formatMeasure(c.value)}
                    <Text className="text-[12px] text-muted-foreground">{` ${c.unit}`}</Text>
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
        {a.notes ? (
          <View className={`gap-1 ${surface.card} p-4`}>
            <Text className="text-[13px] text-muted-foreground">Observações</Text>
            <Text className="text-[15px] text-foreground">{a.notes}</Text>
          </View>
        ) : null}
        <Button variant={a.confirmed ? 'danger' : 'text'} onPress={askRemove}>
          {a.confirmed ? 'Apagar avaliação' : 'Descartar'}
        </Button>
      </View>
    </Screen>
  );
}
