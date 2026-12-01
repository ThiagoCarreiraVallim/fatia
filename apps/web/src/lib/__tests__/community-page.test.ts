import { describe, expect, it } from 'vitest';
import {
  CHECKLIST_LABEL,
  entryCopy,
  inviteStateCopy,
  joinHref,
  membersLabel,
} from '../community-page';

describe('página pública da comunidade (#416)', () => {
  it('o botão segue o tipo de entrada', () => {
    expect(entryCopy('open')).toEqual({
      cta: 'Entrar na comunidade',
      line: 'Entra na hora com sua conta Fatia',
    });
    expect(entryCopy('approval').cta).toBe('Pedir para entrar');
    expect(entryCopy('approval').line).toBe('O dono aprova o seu pedido');
    expect(entryCopy('invite')).toEqual({
      cta: null,
      line: 'Código ou link inválido. Peça um novo à equipe.',
    });
  });

  it('quem está fora cria a conta e volta para a folha de entrar', () => {
    expect(joinHref('treinocomalu', false)).toBe(
      '/api/logto/sign-in?tela=cadastro&next=%2Fcommunity%3Fjoin%3D1%26code%3Dtreinocomalu',
    );
    expect(joinHref('treinocomalu', true)).toBe('/community?join=1&code=treinocomalu');
  });

  it('abaixo de 5 pessoas o número vira "nova"', () => {
    expect(membersLabel(null)).toEqual({ value: 'Nova', label: 'comunidade' });
    expect(membersLabel(124)).toEqual({ value: '124', label: 'membros' });
  });

  it('cada estado do convite tem título e texto próprios', () => {
    const states = ['invalid', 'expired', 'revoked', 'used'] as const;
    const titles = states.map((s) => inviteStateCopy(s).title);
    expect(new Set(titles).size).toBe(4);
    expect(inviteStateCopy('invalid').title).toBe('Código ou link inválido');
    expect(inviteStateCopy('revoked').text).toContain('Peça um novo');
  });

  it('o checklist tem os 5 itens', () => {
    expect(Object.keys(CHECKLIST_LABEL)).toEqual([
      'cover',
      'description',
      'public',
      'entry',
      'content',
    ]);
  });
});
