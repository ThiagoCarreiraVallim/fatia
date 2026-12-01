import { useLocalSearchParams } from 'expo-router';
import { OrgPanel } from '@/components/org/org-panel';
import { ReviewPanel } from '@/components/org/review-panel';

/** Em risco no celular (#414): o toque no aviso diário (#399) abre aqui. */
export default function OrgAtRiskScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  return <OrgPanel groupId={groupId}>{(g) => <ReviewPanel g={g} initial="risk" />}</OrgPanel>;
}
