import { describe, expect, it } from 'vitest';
import { ApiError, NETWORK_ERROR_TEXT } from '@fatia/api-client';
import { MEAL_CONFLICT_MESSAGE, errorMessage } from '../error-message';

describe('errorMessage (web)', () => {
  it('409 vira a frase de refeição duplicada', () => {
    expect(errorMessage(new ApiError('Refeição idêntica já registrada (id x)', 409))).toBe(
      MEAL_CONFLICT_MESSAGE,
    );
  });

  it('"TypeError: Failed to fetch" do navegador vira sem conexão (#493)', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe(NETWORK_ERROR_TEXT.offline);
  });

  it('5xx não mostra o texto do servidor', () => {
    expect(errorMessage(new ApiError('Internal server error', 500))).not.toMatch(/Internal/);
  });
});
