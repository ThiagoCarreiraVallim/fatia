import { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartsScreen } from '@/components/progress/charts-screen';

/** Gráficos (prancha Al-G6, #382). */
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
      <ChartsScreen />
    </Suspense>
  );
}
