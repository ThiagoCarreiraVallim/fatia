import { useCallback, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Text } from '@/components/ui/text';
import * as ImagePicker from 'expo-image-picker';
import { ArrowUp, Camera, ListPlus, Mic, Square, X } from 'lucide-react-native';
import type { LocalChatPhoto, QueuedChatMessage } from '@/chat/chat-session';
import { cn, useToast } from '@/components/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useDictation } from '@/chat/dictation';
import { AI_CONSENT_KEY } from '@/chat/ai-consent';
import { colors } from '@/theme/colors';
import { RecordingBar, TranscribingBar } from './dictation-bar';

/** O teto do agente por mensagem (`MAX_FOTOS_POR_MENSAGEM`). */
const MAX_FOTOS = 3;
/** O agente recusa acima de 4 000 caracteres; o campo para antes. */
const MAX_CARACTERES = 4000;

/**
 * O campo de mensagem. A câmera manda a foto para a conversa num passo (#482): tocar abre a
 * câmera e a foto sai na hora, com o que estiver escrito no campo; segurar abre a galeria (até
 * três). Foto vai em JPEG recomprimido (`quality: 0.6`), sem EXIF, e é guardada no bucket
 * (ADR 046); a API a reprocessa no `confirm` (reduz a 1280 px e tira metadado de novo). O ditado
 * devolve o texto para o campo e não envia nada.
 *
 * Com a resposta correndo, o texto vai para a fila (`onQueue`) e sai sozinho
 * quando a conversa fica livre. Foto não entra na fila (a câmera fica apagada): ela sobe para o
 * bucket na hora do envio, e guardada aqui ficaria presa ao app aberto.
 */
export function Composer({
  running,
  disabled,
  photosEnabled,
  dictationEnabled,
  queue,
  queuePaused = false,
  onSendQueued,
  quote,
  onDismissQuote,
  onSend,
  onQueue,
  onDequeue,
  onStop,
  blockedPlaceholder,
}: {
  running: boolean;
  disabled: boolean;
  /** O campo travado por um motivo que a pessoa precisa ler ("Volta amanhã", Al-M11). */
  blockedPlaceholder?: string;
  photosEnabled: boolean;
  dictationEnabled: boolean;
  queue: QueuedChatMessage[];
  /** A última resposta falhou: nada sai sozinho; cada item tem "Enviar" e "Descartar". */
  queuePaused?: boolean;
  onSendQueued?: (id: string) => void;
  /** O trecho citado, que vai na frente da próxima mensagem (`ChatSession.setQuote`). */
  quote: string | null;
  onDismissQuote: () => void;
  onSend: (text: string, photos: LocalChatPhoto[]) => void;
  onQueue: (text: string) => void;
  onDequeue: (id: string) => void;
  onStop: () => void;
}) {
  const toast = useToast();
  const [texto, setTexto] = useState('');
  // "Confira e envie" (Al-M17): o texto ditado está no campo esperando a pessoa ler e mandar.
  const [reviewing, setReviewing] = useState(false);
  const lastDictated = useRef<string | null>(null);
  const onDictated = useCallback((dictated: string) => {
    setTexto((t) => {
      // "Gravar de novo" com o texto ditado intocado troca o ditado; editado, soma no fim.
      const base = t === lastDictated.current ? '' : t;
      const next = base.trim() ? `${base.trimEnd()} ${dictated}` : dictated;
      lastDictated.current = next;
      return next;
    });
    setReviewing(true);
  }, []);
  const changeText = (next: string) => {
    setTexto(next);
    if (!next.trim()) setReviewing(false);
  };
  const clearText = () => {
    setTexto('');
    setReviewing(false);
    lastDictated.current = null;
  };
  const queryClient = useQueryClient();
  // O aceite caiu (403): relê os aceites e o cartão do aceite volta no lugar do campo.
  const onConsentLost = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: AI_CONSENT_KEY }),
    [queryClient],
  );
  const dictation = useDictation(onDictated, onConsentLost);
  const dictating = dictation.state !== 'idle';

  const podeEnviar = !disabled && !running && texto.trim().length > 0;
  const podeFoto = !disabled && !running;
  // "Gravar de novo" entra ao lado da câmera quando o texto ditado está para conferir.
  const canRedictate = reviewing && dictationEnabled && !running;

  const podeEnfileirar = !disabled && running && texto.trim().length > 0;

  const enfileirar = () => {
    if (!podeEnfileirar) return;
    onQueue(texto);
    clearText();
  };

  const send = (fotos: LocalChatPhoto[] = []) => {
    if (fotos.length ? !podeFoto : !podeEnviar) return;
    onSend(texto, fotos);
    clearText();
  };

  const sendPhoto = async (fonte: 'camera' | 'galeria') => {
    const opcoes: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      base64: true,
      quality: 0.6,
      exif: false,
      ...(fonte === 'galeria' ? { allowsMultipleSelection: true, selectionLimit: MAX_FOTOS } : {}),
    };
    if (fonte === 'camera') {
      const p = await ImagePicker.requestCameraPermissionsAsync();
      if (!p.granted) {
        toast.show({
          message: 'Câmera bloqueada. Libere nos ajustes, ou segure o botão para usar a galeria.',
        });
        return;
      }
    }
    const r =
      fonte === 'camera'
        ? await ImagePicker.launchCameraAsync(opcoes)
        : await ImagePicker.launchImageLibraryAsync(opcoes);
    if (r.canceled) return;
    const fotos = r.assets
      .filter((a) => a.base64)
      .slice(0, MAX_FOTOS)
      .map((a) => ({ uri: a.uri, data: a.base64! }));
    if (fotos.length) send(fotos);
  };

  return (
    <View className="gap-2 border-t border-border bg-background px-3 pt-2 pb-2">
      {dictation.error ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          className="flex-row items-center gap-2 rounded-xl py-2 pl-3 pr-2"
          style={{ backgroundColor: `${colors.danger}1A` }}
        >
          <Text className="flex-1 text-xs text-foreground">{dictation.error}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar o aviso do ditado"
            hitSlop={8}
            onPress={dictation.dismissError}
          >
            <X size={14} color={colors.mutedForeground} />
          </Pressable>
        </View>
      ) : null}
      {queue.length ? (
        <View className="gap-1" accessibilityLabel="Mensagens na fila">
          {queuePaused ? (
            <Text className="text-xs text-muted-foreground">
              A resposta anterior falhou. Estas ficaram esperando você:
            </Text>
          ) : null}
          {queue.map((item, i) => (
            <View
              key={item.id}
              className="flex-row items-center gap-2 rounded-xl border border-dashed border-border px-3 py-1.5"
            >
              <Text className="flex-1 text-xs text-muted-foreground" numberOfLines={1}>
                {item.text}
              </Text>
              {queuePaused ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Enviar a mensagem ${i + 1}`}
                    disabled={running}
                    className="min-h-11 min-w-11 items-center justify-center"
                    onPress={() => onSendQueued?.(item.id)}
                  >
                    <Text className="text-xs font-semibold text-primary-text">Enviar</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Descartar a mensagem ${i + 1}`}
                    className="min-h-11 min-w-11 items-center justify-center"
                    onPress={() => onDequeue(item.id)}
                  >
                    <Text className="text-xs text-muted-foreground">Descartar</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Tirar da fila a mensagem ${i + 1}`}
                  className="min-h-11 min-w-11 items-center justify-center"
                  onPress={() => onDequeue(item.id)}
                >
                  <X size={14} color={colors.mutedForeground} />
                </Pressable>
              )}
            </View>
          ))}
        </View>
      ) : null}
      {quote ? (
        <View className="flex-row items-start gap-2">
          <Text
            numberOfLines={3}
            accessibilityLabel={`Trecho citado: ${quote}`}
            className="flex-1 border-l-2 border-primary pl-2.5 text-xs text-muted-foreground"
          >
            {quote}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tirar a citação"
            hitSlop={8}
            onPress={onDismissQuote}
          >
            <X size={14} color={colors.mutedForeground} />
          </Pressable>
        </View>
      ) : null}
      {dictating ? (
        // Prancha Al-M17: a barra do ditado fica no lugar do campo. O aviso de descarte da voz
        // fica só na política de privacidade (#522).
        <View className="gap-3 pb-1">
          {dictation.state === 'transcribing' ? (
            <TranscribingBar />
          ) : (
            <RecordingBar
              startedAt={dictation.startedAt}
              ready={dictation.state === 'recording'}
              onCancel={() => void dictation.cancel()}
              onStop={() => void dictation.stop()}
            />
          )}
        </View>
      ) : (
        <>
          {reviewing ? (
            <Text
              accessibilityLiveRegion="polite"
              className="self-end pr-1 text-xs text-muted-foreground"
            >
              Confira e envie
            </Text>
          ) : null}
          <View className="flex-row items-end gap-2">
            {/* A câmera fica dentro do campo, com a borda verde (prancha Al-M20). Com o texto
            ditado, a borda acende e o "Gravar de novo" (Al-M17) entra ao lado da câmera, sem
            tirá-la: a foto com o texto ditado como legenda continua possível. */}
            <View
              className={cn(
                'min-h-11 flex-1 flex-row items-end rounded-3xl bg-card',
                reviewing ? 'border-[1.5px] border-primary' : 'border border-primary/35',
              )}
            >
              {canRedictate ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Gravar de novo"
                  disabled={disabled}
                  onPress={() => void dictation.start()}
                  className="h-11 w-11 items-center justify-center"
                >
                  <Mic size={20} color={colors.mutedForeground} />
                </Pressable>
              ) : null}
              {photosEnabled ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Tirar foto e mandar"
                  accessibilityHint="Segure para escolher da galeria"
                  accessibilityActions={[{ name: 'longpress', label: 'Escolher da galeria' }]}
                  onAccessibilityAction={(e) => {
                    if (e.nativeEvent.actionName === 'longpress') void sendPhoto('galeria');
                  }}
                  disabled={!podeFoto}
                  onPress={() => void sendPhoto('camera')}
                  onLongPress={() => void sendPhoto('galeria')}
                  className={cn('h-11 w-11 items-center justify-center', !podeFoto && 'opacity-40')}
                >
                  <Camera size={20} color={colors.mutedForeground} />
                </Pressable>
              ) : null}
              <TextInput
                accessibilityLabel="Mensagem para o Fatia"
                value={texto}
                onChangeText={changeText}
                editable={!disabled}
                multiline
                maxLength={MAX_CARACTERES}
                placeholder={
                  blockedPlaceholder
                    ? blockedPlaceholder
                    : disabled
                      ? 'Abrindo a conversa…'
                      : 'Responda ou peça outra coisa'
                }
                placeholderTextColor={colors.mutedForeground}
                className={cn(
                  'max-h-32 min-h-[44px] flex-1 py-2.5 pr-4 text-[15px] text-foreground',
                  !photosEnabled && !canRedictate && 'pl-4',
                )}
              />
            </View>
            {dictationEnabled && !running && !texto.trim() ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ditar mensagem"
                disabled={disabled}
                onPress={() => void dictation.start()}
                className="h-11 w-11 items-center justify-center rounded-full bg-secondary"
              >
                <Mic size={20} color={colors.foreground} />
              </Pressable>
            ) : running ? (
              <View className="flex-row gap-2">
                {podeEnfileirar ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Pôr na fila"
                    onPress={enfileirar}
                    className="h-11 w-11 items-center justify-center rounded-full bg-primary"
                  >
                    <ListPlus size={20} color={colors.primaryForeground} />
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Parar resposta"
                  onPress={onStop}
                  className="h-11 w-11 items-center justify-center rounded-full bg-secondary"
                >
                  <Square size={16} color={colors.foreground} fill={colors.foreground} />
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Enviar mensagem"
                disabled={!podeEnviar}
                onPress={() => send()}
                className={cn(
                  'h-11 w-11 items-center justify-center rounded-full bg-primary',
                  !podeEnviar && 'opacity-40',
                )}
              >
                <ArrowUp size={20} color={colors.primaryForeground} />
              </Pressable>
            )}
          </View>
        </>
      )}
    </View>
  );
}
