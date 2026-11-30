import { describe, expect, it } from 'vitest';
import { ApiError } from '../http';
import {
  NETWORK_ERROR_TEXT,
  NetworkError,
  friendlyErrorMessage,
  networkErrorKind,
} from '../errors';

/** Nada técnico pode chegar à tela: nome de exceção, stack, URL ou host interno. */
function expectNoTechnicalDetail(text: string) {
  expect(text).not.toMatch(
    /java\.|Exception|TypeError|AbortError|fetch failed|Failed to fetch|Network request failed|https?:\/\/|\/api\/|\d+\.\d+\.\d+\.\d+|:\d{2,5}\b|\bat \S+|HTTP \d{3}/,
  );
}

describe('friendlyErrorMessage: erros de rede reais', () => {
  // As mensagens abaixo são as que os runtimes realmente lançam (#493).
  const casos: { nome: string; erro: unknown; esperado: string }[] = [
    {
      nome: 'Expo/okhttp com a API fora do ar (a mensagem da issue)',
      erro: new TypeError(
        'fetch failed: java.net.ConnectException: Failed to connect to /192.168.18.37:3000',
      ),
      esperado: NETWORK_ERROR_TEXT['server-down'],
    },
    {
      nome: 'java.net.ConnectException sozinha',
      erro: new Error('java.net.ConnectException: Connection refused'),
      esperado: NETWORK_ERROR_TEXT['server-down'],
    },
    {
      nome: 'undici (Node) com ECONNREFUSED na cause',
      erro: new TypeError('fetch failed', {
        cause: Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:3000'), {
          code: 'ECONNREFUSED',
        }),
      }),
      esperado: NETWORK_ERROR_TEXT['server-down'],
    },
    {
      nome: 'undici sem cause',
      erro: new TypeError('fetch failed'),
      esperado: NETWORK_ERROR_TEXT.offline,
    },
    {
      nome: 'React Native sem rede',
      erro: new TypeError('Network request failed'),
      esperado: NETWORK_ERROR_TEXT.offline,
    },
    {
      nome: 'Chrome sem rede',
      erro: new TypeError('Failed to fetch'),
      esperado: NETWORK_ERROR_TEXT.offline,
    },
    {
      nome: 'Chrome sem rede, já como texto',
      erro: 'TypeError: Failed to fetch',
      esperado: NETWORK_ERROR_TEXT.offline,
    },
    {
      nome: 'AbortError do timeout',
      erro: new DOMException('The operation was aborted.', 'AbortError'),
      esperado: NETWORK_ERROR_TEXT.timeout,
    },
    {
      nome: 'AbortError com nome no texto',
      erro: new Error('AbortError: signal is aborted without reason'),
      esperado: NETWORK_ERROR_TEXT.timeout,
    },
  ];

  for (const caso of casos) {
    it(caso.nome, () => {
      const texto = friendlyErrorMessage(caso.erro);
      expect(texto).toBe(caso.esperado);
      expectNoTechnicalDetail(texto);
    });
  }

  it('NetworkError já traduzido mantém o texto do tipo', () => {
    expect(friendlyErrorMessage(new NetworkError('timeout'))).toBe(NETWORK_ERROR_TEXT.timeout);
  });

  it('classifica o tipo de falha de rede', () => {
    expect(networkErrorKind(new TypeError('Network request failed'))).toBe('offline');
    expect(networkErrorKind(new Error('java.net.ConnectException: x'))).toBe('server-down');
    expect(networkErrorKind(new DOMException('x', 'AbortError'))).toBe('timeout');
    expect(networkErrorKind(new ApiError('Bad input', 400))).toBeNull();
    expect(networkErrorKind(new Error('Peso inválido'))).toBeNull();
  });
});

describe('friendlyErrorMessage: status HTTP', () => {
  it('401 pede para entrar de novo', () => {
    expect(friendlyErrorMessage(new ApiError('Sessão expirada', 401))).toBe(
      'Sua sessão expirou. Entre de novo.',
    );
  });

  it('403 genérico do Nest vira frase de permissão', () => {
    expect(friendlyErrorMessage(new ApiError('Forbidden resource', 403))).toBe(
      'Você não tem permissão para fazer isso.',
    );
  });

  it('404 em inglês vira frase em português', () => {
    expect(friendlyErrorMessage(new ApiError('Session not found', 404))).toBe(
      'Não encontramos isso. Pode ter sido apagado.',
    );
    expect(friendlyErrorMessage(new ApiError('Cannot GET /api/foo', 404))).toBe(
      'Não encontramos isso. Pode ter sido apagado.',
    );
  });

  it('429 do throttler vira pedido de espera', () => {
    const texto = friendlyErrorMessage(new ApiError('ThrottlerException: Too Many Requests', 429));
    expect(texto).toBe('Muitas tentativas seguidas. Espere um pouco e tente de novo.');
  });

  it('5xx nunca mostra o texto do servidor', () => {
    expect(friendlyErrorMessage(new ApiError('Internal server error', 500))).toBe(
      'O servidor teve um problema. Tente de novo em instantes.',
    );
    expect(friendlyErrorMessage(new ApiError('HTTP 500', 500))).toBe(
      'O servidor teve um problema. Tente de novo em instantes.',
    );
    expect(
      friendlyErrorMessage(new ApiError('Prisma: P1001 Can’t reach database at db:5432', 500)),
    ).toBe('O servidor teve um problema. Tente de novo em instantes.');
  });

  it('502, 503 e 504 contam como servidor fora do ar', () => {
    for (const status of [502, 503, 504]) {
      expect(friendlyErrorMessage(new ApiError(`HTTP ${status}`, status))).toBe(
        NETWORK_ERROR_TEXT['server-down'],
      );
    }
  });

  it('4xx com frase do domínio em português continua aparecendo', () => {
    expect(friendlyErrorMessage(new ApiError('Este desafio já terminou', 409))).toBe(
      'Este desafio já terminou',
    );
    expect(friendlyErrorMessage(new ApiError('Comunidade não encontrada.', 404))).toBe(
      'Comunidade não encontrada.',
    );
  });

  it('400 técnico cai no texto da tela', () => {
    expect(
      friendlyErrorMessage(new ApiError('Bad Request', 400), 'Não deu para salvar. Tente de novo.'),
    ).toBe('Não deu para salvar. Tente de novo.');
  });
});

describe('friendlyErrorMessage: outros erros', () => {
  it('erro local com frase para a pessoa passa', () => {
    expect(friendlyErrorMessage(new Error('Informe um peso entre 20 e 400 kg.'))).toBe(
      'Informe um peso entre 20 e 400 kg.',
    );
  });

  it('erro de programação cai no texto padrão', () => {
    const texto = friendlyErrorMessage(
      new TypeError("Cannot read properties of undefined (reading 'id')"),
    );
    expect(texto).toBe('Algo deu errado. Tente de novo.');
  });

  it('valor que não é erro cai no texto da tela', () => {
    expect(friendlyErrorMessage(undefined, 'Não foi possível carregar')).toBe(
      'Não foi possível carregar',
    );
  });

  it('texto solto do chat: frase passa, cru técnico não', () => {
    expect(friendlyErrorMessage('Refeição não encontrada no dia.', '')).toBe(
      'Refeição não encontrada no dia.',
    );
    expect(friendlyErrorMessage('Error: Meal not found at /api/meals/1', '')).toBe('');
    expect(friendlyErrorMessage('fetch failed', '')).toBe(NETWORK_ERROR_TEXT.offline);
  });
});
