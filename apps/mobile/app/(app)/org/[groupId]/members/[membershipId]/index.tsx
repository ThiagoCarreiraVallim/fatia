import { Text } from '@/components/ui/text';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  assessmentDay,
  assessmentHighlights,
  authorLine,
  orgApi,
  teamAssessmentsApi,
  teamRoleLabel,
  type MyGroup,
} from '@fatia/api-client';
import { OrgPanel, orgKeys } from '@/components/org/org-panel';
import { MemberReading } from '@/components/sharing/member-reading';
import { Button, EmptyState, LoadingState } from '@/components/ui';

function MemberDetail({ g, membershipId }: { g: MyGroup; membershipId: string }) {
  const router = useRouter();
  const membros = useQuery({
    queryKey: orgKeys.members(g.id),
    queryFn: () => orgApi.members(g.id),
  });
  if (membros.isPending) return <LoadingState label="Carregando…" />;
  const m = membros.data?.find((x) => x.membershipId === membershipId);
  if (!m) {
    return (
      <EmptyState
        title="Membro não encontrado"
        description="A pessoa saiu da comunidade, ou o endereço está errado."
      />
    );
  }
  return (
    <>
      <Text className="text-xs text-muted-foreground">
        {`${teamRoleLabel(m.role)} · somente leitura. Cada categoria aberta aqui aparece para ${m.name} em "Quem acessou seus dados".`}
      </Text>
      <MemberReading
        key={membershipId}
        membershipId={membershipId}
        granted={m.scopesGrantedToMe ?? []}
      />
      {/* Corpo e avaliações (#383, Pn-05b): só com Corpo liberado, pela porta única da API. */}
      {(m.scopesGrantedToMe ?? []).includes('BODY') ? (
        <BodyAssessments groupId={g.id} membershipId={membershipId} name={m.name} />
      ) : null}
      {/* Sessão presencial (#414, Pn-32): só com Treino liberado; nada entra no histórico sem o aceite dela. */}
      {(m.scopesGrantedToMe ?? []).includes('WORKOUT') ? (
        <View className="pt-2">
          <Button
            size="xl"
            onPress={() => router.push(`/org/${g.id}/members/${membershipId}/in-person`)}
            accessibilityHint={`Conduz o treino de ${m.name} no seu celular, com o aceite da pessoa`}
          >
            Sessão presencial
          </Button>
        </View>
      ) : null}
    </>
  );
}

function BodyAssessments({
  groupId,
  membershipId,
  name,
}: {
  groupId: string;
  membershipId: string;
  name: string;
}) {
  const router = useRouter();
  const q = useQuery({
    queryKey: ['community', 'org', groupId, 'assessments', membershipId],
    queryFn: () => teamAssessmentsApi.student(membershipId),
  });
  const ultima = q.data?.assessments[0];
  return (
    <View className="gap-2 rounded-2xl border border-border bg-card p-4">
      <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Avaliações
      </Text>
      {q.isPending ? <Text className="text-sm text-muted-foreground">Carregando…</Text> : null}
      {q.data && !ultima ? (
        <Text className="text-sm text-muted-foreground">{`${name} ainda não tem avaliação.`}</Text>
      ) : null}
      {ultima ? (
        <>
          <Text className="text-sm text-foreground">
            {`Última em ${assessmentDay(ultima.takenOn)} · ${authorLine(ultima)}`}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {assessmentHighlights(ultima).map((h) => (
              <View key={h.key} className="grow basis-28 rounded-xl bg-secondary px-3 py-2">
                <Text className="text-base font-bold text-foreground">{h.value}</Text>
                <Text className="text-xs text-muted-foreground">{h.label}</Text>
              </View>
            ))}
          </View>
        </>
      ) : null}
      <Button variant="secondary" onPress={() => router.push(`/org/${groupId}/assessments`)}>
        Pedir avaliação
      </Button>
    </View>
  );
}

/** Equivalente de `apps/web/src/app/(org)/org/[groupId]/members/[membershipId]/page.tsx`. */
export default function OrgMemberScreen() {
  const { groupId, membershipId } = useLocalSearchParams<{
    groupId: string;
    membershipId: string;
  }>();
  const membros = useQuery({
    queryKey: orgKeys.members(groupId),
    queryFn: () => orgApi.members(groupId),
  });
  const nome = membros.data?.find((x) => x.membershipId === membershipId)?.name;
  return (
    <OrgPanel groupId={groupId} title={nome}>
      {(g) => <MemberDetail g={g} membershipId={membershipId} />}
    </OrgPanel>
  );
}
