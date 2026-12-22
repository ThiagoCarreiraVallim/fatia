import { surface } from '@fatia/design';
/**
 * As classes dos quadrinhos do Hoje (Água, Passos, Peso, Sequência), num
 * arquivo sem tela para o teste ler (#515).
 *
 * `todayTile` vai direto no filho da linha: `flex-1 basis-0` divide a largura.
 * `todayTileFace` é a face tocável dentro de um invólucro que já divide a linha
 * (o `Animated.View` da entrada).
 */
export const todayTile = `flex-1 basis-0 gap-2 overflow-hidden ${surface.card} px-[18px] py-4`;
export const todayTileFace = `flex-grow gap-2 overflow-hidden ${surface.card} px-[18px] py-4`;
