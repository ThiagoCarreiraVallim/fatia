'use client';

import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { HabitFormScreen } from '@/components/habits/habit-form-screen';

function EditHabit() {
  const { id } = useParams<{ id: string }>();
  const q = useSearchParams();
  return <HabitFormScreen id={id} accept={q.get('accept') ?? undefined} />;
}

/** Editar, ou aceitar com ajuste o hábito da equipe (pranchas Al-S2c e S2d, #390). */
export default function Page() {
  return (
    <Suspense>
      <EditHabit />
    </Suspense>
  );
}
