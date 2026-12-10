import { describe, expect, it, vi } from 'vitest';
import {
  appendSessionEnd,
  finishSessionEnd,
  SESSION_END_LOG_LIMIT,
  type SessionEndReason,
} from '../session-end';

function deps() {
  return {
    clearDeviceState: vi.fn(async () => undefined),
    revoke: vi.fn(async () => undefined),
    record: vi.fn(),
  };
}

/**
 * #557: só o "Sair" da pessoa revoga o refresh token no Logto. O fim forçado (invalid_grant,
 * 401 com o token recém-renovado, cofre sem refresh token) limpa o aparelho e não revoga: o
 * token já não vale, e revogar por engano era o que transformava qualquer 401 em logout de vez.
 */
describe('finishSessionEnd (#557)', () => {
  it('o sair manual revoga e limpa o aparelho', async () => {
    const d = deps();
    await finishSessionEnd('user', d);
    expect(d.revoke).toHaveBeenCalledTimes(1);
    expect(d.clearDeviceState).toHaveBeenCalledTimes(1);
    expect(d.record).toHaveBeenCalledWith('user');
  });

  it.each<SessionEndReason>(['invalid_grant', 'repeated-401', 'no-refresh-token'])(
    'o fim forçado por %s limpa o aparelho e não revoga',
    async (reason) => {
      const d = deps();
      await finishSessionEnd(reason, d);
      expect(d.revoke).not.toHaveBeenCalled();
      expect(d.clearDeviceState).toHaveBeenCalledTimes(1);
      expect(d.record).toHaveBeenCalledWith(reason);
    },
  );

  it('falha ao revogar não impede a limpeza nem quebra o sair', async () => {
    const d = deps();
    d.revoke.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(finishSessionEnd('user', d)).resolves.toBeUndefined();
    expect(d.clearDeviceState).toHaveBeenCalledTimes(1);
  });
});

describe('appendSessionEnd: o registro do motivo, sem dado pessoal', () => {
  it('guarda só o motivo e a hora, e fica nos últimos registros', () => {
    let log: string | null = null;
    for (let i = 0; i < SESSION_END_LOG_LIMIT + 3; i++) {
      log = appendSessionEnd(log, 'repeated-401', new Date(Date.UTC(2026, 11, 9, 12, i)));
    }
    const entries = JSON.parse(log!) as Array<Record<string, unknown>>;
    expect(entries).toHaveLength(SESSION_END_LOG_LIMIT);
    expect(entries.at(-1)).toEqual({
      reason: 'repeated-401',
      at: `2026-12-09T12:${String(SESSION_END_LOG_LIMIT + 2).padStart(2, '0')}:00.000Z`,
    });
    expect(Object.keys(entries[0]!).sort()).toEqual(['at', 'reason']);
  });

  it('registro antigo corrompido não impede o novo', () => {
    const log = appendSessionEnd('{não é json', 'invalid_grant', new Date(0));
    expect(JSON.parse(log)).toEqual([{ reason: 'invalid_grant', at: '1970-01-01T00:00:00.000Z' }]);
  });
});
