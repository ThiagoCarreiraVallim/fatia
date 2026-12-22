import { setTimeout as waitForTimers } from 'node:timers/promises';
import { afterAll } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Ao desmontar uma folha, o FocusScope do Radix devolve o foco com setTimeout(0).
// Antes de o Vitest trocar o jsdom deste arquivo, deixe esse evento chegar ao
// documento que criou a folha. O relógio real independe dos timers falsos dos testes.
afterAll(async () => {
  await waitForTimers(0);
});

// O jsdom não implementa a captura de ponteiro, e o vaul (folhas como a ConfirmSheet) a chama
// no pointerdown de qualquer coisa dentro da folha. Sem isto, clicar num botão da folha vira
// erro não tratado e derruba a execução.
if (typeof Element !== 'undefined' && !Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
}
