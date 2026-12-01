import { useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { checkinApi } from '@fatia/api-client';
import { CheckinResultView, QrCamera, QrFrame } from '@/components/checkin/checkin-parts';
import {
  CHECKIN_SCANNING,
  checkinReducer,
  type CheckinEvent,
  type CheckinState,
} from '@/components/checkin/checkin-flow';
import { Screen } from '@/components/layout/screen';
import { Button } from '@/components/ui';
import { Text } from '@/components/ui/text';
import { WEEK_KEY } from '@/components/week/week-view';

/**
 * Check-in por QR (#390, prancha Al-S5): a câmera lê o QR da recepção, que
 * renova a cada 30 s. QR de outra coisa avisa e segue lendo; o do Fatia vai à
 * API uma vez, e a câmera para até a resposta. Uma visita por dia por
 * comunidade: a segunda leitura diz que já estava registrada.
 */
export default function CheckinScreen() {
  const qc = useQueryClient();
  const [state, setState] = useState<CheckinState>(CHECKIN_SCANNING);
  /**
   * O estado em `ref` além do `state`: a câmera dispara a cada quadro, antes
   * do próximo render, e a trava de uma leitura por vez tem que valer já.
   */
  const current = useRef<CheckinState>(CHECKIN_SCANNING);

  const visit = useMutation({
    mutationFn: (qr: { groupId: string; token: string }) =>
      checkinApi.checkin(qr.groupId, qr.token),
    onSuccess: (result) => {
      dispatch({ type: 'succeeded', result });
      void qc.invalidateQueries({ queryKey: WEEK_KEY });
    },
    onError: (error) => dispatch({ type: 'failed', error }),
  });

  function dispatch(e: CheckinEvent) {
    const next = checkinReducer(current.current, e);
    if (next === current.current) return;
    current.current = next;
    setState(next);
    if (next.step === 'sending') visit.mutate({ groupId: next.groupId, token: next.token });
  }

  return (
    <Screen scroll={false}>
      <View className="flex-1 px-6 pb-4 pt-6">
        <Text
          accessibilityRole="header"
          className="pb-8 text-center font-display text-[17px] font-semibold text-foreground"
        >
          QR da recepção
        </Text>
        <QrFrame reading={state.step === 'sending'}>
          {state.step === 'failed' ? (
            <View className="flex-1 items-center justify-center gap-4 px-6">
              <Text accessibilityRole="alert" className="text-center text-b2 text-foreground">
                {state.message}
              </Text>
              <Button size="sm" onPress={() => dispatch({ type: 'rescan' })}>
                Ler de novo
              </Button>
            </View>
          ) : (
            <QrCamera
              active={state.step === 'scanning'}
              onRead={(raw) => dispatch({ type: 'scanned', raw })}
            />
          )}
        </QrFrame>
        <View className="gap-2 pt-5">
          {state.step === 'scanning' && state.notice ? (
            <Text accessibilityRole="alert" className="text-center text-sm text-warning">
              {state.notice}
            </Text>
          ) : null}
          {state.step === 'sending' ? (
            <Text
              accessibilityLiveRegion="polite"
              className="text-center text-sm text-muted-foreground"
            >
              Registrando a visita…
            </Text>
          ) : (
            <Text className="text-center text-xs text-muted-foreground">
              Aponte para o QR da recepção. Ele renova a cada 30 segundos.
            </Text>
          )}
        </View>
        {state.step === 'done' ? (
          <Animated.View
            entering={SlideInDown.springify().damping(18).reduceMotion(ReduceMotion.System)}
            className="absolute bottom-3 left-3 right-3"
          >
            <CheckinResultView result={state.result} />
          </Animated.View>
        ) : null}
      </View>
    </Screen>
  );
}
