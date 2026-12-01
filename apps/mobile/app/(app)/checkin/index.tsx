import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { checkinApi } from '@fatia/api-client';
import { CheckinResultView, QrCamera } from '@/components/checkin/checkin-parts';
import {
  CHECKIN_SCANNING,
  checkinReducer,
  type CheckinEvent,
  type CheckinState,
} from '@/components/checkin/checkin-flow';
import { Screen } from '@/components/layout/screen';
import { Button, LoadingState } from '@/components/ui';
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
    mutationFn: (qr: { groupId: string; token: string }) => checkinApi.checkin(qr.groupId, qr.token),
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

  if (state.step === 'done') {
    return (
      <Screen>
        <View className="px-6 pb-6 pt-2">
          <CheckinResultView result={state.result} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <View className="flex-1 px-5 pb-4 pt-2">
        <View className="flex-1 overflow-hidden rounded-[28px] border-[3px] border-primary bg-card">
          {state.step === 'failed' ? (
            <View className="flex-1 items-center justify-center gap-4 px-8">
              <Text accessibilityRole="alert" className="text-center text-base text-foreground">
                {state.message}
              </Text>
              <Button onPress={() => dispatch({ type: 'rescan' })}>Ler de novo</Button>
            </View>
          ) : (
            <QrCamera
              active={state.step === 'scanning'}
              onRead={(raw) => dispatch({ type: 'scanned', raw })}
            />
          )}
        </View>
        <View className="gap-2 pt-4">
          {state.step === 'sending' ? <LoadingState label="Registrando a visita…" /> : null}
          {state.step === 'scanning' && state.notice ? (
            <Text accessibilityRole="alert" className="text-center text-sm text-warning">
              {state.notice}
            </Text>
          ) : null}
          <Text className="text-center text-xs text-muted-foreground">
            Aponte para o QR da recepção. Ele renova a cada 30 segundos.
          </Text>
        </View>
      </View>
    </Screen>
  );
}
