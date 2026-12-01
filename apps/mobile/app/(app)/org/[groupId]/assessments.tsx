import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ASSESSMENT_SECTIONS,
  assessmentDay,
  orgApi,
  PERFORMER_LABEL,
  repeatLabel,
  SECTION_LABEL,
  teamAssessmentsApi,
  teamStatusLabel,
  type AssessmentPerformer,
  type AssessmentSection,
  type MyGroup,
  type TeamAssessmentRequest,
} from '@fatia/api-client';
import { apiMessage, OrgPanel, orgKeys } from '@/components/org/org-panel';
import { Button, Chip, EmptyState, LoadingState, cn, useToast } from '@/components/ui';
import { Text } from '@/components/ui/text';

/** YYYY-MM-DD daqui a N dias, no fuso do aparelho. */
function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const PRAZOS = [7, 14, 30] as const;
const REPETIR: (number | null)[] = [null, 30, 60, 90];
const PERFORMERS: AssessmentPerformer[] = ['MEMBER', 'TEAM'];

const requestsKey = (groupId: string) => ['community', 'org', groupId, 'assessments'] as const;

/** Pedir avaliação no celular (Pn-17c, #383): os mesmos campos do painel da web. */
function Pedir({ g, onDone }: { g: MyGroup; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const membros = useQuery({
    queryKey: orgKeys.members(g.id),
    queryFn: () => orgApi.members(g.id),
  });
  // Só quem compartilha algo com quem pede: sem vínculo, o pedido inteiro cairia.
  const pessoas = useMemo(
    () =>
      (membros.data ?? [])
        .filter(
          (m) =>
            m.role === 'MEMBER' && m.status === 'ACTIVE' && (m.scopesGrantedToMe?.length ?? 0) > 0,
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [membros.data],
  );
  const [quem, setQuem] = useState<Set<string>>(new Set());
  const [secoes, setSecoes] = useState<Set<AssessmentSection>>(
    new Set(['WEIGHT_HEIGHT', 'CIRCUMFERENCES']),
  );
  const [prazo, setPrazo] = useState<number>(7);
  const [repetir, setRepetir] = useState<number | null>(30);
  const [performer, setPerformer] = useState<AssessmentPerformer>('MEMBER');
  const alternar = <T,>(set: Set<T>, v: T, put: (s: Set<T>) => void) => {
    const n = new Set(set);
    if (n.has(v)) n.delete(v);
    else n.add(v);
    put(n);
  };
  const enviar = useMutation({
    mutationFn: () =>
      teamAssessmentsApi.createRequests(g.id, {
        membershipIds: [...quem],
        sections: [...secoes],
        dueOn: inDays(prazo),
        repeatEveryDays: repetir ?? undefined,
        performer,
      }),
    onSuccess: (r) => {
      toast.show({ message: `Pedido enviado para ${r.length}.` });
      void qc.invalidateQueries({ queryKey: requestsKey(g.id) });
      onDone();
    },
    onError: (e) => toast.show({ message: apiMessage(e, 'Não deu para pedir agora.') }),
  });

  if (membros.isPending) return <LoadingState label="Carregando membros…" />;
  return (
    <View className="gap-3 rounded-3xl border border-border bg-card p-4">
      <Text className="text-base font-semibold text-foreground">Pedir avaliação</Text>
      <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Para
      </Text>
      {pessoas.length === 0 ? (
        <Text className="text-sm text-muted-foreground">
          Ninguém compartilha dados com você ainda.
        </Text>
      ) : (
        <View className="flex-row flex-wrap gap-2">
          {pessoas.map((p) => (
            <Chip
              key={p.membershipId}
              label={p.name}
              selected={quem.has(p.membershipId)}
              onPress={() => alternar(quem, p.membershipId, setQuem)}
            />
          ))}
        </View>
      )}
      <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        O que medir
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {ASSESSMENT_SECTIONS.map((s) => (
          <Chip
            key={s}
            label={SECTION_LABEL[s]}
            selected={secoes.has(s)}
            onPress={() => alternar(secoes, s, setSecoes)}
          />
        ))}
      </View>
      <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Prazo
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {PRAZOS.map((d) => (
          <Chip
            key={d}
            label={`${d} dias · ${assessmentDay(inDays(d))}`}
            selected={prazo === d}
            onPress={() => setPrazo(d)}
          />
        ))}
      </View>
      <View className="flex-row flex-wrap gap-2">
        {REPETIR.map((d) => (
          <Chip
            key={String(d)}
            label={d ? `Repetir ${repeatLabel(d)}` : 'Uma vez'}
            selected={repetir === d}
            onPress={() => setRepetir(d)}
          />
        ))}
      </View>
      <View className="flex-row flex-wrap gap-2">
        {PERFORMERS.map((p) => (
          <Chip
            key={p}
            label={PERFORMER_LABEL[p]}
            selected={performer === p}
            onPress={() => setPerformer(p)}
          />
        ))}
      </View>
      <Button
        size="xl"
        disabled={quem.size === 0 || secoes.size === 0 || enviar.isPending}
        onPress={() => enviar.mutate()}
      >
        {quem.size ? `Pedir para ${quem.size}` : 'Escolha quem'}
      </Button>
    </View>
  );
}

function Linha({ g, r, last }: { g: MyGroup; r: TeamAssessmentRequest; last: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const st = teamStatusLabel(r);
  const fail = (e: unknown) => toast.show({ message: apiMessage(e, 'Não deu agora.') });
  const refrescar = () => void qc.invalidateQueries({ queryKey: requestsKey(g.id) });
  const lembrar = useMutation({
    mutationFn: () => teamAssessmentsApi.remind(g.id, r.id),
    onSuccess: () => {
      toast.show({ message: `Lembrete enviado para ${r.memberName}.` });
      refrescar();
    },
    onError: fail,
  });
  const cancelar = useMutation({
    mutationFn: () => teamAssessmentsApi.cancel(g.id, r.id),
    onSuccess: refrescar,
    onError: fail,
  });
  const aberto = r.status === 'PENDING' || r.status === 'OVERDUE';
  return (
    <View className={cn('gap-2 px-4 py-3', !last && 'border-b border-border')}>
      <View className="flex-row items-center gap-2">
        <Text className="flex-1 text-sm font-semibold text-foreground">{r.memberName}</Text>
        <Text
          className={cn(
            'text-xs font-semibold',
            st.tone === 'danger'
              ? 'text-danger'
              : st.tone === 'ok'
                ? 'text-primary-text'
                : 'text-muted-foreground',
          )}
        >
          {st.label}
        </Text>
      </View>
      <Text className="text-xs text-muted-foreground">
        {[
          r.sections.map((s) => SECTION_LABEL[s]).join(', '),
          r.status === 'OVERDUE'
            ? `venceu ${assessmentDay(r.dueOn)}`
            : `até ${assessmentDay(r.dueOn)}`,
          repeatLabel(r.repeatEveryDays),
        ].join(' · ')}
      </Text>
      {aberto ? (
        <View className="flex-row gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={lembrar.isPending}
            onPress={() => lembrar.mutate()}
          >
            Lembrar
          </Button>
          {r.canCancel ? (
            <Button
              size="sm"
              variant="outline"
              disabled={cancelar.isPending}
              onPress={() => cancelar.mutate()}
            >
              Cancelar
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Avaliacoes({ g }: { g: MyGroup }) {
  const [pedindo, setPedindo] = useState(false);
  const lista = useQuery({
    queryKey: requestsKey(g.id),
    queryFn: () => teamAssessmentsApi.listRequests(g.id),
  });
  const v = lista.data;
  return (
    <>
      {v ? (
        <View className="flex-row gap-2">
          {(
            [
              [v.counts.pending, 'pendentes'],
              [v.counts.overdue, 'atrasadas'],
              [v.counts.doneLast30, 'feitas em 30 dias'],
            ] as const
          ).map(([n, label]) => (
            <View key={label} className="flex-1 rounded-2xl bg-card px-3 py-3">
              <Text className="text-xl font-bold text-foreground">{n}</Text>
              <Text className="text-xs text-muted-foreground">{label}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {pedindo ? (
        <Pedir g={g} onDone={() => setPedindo(false)} />
      ) : (
        <Button size="xl" onPress={() => setPedindo(true)}>
          Pedir avaliação
        </Button>
      )}
      {lista.isPending ? <LoadingState label="Carregando pedidos…" /> : null}
      {v && v.requests.length === 0 ? <EmptyState title="Nenhum pedido de avaliação" /> : null}
      {v && v.requests.length > 0 ? (
        <View className="overflow-hidden rounded-2xl border border-border bg-card">
          {v.requests.map((r, i) => (
            <Linha key={r.id} g={g} r={r} last={i === v.requests.length - 1} />
          ))}
        </View>
      ) : null}
    </>
  );
}

/** Avaliações no painel do celular (Pn-17, #383/#414): pedir, lembrar e acompanhar. */
export default function OrgAssessmentsScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  return <OrgPanel groupId={groupId}>{(g) => <Avaliacoes g={g} />}</OrgPanel>;
}
