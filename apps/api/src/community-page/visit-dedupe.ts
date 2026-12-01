import { createHash } from 'node:crypto';

/** Visitantes lembrados por dia, por processo. Cheio, esquece os mais antigos aos poucos. */
const MAX_KEYS = 200_000;

/**
 * Corta a visita repetida (#416) sem cookie e sem gravar nada: um hash curto de
 * IP, slug e dia (UTC) em memória. Uma visita por IP, por comunidade, por dia:
 * trocar o User-Agent não conta de novo. Na virada do dia a memória recomeça;
 * cheia, sai só a parte mais antiga (o `Set` guarda a ordem de entrada).
 * Reiniciar a API zera a memória; o custo é contar de novo uma vez.
 */
export class VisitDedupe {
  private day = '';
  private seen = new Set<string>();

  constructor(private readonly max = MAX_KEYS) {}

  firstToday(now: Date, ip: string, slug: string): boolean {
    const day = now.toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.seen = new Set();
    }
    const h = createHash('sha256').update(`${day}|${ip}|${slug}`).digest('base64url').slice(0, 16);
    if (this.seen.has(h)) return false;
    if (this.seen.size >= this.max) {
      // Esquece 5% dos mais antigos: os já vistos não voltam a contar todos juntos.
      const drop = Math.ceil(this.max / 20);
      const it = this.seen.values();
      for (let i = 0; i < drop; i += 1) this.seen.delete(it.next().value as string);
    }
    this.seen.add(h);
    return true;
  }
}
