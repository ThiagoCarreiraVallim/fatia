'use client';

import { useParams } from 'next/navigation';
import { AssessmentDetail } from '@/components/progress/assessments/assessment-detail';

/** Uma avaliação física (#383). */
export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <AssessmentDetail id={id} />;
}
