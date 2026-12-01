import { createHash } from 'node:crypto';

/** Teto de visitantes lembrados por dia, por processo: acima disso o dia recomeça. */
const MAX_KEYS = 200_000;

/**
 * Corta a visita repetida do mesmo visitante no mesmo dia (#416) sem cookie e
 * sem gravar nada: só um hash curto em memória, esquecido na virada do dia (UTC).
 * Reiniciar a API zera a memória; o custo é contar de novo uma vez.
 */
export class VisitDedupe {
  private day = '';
  private seen = new Set<string>();

  firstToday(now: Date, key: string): boolean {
    const day = now.toISOString().slice(0, 10);
    if (day !== this.day || this.seen.size >= MAX_KEYS) {
      this.day = day;
      this.seen = new Set();
    }
    const h = createHash('sha256').update(`${day}|${key}`).digest('base64url').slice(0, 16);
    if (this.seen.has(h)) return false;
    this.seen.add(h);
    return true;
  }
}
