import { useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Svg, { parse } from 'react-native-svg';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library/legacy';
import {
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  SHARE_CARDS,
  availableShareCards,
  bodyToggleCaption,
  buildShareCardSvg,
  fetchShareCardData,
  isShareCardKind,
  progressApi,
  shareCardFileName,
  shareSignature,
  stepShareCard,
  usersApi,
  weekApi,
  workoutApi,
  type ShareCardKind,
  type ShareNameChoice,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { ErrorState, Segmented, Skeleton, Switch, useToast } from '@/components/ui';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/components/ui/utils';
import {
  CARD_FONTS,
  exportCard,
  exportMessage,
  type CardAction,
  type CardExportDeps,
} from '@/components/share/card-export';
import { colors } from '@/theme/colors';

const deps: CardExportDeps = {
  writePng: (base64, fileName) => {
    const file = new File(Paths.cache, fileName);
    if (file.exists) file.delete();
    file.create();
    file.write(base64, { encoding: 'base64' });
    return file.uri;
  },
  shareAvailable: () => Sharing.isAvailableAsync(),
  share: (uri, title) =>
    Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: title, UTI: 'public.png' }),
  saveToGallery: async (uri) => {
    const perm = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
    if (!perm.granted) return false;
    await MediaLibrary.saveToLibraryAsync(uri);
    return true;
  },
};

/**
 * "Criar card" (prancha Al-S6, #392): a prévia, os 5 modelos, a chave "Mostrar
 * peso e medidas" (desligada por padrão), o nome e Stories, Salvar e Mais. O
 * PNG de 1080×1920 sai do SVG aqui no aparelho; nada vai ao servidor.
 */
export default function ShareCardScreen() {
  const params = useLocalSearchParams<{ card?: string; session?: string; date?: string }>();
  const initial: ShareCardKind = isShareCardKind(params.card) ? params.card : 'week';
  const toast = useToast();
  const qc = useQueryClient();
  const svgRef = useRef<Svg>(null);

  const me = useQuery({ queryKey: ['users', 'me'], queryFn: () => usersApi.me() });
  const data = useQuery({
    queryKey: ['share-card', params.session ?? 'last', params.date ?? 'today'],
    queryFn: () =>
      fetchShareCardData(
        {
          today: () => progressApi.today(),
          week: (d) => weekApi.get(d),
          lastSessions: () => workoutApi.listSessions({ limit: 5 }),
          summary: (id) => workoutApi.getSessionSummary(id),
          records: () => workoutApi.listPersonalRecords(),
        },
        { session: params.session, date: params.date },
      ),
  });

  const kinds = useMemo(
    () => availableShareCards({ hasWorkout: !!data.data?.workout }),
    [data.data?.workout],
  );
  const [kind, setKind] = useState<ShareCardKind>(initial);
  const current = kinds.includes(kind) ? kind : (kinds[0] ?? 'week');
  const [showBody, setShowBody] = useState<boolean | null>(null);
  const body = showBody ?? me.data?.shareShowBody ?? false;
  const [nameChoice, setNameChoice] = useState<ShareNameChoice>('none');
  const [busy, setBusy] = useState(false);

  const remember = useMutation({
    mutationFn: (v: boolean) => usersApi.updateMe({ shareShowBody: v }),
    onSuccess: (u) => qc.setQueryData(['users', 'me'], u),
  });

  const ast = useMemo(() => {
    if (!data.data) return null;
    const xml = buildShareCardSvg(
      current,
      data.data,
      { showBody: body, signature: shareSignature(nameChoice, me.data ?? null) },
      CARD_FONTS,
    );
    return xml ? parse(xml) : null;
  }, [current, data.data, body, nameChoice, me.data]);

  const meta = SHARE_CARDS.find((c) => c.kind === current)!;
  const fileName = shareCardFileName(
    current,
    data.data?.today?.date ?? data.data?.week?.weekStart ?? 'card',
  );

  function run(action: CardAction) {
    const svg = svgRef.current;
    if (!svg || busy) return;
    setBusy(true);
    svg.toDataURL(
      (base64) => {
        exportCard(action, base64, fileName, deps)
          .then((r) => {
            const msg = exportMessage(action, r);
            if (msg) toast.show({ message: msg });
          })
          .catch(() => toast.show({ message: 'Não deu para criar a imagem. Tente de novo.' }))
          .finally(() => setBusy(false));
      },
      { width: SHARE_CARD_WIDTH, height: SHARE_CARD_HEIGHT },
    );
  }

  if (data.isError) {
    return (
      <Screen>
        <ErrorState error={data.error} onRetry={() => void data.refetch()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View className="items-center gap-4 px-4 pb-6 pt-2">
        <View className="w-full flex-row items-center justify-between">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Card anterior"
            hitSlop={8}
            onPress={() => setKind(stepShareCard(kinds, current, -1))}
            className="h-11 w-11 items-center justify-center rounded-full bg-card"
          >
            <Icon name="chevL" size={18} color={colors.foreground} />
          </Pressable>
          <View
            accessibilityLabel={`Prévia do card: ${meta.name}`}
            className="h-[448px] w-[252px] overflow-hidden rounded-[22px] bg-[#0b0b0b]"
          >
            {ast ? (
              <Svg ref={svgRef} {...ast.props} width={252} height={448}>
                {ast.children}
              </Svg>
            ) : (
              <Skeleton height={448} width={252} />
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próximo card"
            hitSlop={8}
            onPress={() => setKind(stepShareCard(kinds, current, 1))}
            className="h-11 w-11 items-center justify-center rounded-full bg-card"
          >
            <Icon name="chevR" size={18} color={colors.foreground} />
          </Pressable>
        </View>

        <View className="items-center gap-1">
          <Text className="text-[17px] font-bold text-foreground">{meta.name}</Text>
          <Text className="text-[13px] text-muted-foreground">{meta.sub}</Text>
          <View className="mt-1.5 flex-row gap-1.5">
            {kinds.map((k) => {
              const m = SHARE_CARDS.find((c) => c.kind === k)!;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  accessibilityLabel={m.name}
                  accessibilityState={{ selected: k === current }}
                  hitSlop={8}
                  onPress={() => setKind(k)}
                  className={cn(
                    'h-2 rounded-full',
                    k === current ? 'w-[22px] bg-primary' : 'w-2 bg-surface-3',
                  )}
                />
              );
            })}
          </View>
        </View>

        <View className="min-h-[52px] w-full flex-row items-center gap-3 rounded-card bg-card px-4 py-2">
          <Icon name="eye" size={16} color={colors.mutedForeground} />
          <View className="flex-1 gap-0.5">
            <Text className="text-sm font-bold text-foreground">Mostrar peso e medidas</Text>
            <Text className="text-xs text-muted-foreground">
              {bodyToggleCaption(current, body, data.data?.week ?? null)}
            </Text>
          </View>
          <Switch
            label="Mostrar peso e medidas"
            checked={body}
            onCheckedChange={(v) => {
              setShowBody(v);
              remember.mutate(v);
            }}
          />
        </View>

        <View className="w-full flex-row items-center justify-between gap-3 rounded-card bg-card px-4 py-2">
          <Text className="text-sm font-bold text-foreground">Nome no card</Text>
          <Segmented<ShareNameChoice>
            label="Nome no card"
            value={nameChoice}
            onChange={setNameChoice}
            options={[
              { value: 'none', label: 'Sem nome' },
              // Sem apelido, a opção não aparece.
              ...(me.data?.nickname?.trim()
                ? [{ value: 'nickname' as const, label: 'Apelido' }]
                : []),
              { value: 'name', label: 'Nome' },
            ]}
          />
        </View>

        <View className="w-full flex-row gap-2">
          <ActionButton
            label="Stories"
            icon="image"
            primary
            disabled={!ast || busy}
            onPress={() => run('stories')}
            className="flex-[2]"
          />
          <ActionButton
            label="Salvar"
            a11y="Salvar imagem"
            icon="download"
            disabled={!ast || busy}
            onPress={() => run('save')}
          />
          <ActionButton
            label="Mais"
            a11y="Mais opções"
            icon="share"
            disabled={!ast || busy}
            onPress={() => run('more')}
          />
        </View>
      </View>
    </Screen>
  );
}

function ActionButton({
  label,
  a11y,
  icon,
  primary,
  disabled,
  onPress,
  className,
}: {
  label: string;
  a11y?: string;
  icon: 'image' | 'download' | 'share';
  primary?: boolean;
  disabled: boolean;
  onPress: () => void;
  className?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn(
        'h-14 flex-1 flex-row items-center justify-center gap-2 rounded-field',
        primary ? 'bg-primary' : 'bg-card',
        disabled && 'opacity-50',
        className,
      )}
    >
      <Icon
        name={icon}
        size={16}
        color={primary ? colors.primaryForeground : colors.foreground}
      />
      <Text
        className={cn(
          'text-[15px] font-bold',
          primary ? 'text-primary-foreground' : 'text-foreground',
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}
