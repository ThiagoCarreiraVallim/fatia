import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { statusBarScrimOpacity } from './status-bar-scrim';

/**
 * A faixa com o fundo da tela atrás da barra de status (#501). Aparece só depois que a tela
 * rola: no topo ela fica invisível e não cobre o spinner do "puxar para atualizar".
 */
export function StatusBarScrim({
  height,
  scrollY,
}: {
  height: number;
  scrollY: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({ opacity: statusBarScrimOpacity(scrollY.value) }));
  if (height <= 0) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ height }, style]}
      className="absolute inset-x-0 top-0 z-40 bg-background"
    />
  );
}
