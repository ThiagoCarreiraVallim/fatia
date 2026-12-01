import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react-native';
import { friendlyErrorMessage, inPersonRequestsApi } from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { Button, ErrorState, LoadingState, useToast } from '@/components/ui';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/**
 * O pedido da equipe para registrar a sessão presencial na conta (#414, Pn-32b),
 * aberto pelo aviso. Aceitar vale só para esta sessão; recusar apaga o que a
 * equipe registrou. Depois de salva, a sessão é da pessoa: ela apaga quando quiser.
 */
export default function InPersonRequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['in-person-request', id];
  const pedido = useQuery({ queryKey: key, queryFn: () => inPersonRequestsApi.get(id) });
  const fail = (e: unknown) =>
    toast.show({ message: friendlyErrorMessage(e, 'Não deu para responder agora.') });
  const aceitar = useMutation({
    mutationFn: () => inPersonRequestsApi.accept(id),
    onSuccess: (r) => qc.setQueryData(key, r),
    onError: fail,
  });
  const recusar = useMutation({
    mutationFn: () => inPersonRequestsApi.decline(id),
    onSuccess: (r) => qc.setQueryData(key, r),
    onError: fail,
  });

  const r = pedido.data;
  const vencido = r ? r.status === 'PENDING' && new Date(r.expiresAt) <= new Date() : false;
  return (
    <Screen>
      <View className="gap-4 px-5 pb-6">
        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            className="h-11 w-11 items-center justify-center rounded-2xl bg-card active:opacity-80"
          >
            <X size={20} color={colors.foreground} />
          </Pressable>
          <Text className="flex-1 text-lg font-semibold text-foreground">Sessão presencial</Text>
        </View>
        {pedido.isPending ? <LoadingState label="Abrindo o pedido…" /> : null}
        {pedido.isError ? (
          <ErrorState error={pedido.error} onRetry={() => void pedido.refetch()} />
        ) : null}
        {r ? (
          <View className="gap-4 rounded-3xl bg-card p-5">
            <Text className="text-xl font-semibold text-foreground">
              {`${r.professionalName} quer registrar esta sessão na sua conta`}
            </Text>
            <Text className="text-sm text-muted-foreground">
              {[r.planName, r.sessionNumber ? `sessão ${r.sessionNumber}` : null, r.groupName]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Text className="text-sm text-muted-foreground">
              {`Aceitando, o treino que ${r.professionalName} registrar hoje entra no seu histórico, marcado como registrado por ${r.professionalName}. Vale só para esta sessão, e você pode apagar depois como qualquer treino seu.`}
            </Text>
            {r.status === 'PENDING' && !vencido ? (
              <View className="gap-2">
                <Button size="xl" disabled={aceitar.isPending} onPress={() => aceitar.mutate()}>
                  Aceitar
                </Button>
                <Button
                  size="xl"
                  variant="outline"
                  disabled={recusar.isPending}
                  onPress={() => recusar.mutate()}
                >
                  Recusar
                </Button>
              </View>
            ) : null}
            {r.status === 'ACCEPTED' && r.acceptedAt ? (
              <View className="gap-2">
                <View className="flex-row items-center gap-2">
                  <Check size={18} color={colors.primaryText} />
                  <Text className="text-sm font-semibold text-foreground">
                    {`Você aceitou às ${hora(r.acceptedAt)}`}
                  </Text>
                </View>
                <Button
                  variant="outline"
                  disabled={recusar.isPending}
                  onPress={() => recusar.mutate()}
                >
                  Desfazer o aceite
                </Button>
              </View>
            ) : null}
            {r.status === 'SAVED' ? (
              <Text className="text-sm font-semibold text-foreground">
                Salva no seu histórico. Está em Treino.
              </Text>
            ) : null}
            {r.status === 'DECLINED' ? (
              <Text className="text-sm font-semibold text-foreground">
                Você recusou. Nada entrou no seu histórico.
              </Text>
            ) : null}
            {r.status === 'CANCELED' || vencido ? (
              <Text className="text-sm font-semibold text-foreground">
                Este pedido venceu ou foi cancelado.
              </Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
