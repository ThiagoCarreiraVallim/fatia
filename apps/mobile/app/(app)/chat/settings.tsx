import { Pressable, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Apple,
  BookOpen,
  ChevronRight,
  Crown,
  Dumbbell,
  Link2,
  Lock,
  Search,
  Target,
  type LucideIcon,
} from 'lucide-react-native';
import {
  AI_NEVER_AUTOMATIC,
  AI_SETTINGS_COPY,
  AI_WRITE_CATEGORIES,
  AI_WRITE_MODE_LABELS,
  getAiSettings,
  memoryCountLabel,
  nextAiWriteMode,
  setAiWriteMode,
  type AiSettings,
  type AiWriteCategory,
  type AiWriteMode,
} from '@fatia/api-client';
import { Text } from '@/components/ui/text';
import { usePageLink } from '@/components/layout/page-focus';
import { haptic } from '@/theme/haptics';
import { Screen } from '@/components/layout/screen';
import { ErrorState, LoadingState, Switch, cn } from '@/components/ui';
import { CHAT_KEYS } from '@/chat/chat-provider';
import { useWebSearchSwitch } from '@/chat/ai-consent';
import { colors } from '@/theme/colors';

/** O ícone de cada categoria, como na prancha Al-M24. */
const CATEGORY_ICONS: Record<AiWriteCategory, LucideIcon> = {
  DAY_LOG: Apple,
  WORKOUT: Dumbbell,
  GOALS: Target,
  MEMORIES: BookOpen,
};

const COR_DO_MODO: Record<AiWriteMode, string> = {
  ASK: 'bg-muted',
  AUTO: 'bg-primary/15',
  OFF: 'bg-muted/50',
};

/**
 * Config da IA (prancha Al-M24, ADR 039): o modo de cada categoria (toque gira Perguntar
 * antes → Automático → Desligado), o que nunca é automático, a busca na web (só aqui: saiu do
 * topo do chat, #487) e os atalhos. A escolha do agente fica na conversa nova, como antes.
 */
export default function AiSettingsScreen() {
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const qc = useQueryClient();
  const config = useQuery({ queryKey: CHAT_KEYS.settings, queryFn: getAiSettings });
  const changeMode = useMutation({
    mutationFn: ({ categoria, modo }: { categoria: AiWriteCategory; modo: AiWriteMode }) =>
      setAiWriteMode(categoria, modo),
    onSuccess: (modes) => {
      haptic('selection');
      qc.setQueryData<AiSettings>(CHAT_KEYS.settings, (antes) =>
        antes ? { ...antes, modes } : antes,
      );
    },
  });
  const busca = useWebSearchSwitch();
  const textos = AI_SETTINGS_COPY;
  const dados = config.data;

  return (
    <Screen
      title={textos.title}
      onRefresh={() => void config.refetch()}
      refreshing={config.isRefetching}
    >
      <View className="gap-5 p-4 pb-8">
        {config.isPending ? <LoadingState /> : null}
        {config.isError ? (
          <ErrorState error={config.error} onRetry={() => config.refetch()} />
        ) : null}
        {dados ? (
          <>
            <View className="gap-2">
              <Text className="text-sm font-semibold text-foreground">{textos.modesTitle}</Text>
              <View className="rounded-xl border border-border bg-card">
                {AI_WRITE_CATEGORIES.map((c, i) => {
                  const modo = dados.modes[c.key];
                  const Icone = CATEGORY_ICONS[c.key];
                  return (
                    <Pressable
                      key={c.key}
                      accessibilityRole="button"
                      accessibilityLabel={`${c.title}: ${AI_WRITE_MODE_LABELS[modo]}. Toque para trocar`}
                      accessibilityState={{
                        disabled: changeMode.isPending,
                        busy: changeMode.isPending && changeMode.variables?.categoria === c.key,
                      }}
                      disabled={changeMode.isPending}
                      onPress={() =>
                        changeMode.mutate({ categoria: c.key, modo: nextAiWriteMode(modo) })
                      }
                      className={cn(
                        'min-h-14 flex-row flex-wrap items-center gap-3 px-4 py-3',
                        i > 0 && 'border-t border-border',
                      )}
                    >
                      <Icone size={16} color={colors.mutedForeground} />
                      <View className={fontScale >= 1.3 ? 'grow basis-3/4' : 'grow basis-36'}>
                        <Text className="text-sm font-semibold text-foreground">{c.title}</Text>
                        <Text className="text-xs text-muted-foreground">{c.description}</Text>
                      </View>
                      <View
                        className={cn(
                          'ml-auto max-w-full rounded-full px-3 py-1',
                          COR_DO_MODO[modo],
                        )}
                      >
                        <Text className="text-xs font-semibold text-foreground">
                          {AI_WRITE_MODE_LABELS[modo]}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {changeMode.isError ? (
                <Text accessibilityRole="alert" className="text-xs text-destructive">
                  Não consegui mudar agora. Tente de novo.
                </Text>
              ) : null}
              <Text className="text-xs text-muted-foreground">{textos.modesNote}</Text>
              <Text className="text-xs text-muted-foreground">{textos.offNote}</Text>
            </View>

            <View className="gap-2 rounded-xl bg-muted p-4">
              <Text className="text-sm font-semibold text-foreground">{textos.neverTitle}</Text>
              {AI_NEVER_AUTOMATIC.map((item) => (
                <View key={item} className="flex-row items-center gap-2">
                  <Lock size={14} color={colors.mutedForeground} />
                  <Text className="flex-1 text-sm text-foreground">{item}</Text>
                </View>
              ))}
              <Text className="text-xs text-muted-foreground">{textos.neverNote}</Text>
            </View>

            <View className="gap-2">
              <View className="min-h-14 flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
                <Search size={16} color={colors.mutedForeground} />
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-foreground">{textos.webTitle}</Text>
                  <Text className="text-xs text-muted-foreground">{textos.webDescription}</Text>
                </View>
                <Switch
                  checked={dados.webSearchEnabled}
                  label={textos.webTitle}
                  onCheckedChange={(ligada) =>
                    busca.mutate(ligada, {
                      onSuccess: () =>
                        qc.setQueryData<AiSettings>(CHAT_KEYS.settings, (antes) =>
                          antes ? { ...antes, webSearchEnabled: ligada } : antes,
                        ),
                    })
                  }
                />
              </View>
              <Text className="text-xs text-muted-foreground">{textos.webNote}</Text>
            </View>

            <View className="gap-1">
              <Text className="text-xs font-semibold uppercase text-muted-foreground">
                {textos.moreTitle}
              </Text>
              <View className="rounded-xl border border-border bg-card">
                <SettingsLink
                  icon={BookOpen}
                  label={textos.memories}
                  detalhe={memoryCountLabel(dados.memories.count, dados.memories.limit)}
                  onPress={() => router.push('/chat/memories')}
                />
                <SettingsLink
                  icon={Link2}
                  label={textos.ownAi}
                  onPress={() => router.push('/profile/connect')}
                  borda
                />
                <SettingsLink
                  icon={Crown}
                  label={textos.plan}
                  onPress={() => router.push('/plan')}
                  borda
                />
              </View>
            </View>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

function SettingsLink({
  icon: Icone,
  label,
  detalhe,
  onPress,
  borda,
}: {
  icon: LucideIcon;
  label: string;
  detalhe?: string;
  onPress: () => void;
  borda?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={detalhe ? `${label}, ${detalhe}` : label}
      {...usePageLink(onPress)}
      className={cn(
        'min-h-12 flex-row items-center gap-3 px-4 py-2',
        borda && 'border-t border-border',
      )}
    >
      <Icone size={16} color={colors.mutedForeground} />
      <Text className="flex-1 text-sm text-foreground">{label}</Text>
      {detalhe ? <Text className="text-xs text-muted-foreground">{detalhe}</Text> : null}
      <ChevronRight size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}
