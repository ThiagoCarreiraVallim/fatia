import { useLocalSearchParams } from 'expo-router';
import { OrgPanel } from '@/components/org/org-panel';
import { ReviewPanel } from '@/components/org/review-panel';

/** Para revisar no celular (#414, Pn-M3). Equivalente de `apps/web/.../review/page.tsx`. */
export default function OrgReviewScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  return <OrgPanel groupId={groupId}>{(g) => <ReviewPanel g={g} initial="review" />}</OrgPanel>;
}
