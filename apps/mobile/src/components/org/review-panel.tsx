import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  panelHref,
  reviewApi,
  reviewKindLabel,
  reviewLine,
  reviewWhatsappText,
  riskKindLabel,
  riskLine,
  riskWhatsappText,
  splitReview,
  whatsappTextHref,
  type MyGroup,
  type PanelReviewItem,
} from '@fatia/api-client';
import { Button, EmptyState, ErrorState, LoadingState, Segmented, useToast } from '@/components/ui';
import { Text } from '@/components/ui/text';
import { apiMessage } from './org-panel';

type Tab = 'review' | 'risk';

const quando = (iso: string | null) => {
  if (!iso) return '';
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`;
};

function abrirWhats(phone: string | null, text: string) {
  const href = phone ? whatsappTextHref(phone, text) : null;
  if (href) void Linking.openURL(href);
}

/**
 * "Para revisar" no celular (#414, Pn-M3): a mesma fila e o mesmo "Em risco"
 * do painel da web (#399), com "Abrir" (a ficha), WhatsApp e "Visto".
 */
export function ReviewPanel({ g, initial }: { g: MyGroup; initial: Tab }) {
  const [tab, setTab] = useState<Tab>(initial);
  return (
    <>
      <Segmented
        label="Fila"
        options={[
          { value: 'review', label: 'Para revisar' },
          { value: 'risk', label: 'Em risco' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'review' ? <Queue g={g} /> : <AtRisk g={g} />}
    </>
  );
}

function Queue({ g }: { g: MyGroup }) {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['community', 'org', g.id, 'review'];
  const fila = useQuery({ queryKey: key, queryFn: () => reviewApi.queue(g.id) });
  const visto = useMutation({
    mutationFn: (i: PanelReviewItem) => reviewApi.markSeen(g.id, i.kind, i.refId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
    onError: (e) => toast.show({ message: apiMessage(e, 'Não deu para marcar agora.') }),
  });
  if (fila.isPending) return <LoadingState label="Carregando a fila…" />;
  if (fila.isError) return <ErrorState error={fila.error} onRetry={() => void fila.refetch()} />;
  const { open } = splitReview(fila.data.items);
  if (open.length === 0) {
    return (
      <EmptyState
        title="Tudo visto"
        description="Quando alguém treinar ou responder, aparece aqui."
      />
    );
  }
  return (
    <>
      {open.map((i) => (
        <View key={`${i.kind}-${i.refId}`} className="gap-3 rounded-3xl bg-card p-4">
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 text-base font-semibold text-foreground">{i.name}</Text>
            <Text className="text-xs text-muted-foreground">{quando(i.at)}</Text>
          </View>
          <Text className="text-sm text-foreground">
            {`${reviewKindLabel(i)} · ${reviewLine(i)}`}
          </Text>
          <View className="flex-row gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              onPress={() => router.push(`${panelHref(g.id, 'members')}/${i.membershipId}`)}
            >
              Abrir
            </Button>
            {i.whatsapp ? (
              <Button
                variant="secondary"
                className="flex-1"
                onPress={() => abrirWhats(i.whatsapp, reviewWhatsappText(i))}
              >
                WhatsApp
              </Button>
            ) : null}
            <Button
              variant="secondary"
              className="flex-1"
              disabled={visto.isPending}
              onPress={() => visto.mutate(i)}
            >
              Visto
            </Button>
          </View>
        </View>
      ))}
    </>
  );
}

function AtRisk({ g }: { g: MyGroup }) {
  const router = useRouter();
  const risco = useQuery({
    queryKey: ['community', 'org', g.id, 'at-risk'],
    queryFn: () => reviewApi.atRisk(g.id),
  });
  if (risco.isPending) return <LoadingState label="Carregando…" />;
  if (risco.isError) return <ErrorState error={risco.error} onRetry={() => void risco.refetch()} />;
  if (risco.data.rows.length === 0) {
    return (
      <EmptyState
        title="Ninguém em risco"
        description={`Sem ninguém parado há ${risco.data.riskDays} dias ou mais.`}
      />
    );
  }
  return (
    <>
      {risco.data.rows.map((r) => (
        <View key={r.membershipId} className="gap-3 rounded-3xl bg-card p-4">
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 text-base font-semibold text-foreground">{r.name}</Text>
            <Text className="text-xs text-muted-foreground">{riskKindLabel(r)}</Text>
          </View>
          <Text className="text-sm text-foreground">{riskLine(r)}</Text>
          <View className="flex-row gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              onPress={() => router.push(`${panelHref(g.id, 'members')}/${r.membershipId}`)}
            >
              Abrir
            </Button>
            {r.whatsapp ? (
              <Button
                variant="secondary"
                className="flex-1"
                onPress={() => abrirWhats(r.whatsapp, riskWhatsappText(r))}
              >
                WhatsApp
              </Button>
            ) : null}
          </View>
        </View>
      ))}
    </>
  );
}
