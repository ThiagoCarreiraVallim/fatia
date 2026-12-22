import { describe, expect, it } from 'vitest';
import { conversationHeading } from '../conversation-heading';

describe('Título ao abrir uma conversa', () => {
  const lists = [
    { thinking: 2 },
    undefined,
    [
      { id: 'a', title: 'Ontem' },
      { id: 'b', title: 'Hoje' },
    ],
  ];
  it('mantém o título tocado, mesmo antes da troca de sessão', () => {
    expect(conversationHeading('b', lists, null)).toBe('Hoje');
  });

  it('não confunde um link ainda carregando com uma conversa nova', () => {
    expect(conversationHeading('c', lists, null)).toBe('Conversa');
    expect(conversationHeading('c', lists, { isNew: true, title: null, agentName: null })).toBe(
      'Nova conversa',
    );
  });

  it('usa o agente ou o título confirmado depois de carregar', () => {
    expect(
      conversationHeading('b', lists, { isNew: false, title: 'Novo título', agentName: null }),
    ).toBe('Novo título');
    expect(
      conversationHeading('b', lists, {
        isNew: false,
        title: 'Novo título',
        agentName: 'Assistente',
      }),
    ).toBe('Assistente');
  });
});
