'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { isShareCardKind } from '@fatia/api-client';
import { ShareCardScreen } from '@/components/share/share-card-screen';

function FromQuery() {
  const q = useSearchParams();
  const card = q.get('card');
  return (
    <ShareCardScreen
      initial={isShareCardKind(card) ? card : 'week'}
      session={q.get('session') ?? undefined}
      date={q.get('date') ?? undefined}
    />
  );
}

/** Criar card para o Instagram (#392, Al-S6). */
export default function Page() {
  return (
    <Suspense>
      <FromQuery />
    </Suspense>
  );
}
