'use client';

import { useEffect, useState } from 'react';
import { msUntilNextDay } from '@fatia/api-client';

/** Hoje (AAAA-MM-DD) no fuso do aparelho. */
export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }).format(new Date());
}

/**
 * O dia de hoje que acompanha a virada, o par do `useToday` do app (#459; na
 * web, #543): a página aberta de um dia para o outro (o PWA fica aberto) não
 * envelhece. Muda à meia-noite e ao voltar para a aba, porque com ela escondida
 * o timer atrasa ou nem dispara.
 */
export function useToday(): string {
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setToday(todayIso());
        arm();
      }, msUntilNextDay());
    };
    arm();
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      setToday(todayIso());
      arm();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return today;
}
