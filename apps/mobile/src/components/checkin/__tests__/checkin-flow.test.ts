import { describe, expect, it } from 'vitest';
import { ApiError, INVALID_QR_MESSAGE, type CheckinResult } from '@fatia/api-client';
import {
  checkinErrorMessage,
  checkinFromLink,
  checkinReducer,
  checkinResultTitle,
  FOREIGN_QR_NOTICE,
  type CheckinState,
} from '../checkin-flow';

/**
 * O check-in por QR no app (Al-S5): a câmera lê, o fluxo decide. QR que não é
 * do Fatia avisa e a leitura continua; o do Fatia vai à API uma vez só.
 */
const GROUP = '7f1c2a9e-3b4d-4e5f-8a6b-1c2d3e4f5a6b';
const LINK = `https://fat.ia.br/checkin/${GROUP}?t=qr-de-teste`;

const result = (over: Partial<CheckinResult> = {}): CheckinResult => ({
  visitId: 'v1',
  community: { id: GROUP, name: 'Academia Demo' },
  at: '2026-11-30T21:04:00.000Z',
  time: '18:04',
  nthInMonth: 9,
  alreadyRegistered: false,
  source: 'QR',
  ...over,
});

const scanning: CheckinState = { step: 'scanning', notice: null };

describe('checkinReducer', () => {
  it('QR do Fatia vai para o envio, com a comunidade e o token do link', () => {
    expect(checkinReducer(scanning, { type: 'scanned', raw: LINK })).toEqual({
      step: 'sending',
      groupId: GROUP,
      token: 'qr-de-teste',
    });
  });

  it('QR de outra coisa avisa e segue lendo', () => {
    const s = checkinReducer(scanning, { type: 'scanned', raw: 'WIFI:S:academia;P:123;;' });
    expect(s).toEqual({ step: 'scanning', notice: FOREIGN_QR_NOTICE });
  });

  it('o mesmo QR estranho lido de novo não troca o estado (a câmera dispara a cada quadro)', () => {
    const s = checkinReducer(scanning, { type: 'scanned', raw: 'https://cardapio.example/menu' });
    expect(checkinReducer(s, { type: 'scanned', raw: 'https://cardapio.example/menu' })).toBe(s);
  });

  it('enquanto envia, outra leitura é ignorada: uma visita por leitura', () => {
    const s = checkinReducer(scanning, { type: 'scanned', raw: LINK });
    expect(checkinReducer(s, { type: 'scanned', raw: LINK })).toBe(s);
  });

  it('a resposta da API vira o resultado', () => {
    const s = checkinReducer(scanning, { type: 'scanned', raw: LINK });
    const r = result();
    expect(checkinReducer(s, { type: 'succeeded', result: r })).toEqual({
      step: 'done',
      result: r,
    });
  });

  it('o erro 400 é o QR vencido, com "Ler de novo"', () => {
    const s = checkinReducer(scanning, { type: 'scanned', raw: LINK });
    const failed = checkinReducer(s, {
      type: 'failed',
      error: new ApiError('Bad Request', 400),
    });
    expect(failed).toEqual({ step: 'failed', message: INVALID_QR_MESSAGE });
    expect(checkinReducer(failed, { type: 'rescan' })).toEqual(scanning);
  });

  it('resultado e erro fora do envio não fazem nada', () => {
    expect(checkinReducer(scanning, { type: 'succeeded', result: result() })).toBe(scanning);
    expect(checkinReducer(scanning, { type: 'failed', error: new Error('x') })).toBe(scanning);
  });
});

describe('checkinErrorMessage', () => {
  it('400 é o texto do QR inválido', () => {
    expect(checkinErrorMessage(new ApiError('qualquer', 400))).toBe(INVALID_QR_MESSAGE);
  });

  it('404 é quem não é membro ativo da comunidade', () => {
    expect(checkinErrorMessage(new ApiError('Group not found', 404))).toBe(
      'Você não é membro ativo desta academia no Fatia.',
    );
  });

  it('429 pede para esperar', () => {
    expect(checkinErrorMessage(new ApiError('Too Many Requests', 429))).toBe(
      'Muitas leituras seguidas. Espere um minuto e tente de novo.',
    );
  });

  it('o resto é falha de rede ou do servidor', () => {
    expect(checkinErrorMessage(new Error('Network request failed'))).toBe(
      'Não deu para registrar a visita agora. Tente de novo.',
    );
  });
});

describe('checkinResultTitle', () => {
  it('visita nova é "Visita registrada"', () => {
    expect(checkinResultTitle(result())).toBe('Visita registrada');
  });

  it('a segunda leitura do dia avisa que já estava registrada', () => {
    expect(checkinResultTitle(result({ alreadyRegistered: true }))).toBe(
      'Você já registrou a visita de hoje',
    );
  });
});

describe('checkinFromLink (o QR aberto pela câmera do celular)', () => {
  it('lê o id da rota e o `t` da query', () => {
    expect(checkinFromLink({ id: GROUP, t: 'qr-de-teste' })).toEqual({
      groupId: GROUP,
      token: 'qr-de-teste',
    });
  });

  it('sem token ou com id que não é de comunidade, nulo', () => {
    expect(checkinFromLink({ id: GROUP })).toBeNull();
    expect(checkinFromLink({ id: 'abc', t: 'qr-de-teste' })).toBeNull();
    expect(checkinFromLink({ id: [GROUP, GROUP], t: 'x' })).toBeNull();
  });
});
