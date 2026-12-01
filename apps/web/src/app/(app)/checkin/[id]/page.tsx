'use client';

import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { CheckinLinkScreen } from '@/components/checkin/checkin-screen';

function FromLink() {
  const { id } = useParams<{ id: string }>();
  const q = useSearchParams();
  return <CheckinLinkScreen id={id} token={q.get('t') ?? undefined} />;
}

/** O QR da recepção aberto pela câmera do celular (#390, Al-S5). */
export default function Page() {
  return (
    <Suspense>
      <FromLink />
    </Suspense>
  );
}
