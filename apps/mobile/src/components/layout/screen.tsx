import { useState, type ReactNode, type Ref } from 'react';
import { RefreshControl, type ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused, useRoute } from 'expo-router';
import { useKeyboardOverlap } from '@/chat/use-keyboard-overlap';
import { PageFocus } from './page-focus';
import { useTopBarHeight, TopBar, useTopBarVisible } from './top-bar';
import { useBottomChrome, useChromeScrollHandler } from './bottom-nav';
import {
  activeWorkoutHeight,
  ACTIVE_WORKOUT_BAR_HEIGHT,
  screenBars,
  screenBottomPadding,
  footerExtraSpace,
  footerLift,
} from './bottom-space';
import { statusBarScrimHeight } from './status-bar-scrim';
import { StatusBarScrim } from './status-bar-scrim-view';
import { useAnyDrawerOpen } from '@/components/ui/drawer';
import { colors } from '@/theme/colors';
import { dockedActionBottom, dockedActionReserve } from '@fatia/api-client';

/**
 * Moldura das telas autenticadas.
 *
 * Reserva o espaço da bottom nav e da barra de topo — as duas são `absolute`,
 * e sem o padding o conteúdo passa por baixo delas. O Início não tem barra no
 * topo: só a área segura e um respiro, como o `pt-4` do `<main>` do PWA.
 *
 * `onRefresh` liga o pull-to-refresh, que a #123 pede como ganho nativo e que o
 * PWA não tem.
 */
export function Screen({
  children,
  title,
  onBack,
  actions,
  onRefresh,
  refreshing = false,
  scroll = true,
  scrollRef,
  footer,
}: {
  children: ReactNode;
  /** Só para tela dinâmica (nome do plano…); o título fixo vem do mapa de rotas. */
  title?: string;
  /** Intercepta a seta de voltar — ver `TopBar`. */
  onBack?: () => void;
  /** Botões à direita na barra de topo. */
  actions?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Desligue quando a tela tiver a própria lista rolável (FlatList). */
  scroll?: boolean;
  /** Atalhos locais para conteúdo mais abaixo na mesma tela. */
  scrollRef?: Ref<ScrollView>;
  /**
   * O botão de ação preso embaixo (Al-T6 "Novo plano", Al-T7 "Iniciar", Al-T19
   * "Criar plano"): 14 px acima da barra, ou a 22 px do fim sem ela. O conteúdo
   * reserva o espaço dele para o último item não ficar atrás.
   */
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { hasBar, ...dock } = screenBars(useRoute().name, useTopBarVisible(), useBottomChrome());
  const drawerOpen = useAnyDrawerOpen();
  const barHeight = useTopBarHeight();
  const paddingTop = insets.top + (hasBar ? barHeight : 16);
  // Sem barra de topo (as abas), o rolado não pode passar sob o relógio (#501).
  const scrim = statusBarScrimHeight({ safeTop: insets.top, hasTopBar: hasBar });
  const [footerHeight, setFooterHeight] = useState(0);
  const focused = useIsFocused();
  const { ref: viewport, overlap } = useKeyboardOverlap(Boolean(footer) && focused && !drawerOpen);
  const { fontScale } = useWindowDimensions();
  const workoutExtra = dock.workoutBar
    ? activeWorkoutHeight(fontScale) - ACTIVE_WORKOUT_BAR_HEIGHT
    : 0;
  const lift = footerLift(overlap, insets.bottom, dock, workoutExtra);
  const footerBottom = insets.bottom + dockedActionBottom(dock) + workoutExtra + lift;
  const paddingBottom =
    workoutExtra +
    (footer
      ? insets.bottom + lift + dockedActionReserve(dock) + footerExtraSpace(footerHeight)
      : screenBottomPadding({ safeBottom: insets.bottom, ...dock }));
  // A barra de abas desce ao rolar e volta ao subir ou parar (item 4).
  // O deslocamento alimenta a faixa da barra de status, que só aparece depois de rolar.
  const scrollY = useSharedValue(0);
  const onScroll = useChromeScrollHandler(scrollY);
  const body = scroll ? (
    <Animated.ScrollView
      className="flex-1"
      ref={scrollRef}
      onScroll={onScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      style={lift ? { marginBottom: footerBottom + footerHeight } : undefined}
      contentContainerStyle={{ paddingTop, paddingBottom: lift ? 24 : paddingBottom }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primaryText}
            colors={[colors.primaryText]}
            progressViewOffset={paddingTop}
          />
        ) : undefined
      }
    >
      {children}
    </Animated.ScrollView>
  ) : (
    <View className="flex-1" style={{ paddingTop, paddingBottom }}>
      {children}
    </View>
  );

  return (
    <PageFocus covered={drawerOpen}>
      <View
        ref={viewport}
        className="flex-1 bg-background"
        collapsable={false}
        pointerEvents={drawerOpen ? 'none' : 'auto'}
        accessibilityElementsHidden={drawerOpen}
        importantForAccessibility={drawerOpen ? 'no-hide-descendants' : 'auto'}
      >
        {body}
        {footer ? (
          <View
            onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
            style={{ bottom: footerBottom }}
            className="absolute inset-x-4 flex-row items-center gap-2"
          >
            {footer}
          </View>
        ) : null}
        <StatusBarScrim height={scrim} scrollY={scrollY} />
        {hasBar && <TopBar title={title} onBack={onBack} actions={actions} />}
      </View>
    </PageFocus>
  );
}
