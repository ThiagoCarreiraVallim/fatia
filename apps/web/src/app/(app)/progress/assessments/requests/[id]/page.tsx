'use client';

import { useParams } from 'next/navigation';
import { RequestScreen } from '@/components/progress/assessments/request-screen';

/** A avaliação pedida pela equipe (prancha Al-G3b, #383). */
export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <RequestScreen id={id} />;
}
