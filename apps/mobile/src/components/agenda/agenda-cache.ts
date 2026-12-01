import { File, Paths } from 'expo-file-system';
import type { AgendaView } from '@fatia/api-client';

/** A última agenda que abriu, com a hora em que foi salva (Cm-23e). */
export interface CachedAgenda {
  view: AgendaView;
  savedAt: string;
}

/** Lê o JSON salvo; qualquer coisa fora do formato vira "sem cópia". */
export function parseAgendaCache(raw: string): CachedAgenda | null {
  try {
    const v = JSON.parse(raw) as Partial<CachedAgenda>;
    if (!v || typeof v.savedAt !== 'string' || !v.view || !Array.isArray(v.view.occurrences)) {
      return null;
    }
    return v as CachedAgenda;
  } catch {
    return null;
  }
}

/**
 * A agenda sem conexão (Cm-23e): a última semana que abriu, por comunidade, num
 * JSON na pasta de documentos (o app não tem AsyncStorage, e o
 * `expo-file-system` funciona no Expo Go). Só conveniência: o "Vou" de verdade
 * mora na API. Toda falha aqui vira "sem cópia". O id da comunidade é UUID, e
 * o nome do arquivo só leva letras, números e hífen.
 */
function file(groupId: string): File {
  return new File(Paths.document, `fatia-agenda-${groupId.replace(/[^a-z0-9-]/gi, '')}.json`);
}

export function readAgendaCache(groupId: string): CachedAgenda | null {
  try {
    const f = file(groupId);
    return f.exists ? parseAgendaCache(f.textSync()) : null;
  } catch {
    return null;
  }
}

export function writeAgendaCache(groupId: string, view: AgendaView, now = new Date()): void {
  try {
    const f = file(groupId);
    if (!f.exists) f.create();
    f.write(JSON.stringify({ view, savedAt: now.toISOString() }));
  } catch {
    // Sem cópia: com internet a tela continua igual.
  }
}
