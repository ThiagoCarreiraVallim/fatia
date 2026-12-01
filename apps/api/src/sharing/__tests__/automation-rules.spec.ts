import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BadRequestException } from '@nestjs/common';
import { AutomationAction, AutomationTrigger } from '@fatia/db';
import {
  eventKeyOf,
  HEALTH_DATA_MODELS,
  parseActionParams,
  parseTriggerParams,
  TRIGGER_PARAM_KEYS,
  TRIGGER_SOURCES,
  triggerReadsHealthData,
} from '../automation-rules';

const ID = '7f1d6a52-2f8b-4d55-9c1a-0a4c3b2e1f00';

describe('regras das automações (#409)', () => {
  const schema = readFileSync(
    resolve(__dirname, '../../../../../packages/db/prisma/schema.prisma'),
    'utf8',
  );

  describe('nenhum gatilho usa dado de saúde', () => {
    it('a lista de tabelas de saúde existe no schema (nada de nome errado que deixe passar)', () => {
      for (const m of HEALTH_DATA_MODELS)
        expect(schema).toMatch(new RegExp(`^model ${m} \\{`, 'm'));
    });

    it('todo gatilho do enum declara de onde lê, e nenhuma fonte é de saúde', () => {
      for (const t of Object.values(AutomationTrigger)) {
        expect(TRIGGER_SOURCES[t]?.length).toBeGreaterThan(0);
        expect(
          TRIGGER_SOURCES[t].filter((m) => (HEALTH_DATA_MODELS as readonly string[]).includes(m)),
        ).toEqual([]);
        expect(triggerReadsHealthData(t)).toBe(false);
      }
    });

    it('nenhum parâmetro de gatilho fala de saúde: só ids de convite, programa e oferta', () => {
      const chaves = Object.values(TRIGGER_PARAM_KEYS).flat();
      expect([...new Set(chaves)].sort()).toEqual(['inviteId', 'offerId', 'programId']);
    });

    it('condição sobre resposta, peso, dor ou avaliação é recusada (400)', () => {
      for (const extra of [
        { questionnaireId: ID },
        { minWeightKg: 80 },
        { painAtLeast: 7 },
        { assessmentDue: true },
      ]) {
        expect(() => parseTriggerParams('MEMBER_JOINED', extra)).toThrow(BadRequestException);
        expect(() => parseTriggerParams('JOINED_VIA_INVITE', { inviteId: ID, ...extra })).toThrow(
          BadRequestException,
        );
      }
    });
  });

  it('parâmetros fechados: devolve só as chaves da lista, todas obrigatórias e ids', () => {
    expect(parseTriggerParams('MEMBER_JOINED', undefined)).toEqual({});
    expect(parseTriggerParams('JOINED_VIA_INVITE', { inviteId: ID })).toEqual({ inviteId: ID });
    expect(() => parseTriggerParams('JOINED_VIA_INVITE', {})).toThrow('Escolha o link de convite.');
    expect(() => parseTriggerParams('PROGRAM_ENDED', { programId: 'x' })).toThrow(
      'Escolha o programa.',
    );
    expect(() => parseTriggerParams('PROGRAM_PURCHASED', [ID])).toThrow(BadRequestException);
    const acoes: Array<[AutomationAction, string]> = [
      ['SEND_PLAN', 'templateId'],
      ['SEND_QUESTIONNAIRE', 'questionnaireId'],
      ['GRANT_SEAT', 'programId'],
    ];
    for (const [a, k] of acoes) {
      expect(parseActionParams(a, { [k]: ID })).toEqual({ [k]: ID });
      expect(() => parseActionParams(a, { [k]: ID, message: 'oi' })).toThrow(BadRequestException);
    }
  });

  it('a chave do evento: entrar e o check-in uma vez por pessoa; programa e compra por id', () => {
    expect(eventKeyOf('MEMBER_JOINED', {})).toBe('joined');
    expect(eventKeyOf('JOINED_VIA_INVITE', {})).toBe('joined');
    expect(eventKeyOf('PROGRAM_ENDED', { programId: 'p1' })).toBe('program:p1');
    expect(eventKeyOf('PROGRAM_PURCHASED', { purchaseId: 'c1' })).toBe('purchase:c1');
    expect(eventKeyOf('RECEPTION_CHECKIN', { visitId: 'v1' })).toBe('checkin');
  });
});
