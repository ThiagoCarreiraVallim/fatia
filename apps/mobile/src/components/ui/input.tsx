import { forwardRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { cn } from './utils';
import { colors } from '@/theme/colors';

export interface InputProps extends TextInputProps {
  className?: string;
}

/**
 * `TextInput` com a cara do input do PWA.
 *
 * Dois detalhes que só existem no mobile e que, esquecidos, aparecem como bug de
 * usabilidade e não de código:
 *
 * - `placeholderTextColor` precisa ser passado explicitamente; o React Native
 *   não lê a cor do placeholder de estilo. O padrão do sistema é cinza claro,
 *   ilegível sobre o fundo escuro do app.
 * - `selectionColor` no verde da marca — o azul padrão do sistema destoa de
 *   tudo o resto.
 * - Texto grande (número de 34–40 px) com altura fixa: zere o padding vertical
 *   (`py-0`) e dê a altura da linha. Com o `py-2` daqui num `h-12`, sobram
 *   32 px para um texto de 34 e o Android esconde o número (#485).
 */
export const Input = forwardRef<TextInput, InputProps>(function Input(
  { className, ...props },
  ref,
) {
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={colors.placeholder}
      selectionColor={colors.primaryText}
      className={cn(
        'min-h-[44px] w-full rounded-md border border-input bg-card px-3 py-2 focus:border-ring font-sans text-sm text-foreground',
        props.editable === false && 'opacity-50',
        className,
      )}
      {...props}
    />
  );
});
