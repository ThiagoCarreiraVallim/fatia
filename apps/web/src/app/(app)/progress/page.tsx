import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { ProgressScreen } from '@/components/progress/progress-screen';

/** Progresso (prancha Al-G1, #382). */
export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-3 px-4 pt-2">
          <Skeleton className="h-[52px] rounded-field" />
          <Skeleton className="h-72 rounded-card" />
        </div>
      }
    >
      <ProgressScreen />
    </Suspense>
  );
}
