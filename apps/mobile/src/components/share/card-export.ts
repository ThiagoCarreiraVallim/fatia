import type { ShareCardFonts } from '@fatia/api-client';

/**
 * Cards para o Instagram no app (#392), sem React. O PNG sai do próprio
 * `react-native-svg` (`toDataURL`), que já vem no Expo Go: nenhum módulo
 * nativo novo. Instagram e galeria só onde existirem; senão, a folha do
 * sistema.
 */

/** As famílias que o `expo-font` carrega no `_layout` (uma por peso). */
export const CARD_FONTS: ShareCardFonts = {
  display: 'Sora_700Bold',
  body: { 600: 'Manrope_600SemiBold', 700: 'Manrope_700Bold', 800: 'Manrope_800ExtraBold' },
  weights: false,
};

export type CardAction = 'stories' | 'save' | 'more';

export interface CardExportDeps {
  /** Grava o PNG e devolve o `file://`. */
  writePng: (base64: string, fileName: string) => string;
  shareAvailable: () => Promise<boolean>;
  share: (uri: string, title: string) => Promise<void>;
  /** Pede a permissão de só gravar e salva; `false` sem permissão. */
  saveToGallery: (uri: string) => Promise<boolean>;
}

export type CardExportResult = 'shared' | 'saved' | 'unavailable';

/**
 * Stories e Mais abrem a folha do sistema com o PNG (o Instagram aparece nela
 * com "Stories"; o WhatsApp também). Salvar grava na galeria; sem permissão,
 * cai na folha, que tem "Salvar imagem".
 */
export async function exportCard(
  action: CardAction,
  base64: string,
  fileName: string,
  deps: CardExportDeps,
): Promise<CardExportResult> {
  const uri = deps.writePng(base64, fileName);
  if (action === 'save' && (await deps.saveToGallery(uri).catch(() => false))) return 'saved';
  if (!(await deps.shareAvailable())) return 'unavailable';
  await deps.share(uri, action === 'stories' ? 'Compartilhar nos Stories' : 'Compartilhar card');
  return 'shared';
}

export function exportMessage(action: CardAction, result: CardExportResult): string | null {
  if (result === 'saved') return 'Imagem salva na galeria';
  if (result === 'unavailable') return 'Este aparelho não tem como compartilhar a imagem.';
  // Sem a permissão (sempre no Expo Go, que não dá a galeria no Android), a folha abre.
  if (action === 'save') return 'Sem acesso à galeria: escolha onde guardar a imagem.';
  return null;
}
