import { describe, expect, it } from 'vitest';
import { duration } from '@fatia/design';
import { acceptPagePress, canReturnToParent } from '../page-intent';

describe('toque de navegação', () => {
  it('responde de imediato e não entra duas vezes durante a transição', () => {
    expect(acceptPagePress(null, 0)).toBe(true);
    expect(acceptPagePress(0, 85)).toBe(false);
    expect(acceptPagePress(0, duration.base)).toBe(true);
  });

  it('não deixa o botão preso se o relógio recomeçar', () => {
    expect(acceptPagePress(4200, 20)).toBe(true);
  });
});

describe('voltar pelo caminho que abriu o detalhe', () => {
  const routes = [
    { name: 'progress/index', key: 'overview' },
    { name: 'progress/charts', key: 'chart' },
    { name: 'you/index', key: 'you' },
  ];
  const history = (from: string) => [
    { type: 'route', key: from },
    { type: 'route', key: 'chart' },
  ];

  it('volta à instância anterior de Progresso para não perder o período', () => {
    expect(canReturnToParent({ routes, history: history('overview') }, '/progress')).toBe(true);
  });

  it('um link direto ou outra origem continua usando o destino do mapa', () => {
    expect(canReturnToParent(undefined, '/progress')).toBe(false);
    expect(canReturnToParent({ routes }, '/progress')).toBe(false);
    expect(canReturnToParent({ routes, history: history('you') }, '/progress')).toBe(false);
    expect(
      canReturnToParent({ routes, history: [{ type: 'route', key: 'chart' }] }, '/progress'),
    ).toBe(false);
  });
});
