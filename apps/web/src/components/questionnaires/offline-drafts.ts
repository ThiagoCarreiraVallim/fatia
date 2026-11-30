import {
  parseOfflineDrafts,
  type OfflineQuestionnaireDraft,
  type QuestionnaireAnswers,
} from '@fatia/api-client';

/**
 * O rascunho do questionário guardado neste navegador enquanto não sobe
 * (#391, Al-S7e). `sessionStorage`, e não `localStorage`: a resposta é dado
 * de saúde, e a cópia some quando a aba fecha (computador compartilhado). O
 * rascunho de verdade mora na API, salvo a cada resposta quando há conexão.
 * Toda falha aqui vira "sem cópia".
 */
const KEY = 'fatia:questionnaire-drafts';

function readAll(): Record<string, OfflineQuestionnaireDraft> {
  try {
    return parseOfflineDrafts(window.sessionStorage.getItem(KEY));
  } catch {
    return {};
  }
}

function writeAll(all: Record<string, OfflineQuestionnaireDraft>): void {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Sem armazenamento: com conexão, a tela segue igual.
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
  delete all[responseId];
  writeAll(all);
}
