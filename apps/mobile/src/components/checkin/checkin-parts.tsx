import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  CHECKIN_VISIBILITY_NOTE,
  checkinResultLine,
  type CheckinResult,
} from '@fatia/api-client';
import { Button } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';
import { checkinResultTitle } from './checkin-flow';

/**
 * A câmera lendo o QR da recepção (Al-S5). É o `CameraView` do `expo-camera`,
 * o mesmo do leitor de código de barras, que já roda no Expo Go. Só entrega o
 * texto lido; quem decide é o `checkinReducer`.
 */
export function QrCamera({ onRead, active }: { onRead: (raw: string) => void; active: boolean }) {
  const [permission, requestPermission] = useCameraPermissions();

  if (!permission) {
    return (
      <View className="flex-1 items-center justify-center px-8">
        <Text className="text-center text-sm text-muted-foreground">Preparando a câmera…</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View className="flex-1 items-center justify-center gap-4 px-8">
        <Icon name="camera" size={28} color={colors.mutedForeground} />
        <Text className="text-center text-base font-medium text-foreground">
          O check-in precisa da câmera
        </Text>
        <Text className="text-center text-sm text-muted-foreground">
          Ela só lê o QR da recepção. Nenhuma foto é tirada ou guardada.
        </Text>
        {permission.canAskAgain ? (
          <Button onPress={() => void requestPermission()}>Permitir câmera</Button>
        ) : (
          <>
            <Text className="text-center text-sm text-muted-foreground">
              A permissão foi negada. Libere a câmera para o Fatia nos ajustes do aparelho.
            </Text>
            <Button variant="outline" onPress={() => void Linking.openSettings()}>
              Abrir ajustes
            </Button>
          </>
        )}
      </View>
    );
  }

  return (
    <View className="flex-1">
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        // `undefined` desliga a leitura de fato (ver `BarcodeCamera`).
        onBarcodeScanned={active ? ({ data }) => onRead(data) : undefined}
      />
      <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
        <View className="h-60 w-60 rounded-card border-[3px] border-primary" />
      </View>
    </View>
  );
}

/**
 * O resultado (Al-S5): "Visita registrada", a linha da academia e o aviso de
 * que a visita é registro da academia (ADR 052). Serve à câmera e ao link.
 */
export function CheckinResultView({ result }: { result: CheckinResult }) {
  const router = useRouter();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <View className="gap-4">
      <View className="items-center gap-3 rounded-card bg-card px-5 py-6">
        <View className="h-14 w-14 items-center justify-center rounded-full bg-primary">
          <Icon name="check" size={28} color={colors.primaryForeground} />
        </View>
        <Text accessibilityRole="header" className="text-center font-display text-h2 text-foreground">
          {checkinResultTitle(result)}
        </Text>
        <Text className="text-center text-b2 text-muted-foreground">
          {checkinResultLine(result)}
        </Text>
      </View>
      <Text className="text-xs text-faint">{CHECKIN_VISIBILITY_NOTE}</Text>
      <Button size="xl" onPress={() => router.replace('/workout')}>
        Começar treino de hoje
      </Button>
      <Button variant="ghost" onPress={leave}>
        Agora não
      </Button>
    </View>
  );
}
