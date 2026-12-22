import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type ComponentRef,
  type RefObject,
} from 'react';
import {
  AccessibilityInfo,
  Pressable,
  TextInput,
  type PressableProps,
  type View,
} from 'react-native';
import { useIsFocused } from 'expo-router';
import { duration, motionMs } from '@fatia/design';
import { useReducedMotion } from '@/theme/motion';
import { Text, type TextProps } from '@/components/ui/text';
import { acceptPagePress } from './page-intent';

type Target = Parameters<typeof AccessibilityInfo.sendAccessibilityEvent>[0];

const Origin = createContext<RefObject<RefObject<Target | null> | null> | null>(null);
const Visible = createContext(true);

/** Referências locais à tela. Ao desmontar a tela, o destino do foco morre com ela. */
export function PageFocus({ covered, children }: { covered: boolean; children: ReactNode }) {
  const originRef = useRef<RefObject<Target | null> | null>(null);
  const focused = useIsFocused();
  return (
    <Origin.Provider value={originRef}>
      <Visible.Provider value={focused && !covered}>{children}</Visible.Provider>
    </Origin.Provider>
  );
}

export function usePageLink(onPress: () => void) {
  const originRef = useContext(Origin);
  const ref = useRef<View>(null);
  const last = useRef<number | null>(null);
  return {
    ref,
    onPress: () => {
      const now = Date.now();
      if (!acceptPagePress(last.current, now)) return;
      last.current = now;
      if (originRef) originRef.current = ref;
      onPress();
    },
  };
}

/** O vínculo precisa consumir a origem de dentro do Screen, inclusive em listas. */
export function PageLink({
  onPress,
  ...props
}: Omit<PressableProps, 'onPress' | 'accessibilityRole'> & { onPress: () => void }) {
  const link = usePageLink(onPress);
  return <Pressable {...props} accessibilityRole="link" {...link} />;
}

/** Na ida lê o título. Na volta prefere o controle que abriu a tela ou a folha. */
export function PageHeading(props: TextProps) {
  const visible = useContext(Visible);
  const originRef = useContext(Origin);
  const ref = useRef<ComponentRef<typeof Text>>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const timer = setTimeout(
      () => {
        const source = originRef?.current;
        if (originRef) originRef.current = null;
        void AccessibilityInfo.isScreenReaderEnabled().then((reader) => {
          const target = source?.current ?? ref.current;
          if (!cancelled && reader && target && !TextInput.State.currentlyFocusedInput()) {
            AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
          }
        });
      },
      motionMs(duration.tabSwitch, reduced),
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [originRef, reduced, visible]);
  return <Text {...props} accessibilityRole="header" ref={ref} />;
}
