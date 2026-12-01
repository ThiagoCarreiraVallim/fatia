import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronRight, Dumbbell, X } from 'lucide-react-native';
import { inPersonApi } from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { apiMessage } from '@/components/org/org-panel';
import { EmptyState, ErrorState, LoadingState, useToast } from '@/components/ui';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';

/**
 * Começar a sessão presencial (#414, Pn-32): a equipe escolhe a sessão do plano
 * da aluna. Começar manda o aviso de aceite; dá para conduzir antes dele.
 */
export default function InPersonStartScreen() {
  const { groupId, membershipId } = useLocalSearchParams<{
    groupId: string;
    membershipId: string;
  }>();
  const router = useRouter();
  const toast = useToast();
  const planos = useQuery({
    queryKey: ['in-person', membershipId, 'plans'],
    queryFn: () => inPersonApi.plans(membershipId),
  });
  const comecar = useMutation({
    mutationFn: (planId: string) => inPersonApi.start(membershipId, planId),
    onSuccess: (s) => router.replace(`/org/${groupId}/members/${membershipId}/in-person/${s.id}`),
    onError: (e) => toast.show({ message: apiMessage(e, 'Não deu para começar agora.') }),
  });

  return (
    <Screen>
      <View className="gap-4 px-5 pb-6">
        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            onPress={() => router.back()}
            className="h-11 w-11 items-center justify-center rounded-2xl bg-card active:opacity-80"
          >
            <X size={20} color={colors.foreground} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-lg font-semibold text-foreground">Sessão presencial</Text>
            <Text className="text-sm text-muted-foreground">Escolha a sessão do plano</Text>
          </View>
        </View>
        {planos.isPending ? <LoadingState label="Carregando os planos…" /> : null}
        {planos.isError ? (
          <ErrorState error={planos.error} onRetry={() => void planos.refetch()} />
        ) : null}
        {planos.data && planos.data.length === 0 ? (
          <EmptyState
            title="Nenhum plano de treino"
            description="Envie um plano antes de conduzir a sessão presencial."
          />
        ) : null}
        {planos.data?.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`${p.name}, sessão ${p.nextSessionNumber}`}
            disabled={comecar.isPending}
            onPress={() => comecar.mutate(p.id)}
            className="min-h-[64px] flex-row items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 active:opacity-80"
          >
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-primary-soft">
              <Dumbbell size={18} color={colors.primaryText} />
            </View>
            <View className="flex-1">
              <Text className="text-base font-semibold text-foreground">{p.name}</Text>
              <Text className="text-sm text-muted-foreground">
                {`sessão ${p.nextSessionNumber} · ${p.exercises} exercícios`}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.mutedForeground} />
          </Pressable>
        ))}
        <Text className="text-center text-xs text-muted-foreground">
          A pessoa recebe um aviso para aceitar. Sem o aceite, nada entra no histórico dela.
        </Text>
      </View>
    </Screen>
  );
}
