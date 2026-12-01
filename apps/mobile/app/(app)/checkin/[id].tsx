import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { checkinApi, INVALID_QR_MESSAGE } from '@fatia/api-client';
import { CheckinResultView } from '@/components/checkin/checkin-parts';
import { checkinErrorMessage, checkinFromLink } from '@/components/checkin/checkin-flow';
import { Screen } from '@/components/layout/screen';
import { Button, LoadingState } from '@/components/ui';
import { Text } from '@/components/ui/text';

/**
 * O QR da recepção lido pela câmera do celular, fora do app: o link
 * `/checkin/<comunidade>?t=<token>` abre aqui (link universal ou
 * `fatia://checkin/...`) e registra a visita direto, com o mesmo resultado da
 * câmera do app. Fica no `(app)`: sem sessão, o layout leva ao login.
 */
export default function CheckinLinkScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; t?: string }>();
  const link = checkinFromLink(params);

  // Uma leitura por link: o `useQuery` não repete o POST ao voltar para a tela.
  const visit = useQuery({
    queryKey: ['checkin', 'link', link?.groupId, link?.token],
    queryFn: () => checkinApi.checkin(link!.groupId, link!.token),
    enabled: link !== null,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });

  const failure = !link
    ? INVALID_QR_MESSAGE
    : visit.isError
      ? checkinErrorMessage(visit.error)
      : null;

  return (
    <Screen>
      <View className="px-6 pb-6 pt-2">
        {failure ? (
          <View className="items-center gap-4 py-10">
            <Text accessibilityRole="alert" className="text-center text-base text-foreground">
              {failure}
            </Text>
            <Button onPress={() => router.replace('/checkin')}>Ler de novo</Button>
          </View>
        ) : visit.data ? (
          <CheckinResultView result={visit.data} />
        ) : (
          <LoadingState label="Registrando a visita…" />
        )}
      </View>
    </Screen>
  );
}
