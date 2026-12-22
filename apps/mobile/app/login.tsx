import { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { AccountForm } from '@/components/auth/account-form';
import { Text } from '@/components/ui';
import { openLegal } from '@/components/profile/legal';
import { missingEnvVars } from '@/env';

/**
 * Onb-01b · Conta direta, o mesmo de `apps/web/src/app/(auth)/login/page.tsx`.
 *
 * No PWA o formulário vai a `/api/logto/sign-in` e o servidor conduz o fluxo.
 * Aqui o botão abre o navegador do sistema e o app conclui a troca do código —
 * ver `src/auth/auth-context.tsx`.
 */
export default function LoginScreen() {
  const { status } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const missing = missingEnvVars();

  useEffect(() => {
    if (status === 'signedIn') router.replace('/');
  }, [status, router]);

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      className="flex-1 bg-background"
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + 28,
        paddingBottom: insets.bottom + 24,
        paddingHorizontal: 24,
        gap: 14,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <View className="gap-2">
        <Text className="font-display text-[26px] text-primary">Fatia</Text>
        <Text
          accessibilityRole="header"
          className="font-display text-[29px] leading-[33px] text-foreground"
        >
          {'Comer e treinar,\nregistrado em segundos.'}
        </Text>
      </View>
      {missing.length > 0 ? (
        // Sem isto a tela seria um botão que não faz nada e um erro só visível
        // no console do Metro — o modo mais lento de descobrir que faltou o .env.
        <View className="gap-2 rounded-md border border-destructive p-3">
          <Text className="text-sm font-medium text-foreground">Configuração incompleta</Text>
          <Text className="text-xs text-muted-foreground">
            Faltando: {missing.join(', ')}. Copie apps/mobile/.env.example para apps/mobile/.env e
            reinicie o Metro.
          </Text>
        </View>
      ) : (
        <View className="mt-2">
          <AccountForm />
        </View>
      )}
      <View className="flex-1" />
      <View className="flex-row flex-wrap items-center justify-center gap-x-1">
        <Text className="text-center text-xs text-faint">Ao continuar você aceita os</Text>
        <Pressable
          accessibilityRole="link"
          className="min-h-11 min-w-11 items-center justify-center"
          onPress={() => openLegal('/terms')}
        >
          <Text className="text-xs text-faint underline">Termos</Text>
        </Pressable>
        <Text className="text-xs text-faint">e a</Text>
        <Pressable
          accessibilityRole="link"
          className="min-h-11 min-w-11 items-center justify-center"
          onPress={() => openLegal('/privacy')}
        >
          <Text className="text-xs text-faint underline">Privacidade</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
