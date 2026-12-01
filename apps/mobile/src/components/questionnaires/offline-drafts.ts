import { File, Paths } from 'expo-file-system';
import {
  parseOfflineDrafts,
  type OfflineQuestionnaireDraft,
  type QuestionnaireAnswers,
} from '@fatia/api-client';

/**
 * O rascunho do questionário guardado no celular enquanto não sobe (#391,
 * Al-S7e): um JSON pequeno na pasta de documentos do app (`expo-file-system`
 * funciona no Expo Go; o app não tem AsyncStorage). Sai assim que o servidor
 * recebe, e a pasta some com o app. Toda falha aqui vira "sem cópia".
 */
function file(): File {
  return new File(Paths.document, 'fatia-questionarios.json');
}

function readAll(): Record<string, OfflineQuestionnaireDraft> {
  try {
    const f = file();
    return f.exists ? parseOfflineDrafts(f.textSync()) : {};
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, OfflineQuestionnaireDraft>): void {
  try {
    const f = file();
    if (!f.exists) f.create();
    f.write(JSON.stringify(all));
  } catch {
    // Sem cópia: com internet a tela continua igual.
  }
}

export function readOfflineDraft(responseId: string): OfflineQuestionnaireDraft | null {
  return readAll()[responseId] ?? null;
}

export function writeOfflineDraft(
  responseId: string,
  answers: QuestionnaireAnswers,
  submitPending = false,
): void {
  writeAll({
    ...readAll(),
    [responseId]: { answers, savedAt: new Date().toISOString(), submitPending },
  });
}

export function clearOfflineDraft(responseId: string): void {
  const all = readAll();
  if (!(responseId in all)) return;
  delete all[responseId];
  writeAll(all);
}
