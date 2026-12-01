import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { NutritionController } from '../nutrition.controller';
import type { OffFoodService, ResultadoDaConsulta } from '../off-food.service';
import type { FoodService } from '../food.service';
import type { CurrentUserPayload } from '../../common/decorators/current-user.decorator';

/**
 * A tradução do resultado da consulta em status HTTP é contrato de UI, não
 * detalhe: o app distingue "cadastre este produto" (404) de "tente de novo"
 * (503) pelo status, e trocar um pelo outro manda a pessoa preencher um
 * formulário inteiro só porque o Open Food Facts piscou.
 */
const USER = { id: 'user-a' } as CurrentUserPayload;

function controller(
  resultado: ResultadoDaConsulta,
  proprio: unknown = null,
): {
  ctrl: NutritionController;
  off: { lookup: jest.Mock };
  foods: { findByBarcode: jest.Mock };
} {
  const off = { lookup: jest.fn().mockResolvedValue(resultado) };
  const foods = { findByBarcode: jest.fn().mockResolvedValue(proprio) };
  const nada = null as never;
  const ctrl = new NutritionController(
    foods as unknown as FoodService,
    off as unknown as OffFoodService,
    nada,
    nada,
    nada,
    nada,
    nada,
    nada,
    nada,
    nada,
    nada,
    nada,
    nada,
    nada,
    nada,
  );
  return { ctrl, off, foods };
}

describe('NutritionController — GET foods/barcode/:code', () => {
  it('devolve o produto com a atribuição da ODbL junto', async () => {
    const { ctrl } = controller({
      status: 'ok',
      product: {
        barcode: '7891000100103',
        name: 'Leite Condensado Integral moça',
        brand: 'Nestlé',
        basis: '100g',
        kcalPer100g: 325,
        proteinPer100g: 7,
        carbsPer100g: 55,
        fatPer100g: 8,
        servingSize: 20,
        servingLabel: '20 g',
      },
    });

    const resposta = await ctrl.lookupBarcode(USER, '7891000100103');

    expect(resposta).toMatchObject({
      status: 'ok',
      attribution: {
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
        url: 'https://world.openfoodfacts.org/product/7891000100103',
      },
    });
  });

  it('ficha incompleta é 200 com o que falta, não erro', async () => {
    // É resultado útil: o app abre o cadastro manual já preenchido. Devolver
    // erro aqui jogaria fora o nome e os macros que vieram.
    const { ctrl } = controller({
      status: 'incomplete',
      missing: ['proteinPer100g'],
      partial: { barcode: '7891910000197', basis: '100g', name: 'União Refinado' },
    });

    const resposta = await ctrl.lookupBarcode(USER, '7891910000197');

    expect(resposta).toMatchObject({ status: 'incomplete', missing: ['proteinPer100g'] });
  });

  it('código não cadastrado no OFF vira 404', async () => {
    const { ctrl } = controller({ status: 'not_found' });
    await expect(ctrl.lookupBarcode(USER, '7891962057014')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('código malformado vira 400', async () => {
    const { ctrl } = controller({ status: 'invalid_barcode' });
    await expect(ctrl.lookupBarcode(USER, 'abc')).rejects.toBeInstanceOf(BadRequestException);
    await expect(ctrl.lookupBarcode(USER, 'abc')).rejects.toThrow('Código de barras inválido.');
  });

  it('OFF fora do ar vira 503, e não 404', async () => {
    // 404 aqui mandaria a pessoa cadastrar à mão um produto que o OFF conhece.
    const { ctrl } = controller({ status: 'unavailable' });
    await expect(ctrl.lookupBarcode(USER, '7891000100103')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(ctrl.lookupBarcode(USER, '7891000100103')).rejects.toThrow(
      'O Open Food Facts não respondeu. Tente de novo.',
    );
  });

  it('repassa o código como veio, sem nada do usuário', async () => {
    const { ctrl, off } = controller({ status: 'not_found' });
    await expect(ctrl.lookupBarcode(USER, '7891000100103')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(off.lookup).toHaveBeenCalledWith('7891000100103');
    expect(off.lookup).toHaveBeenCalledTimes(1);
  });

  it('o alimento próprio ligado ao código vem antes do OFF, que nem é consultado (#375)', async () => {
    const meu = { id: 7, name: 'Granola da casa', barcode: '7891000100103', portions: [] };
    const { ctrl, off, foods } = controller({ status: 'not_found' }, meu);

    await expect(ctrl.lookupBarcode(USER, '7891000100103')).resolves.toEqual({
      status: 'own',
      food: meu,
    });
    expect(foods.findByBarcode).toHaveBeenCalledWith('user-a', '7891000100103');
    expect(off.lookup).not.toHaveBeenCalled();
  });
});
