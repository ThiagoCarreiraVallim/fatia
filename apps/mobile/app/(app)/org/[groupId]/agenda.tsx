import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  cancelConfirmCopy,
  communityAgendaAdminApi,
  formatMinute,
  shortDateLabel,
  occurrencePlaceLabel,
  todayIn,
  type ManageOccurrence,
  type MyGroup,
} from '@fatia/api-client';
import { apiMessage, OrgPanel, PanelCard } from '@/components/org/org-panel';
import {
  Button,
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTextInput,
  DrawerTitle,
  EmptyState,
  LoadingState,
  cn,
} from '@/components/ui';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';

const KEY = (groupId: string, day: string) =>
  ['community', 'org', groupId, 'agenda', day, day] as const;

/**
 * A confirmação do "Cancelar" (Pn-M5): o motivo, que aparece riscado na agenda,
 * e quantos recebem o aviso (ou "menos de 5"). Só esta aula, só hoje.
 */
function CancelSheet({
  g,
  occurrence,
  onClose,
}: {
  g: MyGroup;
  occurrence: ManageOccurrence | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const cancel = useMutation({
    mutationFn: () =>
      communityAgendaAdminApi.cancel(g.id, occurrence!.id, { reason: reason.trim(), scope: 'one' }),
    onSuccess: () => {
      toast.show({ message: 'Cancelada. Quem marcou Vou foi avisado.' });
      void qc.invalidateQueries({ queryKey: ['community', 'org', g.id, 'agenda'] });
      void qc.invalidateQueries({ queryKey: ['community', 'agenda', g.id] });
      setReason('');
      onClose();
    },
    onError: (err) => toast.show({ message: apiMessage(err, 'Não deu para cancelar agora.') }),
  });
  return (
    <Drawer open={occurrence !== null} onOpenChange={(o) => (!o ? onClose() : undefined)}>
      <DrawerContent className="px-5">
        {occurrence ? (
          <>
            <DrawerHeader>
              <DrawerTitle>{`Cancelar ${occurrence.title} só hoje?`}</DrawerTitle>
              <DrawerDescription>
                {cancelConfirmCopy(occurrence.going, occurrence.kind)}
              </DrawerDescription>
            </DrawerHeader>
            <View className="gap-1">
              <Text className="text-sm font-medium text-foreground">Motivo</Text>
              <DrawerTextInput
                accessibilityLabel="Motivo"
                value={reason}
                maxLength={200}
                placeholder="Ex.: professor doente"
                onChangeText={setReason}
                className="min-h-12 rounded-field bg-card px-4 text-foreground"
              />
              <Text className="text-xs text-muted-foreground">Aparece na agenda, riscada.</Text>
            </View>
            <View className="mt-5 gap-2">
              <Button
                variant="destructive"
                disabled={!reason.trim() || cancel.isPending}
                onPress={() => cancel.mutate()}
              >
                Cancelar aula
              </Button>
              <Button variant="ghost" onPress={onClose}>
                Voltar
              </Button>
            </View>
          </>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}

function TodayAgenda({ g, onCancel }: { g: MyGroup; onCancel: (o: ManageOccurrence) => void }) {
  const hoje = todayIn(g.timezone);
  const q = useQuery({
    queryKey: KEY(g.id, hoje),
    queryFn: () => communityAgendaAdminApi.manage(g.id, { from: hoje, to: hoje }),
  });
  if (q.isPending) return <LoadingState label="Carregando a agenda de hoje…" />;
  if (q.isError)
    return (
      <Text className="text-sm text-danger">
        {apiMessage(q.error, 'Não deu para abrir a agenda.')}
      </Text>
    );
  const lista = q.data.occurrences.filter((o) => o.status !== 'DRAFT');
  return (
    <View className="gap-3">
      <Text className="px-1 text-sm text-muted-foreground">
        {`${shortDateLabel(hoje)} · ${g.name}`}
      </Text>
      {lista.length === 0 ? (
        <EmptyState title="Sem aulas hoje" description="Nada publicado na agenda para hoje." />
      ) : (
        lista.map((o) => (
          <PanelCard key={o.id}>
            <View className="flex-row flex-wrap items-center gap-3">
              <View className="shrink-0">
                <Text
                  className={cn(
                    'font-display text-[17px]',
                    o.canceled ? 'text-faint line-through' : 'text-foreground',
                  )}
                >
                  {formatMinute(o.startMinute)}
                </Text>
                <Text className="text-xs text-muted-foreground">{o.durationMin} min</Text>
              </View>
              <View className="min-w-0 grow basis-32">
                <Text
                  className={cn(
                    'font-semibold',
                    o.canceled ? 'text-faint line-through' : 'text-foreground',
                  )}
                >
                  {o.title}
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {o.canceled
                    ? `Cancelada${o.canceledReason ? ` · ${o.canceledReason}` : ''}`
                    : occurrencePlaceLabel(o)}
                </Text>
              </View>
              <View className="shrink-0 items-end">
                <Text className="font-display text-sm text-foreground">
                  {o.canceled ? '—' : o.going === null ? '<5' : String(o.going)}
                </Text>
                <Text className="text-xs text-muted-foreground">vou</Text>
              </View>
              {!o.canceled && new Date(o.endsAt) > new Date() ? (
                <Button
                  size="sm"
                  className="min-h-11 px-3"
                  variant="outline"
                  accessibilityLabel={`Cancelar ${o.title}`}
                  onPress={() => onCancel(o)}
                >
                  Cancelar
                </Button>
              ) : null}
            </View>
          </PanelCard>
        ))
      )}
      <Text className="px-1 text-xs text-muted-foreground">
        “Vou” é interesse. Reserva e presença ficam no app da academia. Montar e editar a agenda
        fica no painel da web.
      </Text>
    </View>
  );
}

/**
 * A agenda de hoje no celular da equipe (Pn-M5, #397): as aulas e eventos de
 * hoje com "N vão" (ou "menos de 5") e "Cancelar" com confirmação. O resto
 * (mês, semana, criar e editar) é do painel da web (Pn-39*), e o painel no
 * celular completo é da #414.
 */
export default function OrgAgendaScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const [cancelando, setCancelando] = useState<ManageOccurrence | null>(null);
  return (
    <OrgPanel
      groupId={groupId}
      title="Agenda de hoje"
      drawers={(g) => (
        <CancelSheet g={g} occurrence={cancelando} onClose={() => setCancelando(null)} />
      )}
    >
      {(g) => <TodayAgenda g={g} onCancel={setCancelando} />}
    </OrgPanel>
  );
}
