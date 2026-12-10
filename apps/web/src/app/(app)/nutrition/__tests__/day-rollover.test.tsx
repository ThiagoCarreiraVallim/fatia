import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { DaySummary } from '@fatia/api-client';
import NutritionPage from '../page';

/**
 * A virada do dia com a Nutrição aberta (#543, o #459 do app): quem estava no
 * hoje passa para o novo hoje; quem escolheu outro dia continua nele.
 */

let search = '';
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push: vi.fn(), replace }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('@/components/nutrition/food-search-drawer', () => ({ FoodSearchDrawer: () => null }));
vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return { ...actual, nutritionApi: { summary: vi.fn(), history: vi.fn() } };
});

import { nutritionApi } from '@fatia/api-client';

const summary = vi.mocked(nutritionApi.summary);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NutritionPage />
    </QueryClientProvider>,
  );
}

/** Um minuto depois: passa da meia-noite (o teste roda em UTC). */
const crossMidnight = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(60_000);
  });

describe('Nutrição na virada do dia', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-11-24T23:59:30'));
    replace.mockReset();
    summary.mockReset().mockResolvedValue({
      date: '2026-11-24',
      totals: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
      meals: [],
    } as unknown as DaySummary);
    vi.mocked(nutritionApi.history).mockResolvedValue({
      days: 7,
      series: [],
      averages: { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
    } as never);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sem dia na URL, a tela aberta passa a mostrar o novo hoje', async () => {
    search = '';
    renderPage();
    expect(summary).toHaveBeenCalledWith('2026-11-24');
    await crossMidnight();
    expect(summary).toHaveBeenCalledWith('2026-11-25');
  });

  it('no hoje de antes, vai para o novo hoje', async () => {
    search = 'date=2026-11-24';
    renderPage();
    await crossMidnight();
    expect(replace).toHaveBeenCalledWith('?date=2026-11-25', { scroll: false });
  });

  it('num outro dia escolhido, continua nele', async () => {
    search = 'date=2026-11-20';
    renderPage();
    await crossMidnight();
    expect(replace).not.toHaveBeenCalled();
  });
});
