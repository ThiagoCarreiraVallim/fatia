import { describe, expect, it } from 'vitest';
import {
  STAFF_SUGGESTIONS,
  STAFF_TOOL_GROUPS,
  staffConversationBucket,
  staffQuotaRenewsLabel,
  staffWhatsappLink,
} from '../staff-assistant';

describe('assistente da equipe (#411)', () => {
  it('separa as conversas em Hoje, Esta semana e Antes', () => {
    const agora = new Date(2026, 11, 1, 15, 0);
    expect(staffConversationBucket(new Date(2026, 11, 1, 8).toISOString(), agora)).toBe('today');
    expect(staffConversationBucket(new Date(2026, 10, 27, 8).toISOString(), agora)).toBe('week');
    expect(staffConversationBucket(new Date(2026, 10, 20, 8).toISOString(), agora)).toBe('older');
  });

  it('"renova 1 dez" e o link do WhatsApp com a mensagem pronta', () => {
    expect(staffQuotaRenewsLabel('2026-12-01')).toBe('renova 1 dez');
    expect(staffWhatsappLink('(65) 99812-3401', 'Oi, Hugo!')).toBe(
      'https://wa.me/65998123401?text=Oi%2C%20Hugo!',
    );
  });

  it('4 sugestões no vazio e as quatro colunas do painel de ferramentas', () => {
    expect(STAFF_SUGGESTIONS).toHaveLength(4);
    expect(STAFF_TOOL_GROUPS.map((g) => g.title)).toEqual(['Consultar', 'Agir', 'Abrir']);
    expect(STAFF_TOOL_GROUPS[1]!.items[0]).toMatchObject({
      label: 'Enviar plano da biblioteca',
      ready: true,
    });
  });
});
