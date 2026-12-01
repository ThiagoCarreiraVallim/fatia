'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { HabitFormScreen } from '@/components/habits/habit-form-screen';

function NewHabit() {
  const q = useSearchParams();
  return <HabitFormScreen from={q.get('from') ?? undefined} />;
}

/** Criar hábito, da biblioteca (`?from=`) ou do zero (pranchas Al-S2b e S2c, #390). */
export default function Page() {
  return (
    <Suspense>
      <NewHabit />
    </Suspense>
  );
}
