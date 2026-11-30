import { describe, expect, it } from 'vitest';
import { format, parseISO } from 'date-fns';
import { ApiError, NETWORK_ERROR_TEXT, type Food } from '@fatia/api-client';
import {
  MEAL_CONFLICT_MESSAGE,
  alturaDaBarra,
  caminhoDeBarra,
  deslocarDia,
  formatarDiaCurto,
  hojeIso,
  inicialDoDia,
  instanteNoDia,
  errorMessage,
  parseNaoNegativo,
  parsePositivo,
  percentualDaMeta,
  previaDoAlimento,
  resumoDoItem,
  totalKcal,
} from '../helpers';

const arroz: Food = {
  id: 1,
  name: 'Arroz branco cozido',
  source: 'TACO',
  groupId: null,
  kcalPer100g: 128,
  proteinPer100g: 2.5,
  carbsPer100g: 28.1,
  fatPer100g: 0.2,
  createdByUserId: null,
};

describe('deslocarDia', () => {
  it('anda para frente e para trás mantendo o formato ISO', () => {
    expect(deslocarDia('2026-05-19', 1)).toBe('2026-05-20');
    expect(deslocarDia('2026-05-19', -1)).toBe('2026-05-18');
  });

  it('atravessa a virada de mês e de ano', () => {
    expect(deslocarDia('2026-01-31', 1)).toBe('2026-02-01');
    expect(deslocarDia('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('atravessa a virada de horário de verão sem pular um dia', () => {
    // 2026-10-18 é uma data típica de mudança de fuso no hemisfério sul; com
    // meia-noite como referência, somar 1 dia pode cair no mesmo dia.
    expect(deslocarDia('2026-10-17', 1)).toBe('2026-10-18');
    expect(deslocarDia('2026-10-18', 1)).toBe('2026-10-19');
  });
});

describe('instanteNoDia', () => {
  /** O dia local do instante, que é como a API e a tela agrupam a refeição. */
  const diaLocal = (iso: string) => format(parseISO(iso), 'yyyy-MM-dd');

  it('grava no dia escolhido, não no de hoje, quando a tela está em outro dia', () => {
    // A tela navega para ontem e registra: com `new Date()` a refeição caía em
    // hoje enquanto a invalidação era de ontem — o item sumia da vista e a
    // pessoa registrava de novo, agora duplicado.
    expect(diaLocal(instanteNoDia('2026-05-19'))).toBe('2026-05-19');
    expect(diaLocal(instanteNoDia('2026-01-01'))).toBe('2026-01-01');
  });

  it('atravessa a virada de horário de verão sem cair no dia anterior', () => {
    expect(diaLocal(instanteNoDia('2026-10-18'))).toBe('2026-10-18');
  });

  it('no dia de hoje usa a hora de agora, que é o dado real', () => {
    const antes = Date.now();
    const instante = instanteNoDia(hojeIso());
    const depois = Date.now();

    const marca = parseISO(instante).getTime();
    expect(marca).toBeGreaterThanOrEqual(antes);
    expect(marca).toBeLessThanOrEqual(depois);
  });
});

describe('formatarDiaCurto e inicialDoDia', () => {
  it('mostra dia da semana abreviado em português', () => {
    // 2026-05-19 é uma terça-feira.
    expect(formatarDiaCurto('2026-05-19')).toBe('ter, 19/05');
  });

  it('devolve a inicial do dia da semana', () => {
    expect(inicialDoDia('2026-05-17')).toBe('D'); // domingo
    expect(inicialDoDia('2026-05-19')).toBe('T'); // terça
  });
});

describe('parsePositivo', () => {
  it('aceita número maior que zero', () => {
    expect(parsePositivo('150')).toBe(150);
    expect(parsePositivo('0.5')).toBe(0.5);
  });

  it('recusa zero, negativo e texto', () => {
    expect(parsePositivo('0')).toBeNull();
    expect(parsePositivo('-3')).toBeNull();
    expect(parsePositivo('abc')).toBeNull();
    expect(parsePositivo('')).toBeNull();
  });
});

describe('parseNaoNegativo', () => {
  it('trata campo vazio como ausente, não como zero', () => {
    expect(parseNaoNegativo('')).toBeUndefined();
    expect(parseNaoNegativo('   ')).toBeUndefined();
    expect(parseNaoNegativo('0')).toBe(0);
  });

  it('descarta valor inválido ou negativo', () => {
    expect(parseNaoNegativo('-1')).toBeUndefined();
    expect(parseNaoNegativo('abc')).toBeUndefined();
  });
});

describe('previaDoAlimento', () => {
  it('escala os macros pela quantidade em gramas', () => {
    expect(previaDoAlimento(arroz, '200')).toEqual({
      kcal: 256,
      proteinG: 5,
      carbsG: 56,
      fatG: 0,
    });
  });

  it('não calcula prévia com quantidade inválida', () => {
    expect(previaDoAlimento(arroz, '')).toBeNull();
    expect(previaDoAlimento(arroz, '0')).toBeNull();
  });
});

describe('totalKcal e resumoDoItem', () => {
  it('soma as calorias dos itens', () => {
    expect(totalKcal([{ kcal: 128.4 }, { kcal: 71.6 }])).toBe(200);
    expect(totalKcal([])).toBe(0);
  });

  it('monta o resumo do item com macros arredondados', () => {
    expect(resumoDoItem({ grams: 120, kcal: 209.7, proteinG: 8.4, carbsG: 20.2, fatG: 2.6 })).toBe(
      '120 g · 210 kcal · P8 C20 G3',
    );
  });

  it('item em medida caseira aparece como foi dito, com as gramas (igual ao PWA)', () => {
    expect(
      resumoDoItem({
        grams: 50,
        portionLabel: 'colher de sopa',
        portionQuantity: 2,
        kcal: 64,
        proteinG: 1.3,
        carbsG: 14,
        fatG: 0.1,
      }),
    ).toBe('2 × colher de sopa (50 g) · 64 kcal · P1 C14 G0');
  });
});

describe('errorMessage', () => {
  it('traduz 409 para a mensagem de refeição duplicada', () => {
    const erro = new ApiError('Conflict', 409, {});
    expect(errorMessage(erro)).toBe(MEAL_CONFLICT_MESSAGE);
  });

  it('permite uma mensagem de conflito específica do contexto', () => {
    const erro = new ApiError('Conflict', 409, {});
    expect(errorMessage(erro, { conflict: 'Item repetido' })).toBe('Item repetido');
  });

  it('mantém a mensagem da API nos demais status', () => {
    expect(errorMessage(new ApiError('Gramas inválidas', 400, {}))).toBe('Gramas inválidas');
  });

  it('cai na alternativa quando o erro não tem mensagem', () => {
    expect(errorMessage({}, { fallback: 'Falhou' })).toBe('Falhou');
  });

  it('nunca mostra o erro de rede cru (#493)', () => {
    const cru = new TypeError(
      'fetch failed: java.net.ConnectException: Failed to connect to /192.168.18.37:3000',
    );
    expect(errorMessage(cru)).toBe(NETWORK_ERROR_TEXT['server-down']);
    expect(errorMessage(new TypeError('Network request failed'))).toBe(NETWORK_ERROR_TEXT.offline);
  });
});

describe('percentualDaMeta e alturaDaBarra', () => {
  it('limita o percentual a 100', () => {
    expect(percentualDaMeta(50, 200)).toBe(25);
    expect(percentualDaMeta(400, 200)).toBe(100);
  });

  it('devolve zero quando não há meta', () => {
    expect(percentualDaMeta(50, 0)).toBe(0);
  });

  it('garante altura mínima visível para o dia sem registro', () => {
    expect(alturaDaBarra(0, 2000, 80)).toBe(4);
    expect(alturaDaBarra(1000, 2000, 80)).toBe(40);
    expect(alturaDaBarra(10, 0, 80)).toBe(4);
  });
});

describe('caminhoDeBarra', () => {
  it('fecha o caminho na linha de base', () => {
    const d = caminhoDeBarra(0, 20, 24, 60);
    expect(d.startsWith('M0,80')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
  });

  it('não arredonda mais do que a barra comporta', () => {
    expect(caminhoDeBarra(0, 76, 24, 4)).toContain('Q0,76 4,76');
  });
});
