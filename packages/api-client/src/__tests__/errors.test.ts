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

  it('"Upload failed" não é falta de internet; "Load failed" do Safari é', () => {
    expect(networkErrorKind(new Error('Upload failed (413)'))).toBeNull();
    expect(networkErrorKind(new TypeError('Load failed'))).toBe('offline');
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

  it('5xx com texto padrão ou técnico vira frase fixa', () => {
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

  it('502, 503 e 504 sem frase do servidor contam como servidor fora do ar', () => {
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

describe('friendlyErrorMessage: 5xx com frase escrita para a pessoa', () => {
  // As frases abaixo são as que a API manda: http-agent.adapter.ts e user-subscription.service.ts.
  it('504 do modelo mantém a orientação de registrar à mão', () => {
    const err = new ApiError(
      'O modelo não respondeu a tempo. Tente de novo. Registre a refeição manualmente enquanto isso.',
      504,
    );
    const texto = friendlyErrorMessage(err, 'Não consegui analisar a foto.');
    expect(texto).toContain('Registre a refeição manualmente');
    expectNoTechnicalDetail(texto);
  });

  it('503 de recurso não configurado não manda "tentar de novo em instantes"', () => {
    const err = new ApiError(
      'O reconhecimento por foto não está configurado nesta instância. Registre a refeição manualmente enquanto isso.',
      503,
    );
    expect(friendlyErrorMessage(err)).toContain('não está configurado');
  });

  it('503 da assinatura pela web diz que não existe nesta instância', () => {
    const err = new ApiError('A assinatura pela web não está disponível nesta instância.', 503);
    expect(friendlyErrorMessage(err)).toBe(
      'A assinatura pela web não está disponível nesta instância.',
    );
  });

  it('502 de resposta ilegível do modelo mantém a frase', () => {
    const err = new ApiError(
      'Não consegui entender o que o modelo devolveu. Registre a refeição manualmente enquanto isso.',
      502,
    );
    expect(friendlyErrorMessage(err)).toContain('Não consegui entender');
  });

  it('5xx com nome de variável de ambiente não aparece', () => {
    const err = new ApiError('LOGTO_MOBILE_APP_ID não configurado', 503);
    expect(friendlyErrorMessage(err)).toBe(NETWORK_ERROR_TEXT['server-down']);
  });
});

describe('friendlyErrorMessage: idioma e identificadores', () => {
  it('400 em português que cita https:// passa (benefit.service.ts)', () => {
    const err = new ApiError('O link precisa começar com https://', 400);
    expect(friendlyErrorMessage(err, 'Não deu para salvar o benefício agora.')).toBe(
      'O link precisa começar com https://',
    );
  });

  it('URL com host continua escondida', () => {
    expect(friendlyErrorMessage(new Error('Falhou em https://api.interna:3000/x'), 'X')).toBe('X');
  });

  it('erro de programação em inglês não chega à tela', () => {
    expect(friendlyErrorMessage(new Error('planId required'), 'X')).toBe('X');
    expect(friendlyErrorMessage(new ApiError('Exercise name already in use', 409), 'X')).toBe('X');
  });

  it('código técnico local não chega à tela', () => {
    expect(friendlyErrorMessage(new Error('sign-in-exp 503'), 'Falha ao autenticar')).toBe(
      'Falha ao autenticar',
    );
  });

  it('frase curta em português sem acento passa', () => {
    expect(friendlyErrorMessage(new ApiError('Senha incorreta', 400), 'X')).toBe('Senha incorreta');
    expect(friendlyErrorMessage(new ApiError('Categoria desconhecida.', 400), 'X')).toBe(
      'Categoria desconhecida.',
    );
  });
});

describe('friendlyErrorMessage: "ver detalhe" das ferramentas do chat', () => {
  // Formato real de formatToolError (apps/api/src/mcp/mcp-error.ts): `[CATEGORIA] mensagem\nDICA`.
  it('mostra só a mensagem, sem a categoria nem a dica escrita para o modelo', () => {
    const errorText =
      '[CONFLICT] Esse exercício já está no plano\n' +
      'A operação conflita com o estado atual. Leia o recurso antes de repetir — pode já ter sido criado ou finalizado.';
    expect(friendlyErrorMessage(errorText, '')).toBe('Esse exercício já está no plano');
  });

  it('texto cru do Zod vira frase da categoria', () => {
    const errorText =
      '[INVALID_INPUT] grams: Expected number, received string\n' +
      'Corrija os campos indicados e chame a tool de novo.';
    const texto = friendlyErrorMessage(errorText, '');
    expect(texto).not.toContain('Expected number');
    expect(texto).not.toBe('');
    expectNoTechnicalDetail(texto);
  });

  it('[NOT_FOUND] em inglês não some com o detalhe', () => {
    const errorText =
      '[NOT_FOUND] Meal not found\n' +
      'O recurso não existe ou não pertence a este usuário. Confirme o ID com a tool de listagem correspondente.';
    const texto = friendlyErrorMessage(errorText, '');
    expect(texto).not.toBe('');
    expect(texto).not.toContain('Confirme o ID');
    expect(texto).not.toContain('not found');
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
