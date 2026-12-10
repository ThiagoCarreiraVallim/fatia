import { useCallback, useEffect, useRef, useState } from 'react';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { FileSystemUploadType, deleteAsync, uploadAsync } from 'expo-file-system/legacy';
import { useAuth } from '@/auth/auth-context';
import { env } from '@/env';
import { transcribeWithSession } from './dictation-response';
import { createDictation, type DictationSnapshot } from './dictation-machine';

type Dictation = ReturnType<typeof createDictation>;

export type { DictationState } from './dictation-machine';

/**
 * O ditado do chat no app (Fase 9e): grava, manda o áudio ao `/chat/transcribe`
 * e devolve o texto para o campo. **Não envia mensagem**: quem decide mandar é a
 * pessoa, depois de ler — como na web (#141).
 *
 * O áudio vai cru no corpo (`audio/mp4`, o AAC do preset) e o arquivo é apagado
 * do aparelho em seguida: nada dele fica guardado (ADR 020). Os estados e as
 * falhas ficam em `dictation-machine.ts` (#519).
 *
 * `onConsentRequired`: o servidor recusou com 403 `AI_CONSENT_REQUIRED` (o aceite caiu); quem
 * chama traz o aceite de volta em vez de mostrar erro.
 */
export function useDictation(onText: (text: string) => void, onConsentRequired?: () => void) {
  const { getAccessToken } = useAuth();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [snapshot, setSnapshot] = useState<DictationSnapshot>({
    state: 'idle',
    error: null,
    startedAt: null,
  });
  // Os callbacks mudam a cada render; a máquina os lê daqui na hora de usar.
  const latest = useRef({ onText, onConsentRequired, getAccessToken });
  useEffect(() => {
    latest.current = { onText, onConsentRequired, getAccessToken };
  });

  // A máquina nasce no primeiro toque (fora do render) e vive enquanto o gravador for o mesmo.
  const machineRef = useRef<Dictation | null>(null);
  useEffect(
    () => () => {
      machineRef.current?.dispose();
      machineRef.current = null;
    },
    [recorder],
  );
  const machine = useCallback((): Dictation => {
    machineRef.current ??= createDictation(
      {
        requestPermission: requestRecordingPermissionsAsync,
        setRecordingMode: (on) =>
          setAudioModeAsync(
            on ? { allowsRecording: true, playsInSilentMode: true } : { allowsRecording: false },
          ),
        prepare: () => recorder.prepareToRecordAsync(),
        record: () => recorder.record(),
        stopRecorder: () => recorder.stop(),
        uri: () => recorder.uri,
        transcribe: (uri) =>
          transcribeWithSession(async () => {
            const token = await latest.current.getAccessToken();
            const authorization = token ? `Bearer ${token}` : null;
            const response = await uploadAsync(`${env.apiUrl}/api/chat/transcribe`, uri, {
              httpMethod: 'POST',
              uploadType: FileSystemUploadType.BINARY_CONTENT,
              headers: {
                'Content-Type': 'audio/mp4',
                ...(authorization ? { Authorization: authorization } : {}),
              },
            });
            return { status: response.status, body: response.body, authorization };
          }),
        discard: (uri) => deleteAsync(uri, { idempotent: true }),
        now: Date.now,
      },
      {
        onText: (text) => latest.current.onText(text),
        // Sem quem traga o aceite de volta, o 403 aparece como erro.
        onConsentRequired: latest.current.onConsentRequired
          ? () => latest.current.onConsentRequired?.()
          : undefined,
        onChange: setSnapshot,
      },
    );
    return machineRef.current;
  }, [recorder]);

  const start = useCallback(() => machine().start(), [machine]);
  const stop = useCallback(() => machine().stop(), [machine]);
  const cancel = useCallback(() => machine().cancel(), [machine]);
  const dismissError = useCallback(() => machine().dismissError(), [machine]);

  return { ...snapshot, start, stop, cancel, dismissError };
}
