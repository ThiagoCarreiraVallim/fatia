'use client';

import Link from 'next/link';
import { useLayoutEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { communityTabs, activeCommunityTab, forYouApi, groupsApi } from '@fatia/api-client';
import { cn } from '@/lib/utils';
import { communityKeys } from './query-keys';

/**
 * As abas da comunidade para o membro: Mural (a raiz), Para você (com o número
 * do que falta), Agenda (#397, Cm-03), Desafios e Conteúdo. Mural, Agenda e
 * Desafios somem quando a comunidade os esconde (#413); só visual.
 */
export function CommunityTabs({
  groupId,
  currentSearch,
}: {
  groupId: string;
  currentSearch?: string;
}) {
  const pathname = usePathname() ?? '';
  const active = activeCommunityTab(pathname);
  const forYou = useQuery({
    queryKey: communityKeys.forYou(groupId),
    queryFn: () => forYouApi.get(groupId),
  });
  const group = useQuery({
    queryKey: communityKeys.group(groupId),
    queryFn: () => groupsApi.get(groupId),
  });
  const count = forYou.data?.count ?? 0;
  const strip = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const list = strip.current;
    const tab = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !tab) return;
    const right = tab.getBoundingClientRect().right - list.getBoundingClientRect().right;
    if (right > 0) list.scrollLeft += right + 16;
  }, [active, count, group.data?.hiddenSections]);
  return (
    <nav ref={strip} aria-label="Seções da comunidade" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 border-b border-subtle">
        {communityTabs(groupId, group.data?.hiddenSections).map((t) => (
          <li key={t.tab}>
            <Link
              href={currentSearch && t.href === pathname ? `${t.href}?${currentSearch}` : t.href}
              aria-current={active === t.tab ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-[44px] items-center gap-1.5 border-b-2 px-3 text-sm',
                active === t.tab
                  ? 'border-primary font-semibold text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {t.label}
              {t.tab === 'for-you' && count > 0 && (
                <span
                  aria-label={`${count} para ver`}
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground"
                >
                  {count}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
