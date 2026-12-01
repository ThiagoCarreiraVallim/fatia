import { useEffect } from 'react';
import { Linking, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { CHECKIN_VISIBILITY_NOTE, checkinResultLine, type CheckinResult } from '@fatia/api-client';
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
    </View>
  );
}

const CORNER = 56;
const corner = (pos: 'tl' | 'tr' | 'bl' | 'br') => ({
  position: 'absolute' as const,
  width: CORNER,
  height: CORNER,
  borderColor: colors.primary,
  ...(pos[0] === 't' ? { top: 0, borderTopWidth: 5 } : { bottom: 0, borderBottomWidth: 5 }),
  ...(pos[1] === 'l' ? { left: 0, borderLeftWidth: 5 } : { right: 0, borderRightWidth: 5 }),
  ...(pos === 'tl' ? { borderTopLeftRadius: 28 } : null),
  ...(pos === 'tr' ? { borderTopRightRadius: 28 } : null),
  ...(pos === 'bl' ? { borderBottomLeftRadius: 28 } : null),
  ...(pos === 'br' ? { borderBottomRightRadius: 28 } : null),
});

/**
 * A moldura da Al-S5: um quadrado com os quatro cantos verdes e, enquanto o
 * QR vai para a API, a linha de leitura descendo.
 */
export function QrFrame({ reading, children }: { reading: boolean; children: React.ReactNode }) {
  const y = useSharedValue(0);
  useEffect(() => {
    if (!reading) {
      y.value = 0;
      return;
    }
    y.value = withRepeat(
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  }, [reading, y]);
  const line = useAnimatedStyle(() => ({ top: `${12 + y.value * 76}%` }));
  return (
    <View className="aspect-square w-full max-w-[280px] self-center">
      <View className="absolute inset-0 overflow-hidden rounded-[28px] bg-card">{children}</View>
      {(['tl', 'tr', 'bl', 'br'] as const).map((p) => (
        <View key={p} pointerEvents="none" style={corner(p)} />
      ))}
      {reading ? (
        <Animated.View
          pointerEvents="none"
          className="absolute left-3 right-3 h-0.5 bg-primary"
          style={[line, { shadowColor: colors.primary, shadowOpacity: 0.8, shadowRadius: 6 }]}
        />
      ) : null}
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
    <View className="items-center gap-3 rounded-[28px] bg-card px-6 pb-5 pt-6">
      <Animated.View
        entering={ZoomIn.springify().damping(12).reduceMotion(ReduceMotion.System)}
        className="h-16 w-16 items-center justify-center rounded-full bg-primary"
      >
        <Icon name="check" size={30} color={colors.primaryForeground} />
      </Animated.View>
      <Text accessibilityRole="header" className="text-center font-display text-h2 text-foreground">
        {checkinResultTitle(result)}
      </Text>
      <Text className="text-center text-b3 text-muted-foreground">{checkinResultLine(result)}</Text>
      <Text className="text-center text-xs text-faint">{CHECKIN_VISIBILITY_NOTE}</Text>
      <View className="w-full gap-1 pt-1">
        <Button size="xl" onPress={() => router.replace('/workout')}>
          Começar treino de hoje
        </Button>
        <Button variant="ghost" onPress={leave}>
          Agora não
        </Button>
      </View>
    </View>
  );
}
