import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Check, Shield, X } from 'lucide-react-native';
import { Text } from '@/components/ui/text';
import { formatElapsed } from '@/chat/dictation-machine';
import { colors } from '@/theme/colors';

/**
 * As barras do ditado que ficam no lugar do campo (prancha Al-M17, #519): gravando (ponto
 * pulsando, tempo, onda, Cancelar e Parar) e transcrevendo (spinner e "Transcrevendo…").
 * Com "reduzir movimento" do sistema, tudo fica parado.
 */

/** As alturas das dez barras da onda, como na prancha. */
const WAVE = [0.4, 0.8, 0.55, 1, 0.65, 0.3, 0.75, 0.45, 0.9, 0.35];
const WAVE_HEIGHT = 22;
const enter = FadeInDown.duration(450).reduceMotion(ReduceMotion.System);

function useLoop(duration: number, delay = 0, reverse = false) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, {
          duration,
          easing: reverse ? Easing.inOut(Easing.quad) : Easing.linear,
          reduceMotion: ReduceMotion.System,
        }),
        -1,
        reverse,
        undefined,
        ReduceMotion.System,
      ),
      ReduceMotion.System,
    );
    return () => cancelAnimation(v);
  }, [delay, duration, reverse, v]);
  return v;
}

/** O ponto vermelho com o anel que se expande (o `pulse` do canvas). */
function PulseDot() {
  const t = useLoop(1600);
  const ring = useAnimatedStyle(() => ({
    opacity: 0.6 * (1 - t.value),
    transform: [{ scale: 1 + 1.4 * t.value }],
  }));
  return (
    <View className="h-2.5 w-2.5">
      <Animated.View
        style={[
          { position: 'absolute', inset: 0, borderRadius: 5, backgroundColor: colors.danger },
          ring,
        ]}
      />
      <View style={{ flex: 1, borderRadius: 5, backgroundColor: colors.danger }} />
    </View>
  );
}

function WaveBar({ height, index }: { height: number; index: number }) {
  const t = useLoop(520 + (index % 3) * 90, index * 60, true);
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleY: height * (0.45 + 0.55 * t.value) }],
  }));
  return (
    <Animated.View
      style={[
        {
          flex: 1,
          height: WAVE_HEIGHT,
          borderRadius: 3,
          opacity: 0.85,
          backgroundColor: colors.danger,
          transformOrigin: 'bottom',
        },
        style,
      ]}
    />
  );
}

function Elapsed({ startedAt }: { startedAt: number | null }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (startedAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [startedAt]);
  const label = formatElapsed(startedAt === null ? 0 : now - startedAt);
  return (
    <Text
      accessibilityLabel={`Gravando, ${label}`}
      className="font-sans-bold text-[15px]"
      style={{ color: colors.danger, fontVariant: ['tabular-nums'] }}
    >
      {label}
    </Text>
  );
}

/** O aviso de que a voz não fica guardada, acima da barra. */
export function DictationPrivacyNote() {
  return (
    <View className="flex-row items-center justify-center gap-2">
      <Shield size={14} color={colors.mutedForeground} />
      <Text className="text-xs text-muted-foreground">O áudio vira texto e é descartado.</Text>
    </View>
  );
}

export function RecordingBar({
  startedAt,
  ready,
  onCancel,
  onStop,
}: {
  startedAt: number | null;
  /** `false` enquanto o gravador prepara: a barra já aparece, Parar e Cancelar esperam. */
  ready: boolean;
  onCancel: () => void;
  onStop: () => void;
}) {
  // Sem live region na barra: o tempo muda a cada segundo, o TalkBack o leria sem parar e a fala
  // dele entraria na gravação. A entrada no estado é anunciada uma vez só.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility('Gravando. Toque em Parar para transcrever.');
  }, []);
  return (
    <Animated.View
      entering={enter}
      className="h-14 flex-row items-center gap-2 rounded-full pl-[18px] pr-1.5"
      style={{ backgroundColor: `${colors.danger}1F` }}
    >
      <PulseDot />
      <Elapsed startedAt={startedAt} />
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="flex-1 flex-row items-end gap-[3px]"
        style={{ height: WAVE_HEIGHT }}
      >
        {WAVE.map((h, i) => (
          <WaveBar key={i} height={h} index={i} />
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cancelar o ditado"
        disabled={!ready}
        hitSlop={4}
        onPress={onCancel}
        className="h-11 w-11 items-center justify-center rounded-full active:opacity-70"
      >
        <X size={16} color={colors.foreground} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Parar e transcrever"
        disabled={!ready}
        onPress={onStop}
        className="h-11 w-11 items-center justify-center rounded-full active:opacity-80"
        style={{ backgroundColor: colors.danger, opacity: ready ? 1 : 0.6 }}
      >
        <Check size={16} color="#ffffff" strokeWidth={2.5} />
      </Pressable>
    </Animated.View>
  );
}

export function TranscribingBar() {
  const t = useLoop(1000);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${t.value * 360}deg` }] }));
  return (
    <Animated.View
      entering={enter}
      accessibilityLiveRegion="polite"
      accessibilityState={{ busy: true }}
      className="h-14 flex-row items-center gap-3 rounded-full bg-card px-[18px]"
    >
      <Animated.View
        style={[
          {
            width: 16,
            height: 16,
            borderRadius: 8,
            borderWidth: 2,
            borderColor: colors.surface3,
            borderTopColor: colors.primary,
          },
          spin,
        ]}
      />
      <Text className="text-sm text-muted-foreground">Transcrevendo…</Text>
    </Animated.View>
  );
}
