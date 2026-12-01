'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  SHARE_CARDS,
  availableShareCards,
  bodyToggleCaption,
  buildShareCardSvg,
  fetchShareCardData,
  progressApi,
  shareCardFileName,
  shareSignature,
  stepShareCard,
  usersApi,
  weekApi,
  workoutApi,
  type ShareCardKind,
  type ShareNameChoice,
} from '@fatia/api-client';
import { ErrorState } from '@/components/ui/error-state';
import { Icon } from '@/components/ui/icon';
import { Segmented, Switch } from '@/components/ui/selection';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  downloadBlob,
  loadCardFonts,
  shareFile,
  svgDataUrl,
  svgToPng,
} from '@/lib/share-card-image';

const arrow =
  'absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-card text-foreground';
const action =
  'anim-press flex h-14 items-center justify-center gap-2 rounded-field text-[15px] font-bold disabled:opacity-50';

/**
 * "Criar card" (prancha Al-S6, #392): a prévia do card, os 5 modelos, o nome,
 * a chave "Mostrar peso e medidas" (desligada por padrão) e Stories, Salvar e
 * Mais. A imagem é feita aqui, no navegador; nada vai ao servidor.
 */
export function ShareCardScreen({
  initial,
  session,
  date,
}: {
  initial: ShareCardKind;
  session?: string;
  date?: string;
}) {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ['users', 'me'], queryFn: () => usersApi.me() });
  const data = useQuery({
    queryKey: ['share-card', session ?? 'last', date ?? 'today'],
    queryFn: () =>
      fetchShareCardData(
        {
          today: () => progressApi.today(),
          week: (d) => weekApi.get(d),
          lastSessions: () => workoutApi.listSessions({ limit: 5 }),
          summary: (id) => workoutApi.getSessionSummary(id),
          records: () => workoutApi.listPersonalRecords(),
        },
        { session, date },
      ),
  });
  const fonts = useQuery({ queryKey: ['share-card', 'fonts'], queryFn: loadCardFonts });

  const kinds = useMemo(
    () => availableShareCards({ hasWorkout: !!data.data?.workout }),
    [data.data?.workout],
  );
  const [kind, setKind] = useState<ShareCardKind>(initial);
  const current = kinds.includes(kind) ? kind : (kinds[0] ?? 'week');
  // Padrão desligado; depois, a última escolha da pessoa.
  const [showBody, setShowBody] = useState<boolean | null>(null);
  const body = showBody ?? me.data?.shareShowBody ?? false;
  const [nameChoice, setNameChoice] = useState<ShareNameChoice>('none');
  const [busy, setBusy] = useState(false);

  const remember = useMutation({
    mutationFn: (v: boolean) => usersApi.updateMe({ shareShowBody: v }),
    onSuccess: (u) => qc.setQueryData(['users', 'me'], u),
  });

  const svg = useMemo(() => {
    if (!data.data || !fonts.data) return null;
    return buildShareCardSvg(
      current,
      data.data,
      { showBody: body, signature: shareSignature(nameChoice, me.data ?? null) },
      fonts.data,
    );
  }, [current, data.data, fonts.data, body, nameChoice, me.data]);

  // A data do arquivo: a do card de origem, ou hoje.
  const fileDate = data.data?.today?.date ?? data.data?.week?.weekStart ?? 'card';
  const fileName = shareCardFileName(current, fileDate);

  async function run(mode: 'stories' | 'save' | 'more') {
    if (!svg) return;
    setBusy(true);
    try {
      const png = await svgToPng(svg);
      if (mode !== 'save' && (await shareFile(png, fileName))) return;
      downloadBlob(png, fileName);
      toast.success(
        mode === 'stories'
          ? 'Imagem baixada. Abra o Instagram e poste nos Stories.'
          : 'Imagem baixada',
      );
    } catch {
      toast.error('Não deu para criar a imagem. Tente de novo.');
    } finally {
      setBusy(false);
    }
  }

  const meta = SHARE_CARDS.find((c) => c.kind === current)!;
  const hasName = !!me.data?.nickname?.trim();

  if (data.isError) {
    return (
      <ErrorState message="Não deu para carregar o card." onRetry={() => void data.refetch()} />
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 px-4 pb-8 pt-2">
      <div className="relative w-full">
        <button
          type="button"
          aria-label="Card anterior"
          className={cn(arrow, 'left-0')}
          onClick={() => setKind(stepShareCard(kinds, current, -1))}
        >
          <Icon name="chevL" size={18} />
        </button>
        <div className="mx-auto h-[448px] w-[252px] overflow-hidden rounded-[22px] bg-background shadow-[0_0_0_1px_hsl(var(--border-subtle)),0_24px_60px_-12px_rgba(0,0,0,0.8)]">
          {svg ? (
            // eslint-disable-next-line @next/next/no-img-element -- imagem gerada no aparelho
            <img
              src={svgDataUrl(svg)}
              alt={`Prévia do card: ${meta.name}`}
              width={252}
              height={448}
              className="h-full w-full"
            />
          ) : (
            <Skeleton className="h-full w-full" />
          )}
        </div>
        <button
          type="button"
          aria-label="Próximo card"
          className={cn(arrow, 'right-0')}
          onClick={() => setKind(stepShareCard(kinds, current, 1))}
        >
          <Icon name="chevR" size={18} />
        </button>
      </div>

      <div className="flex flex-col items-center gap-1 text-center">
        <b className="text-[17px] text-foreground">{meta.name}</b>
        <span className="text-[13px] text-muted-foreground">{meta.sub}</span>
        <div className="mt-1.5 flex gap-1.5" role="group" aria-label="Modelos">
          {kinds.map((k) => {
            const m = SHARE_CARDS.find((c) => c.kind === k)!;
            return (
              <button
                key={k}
                type="button"
                aria-label={m.name}
                aria-pressed={k === current}
                onClick={() => setKind(k)}
                className={cn(
                  'relative h-2 rounded-full transition-all after:absolute after:-inset-2',
                  k === current ? 'w-[22px] bg-primary' : 'w-2 bg-surface-3',
                )}
              />
            );
          })}
        </div>
      </div>

      <div className="flex min-h-[52px] w-full items-center gap-3 rounded-card bg-card px-4 py-2">
        <Icon name="eye" size={16} className="text-muted-foreground" />
        <span className="flex flex-1 flex-col gap-0.5">
          <b className="text-sm text-foreground">Mostrar peso e medidas</b>
          <span className="text-xs text-muted-foreground">
            {bodyToggleCaption(current, body, data.data?.week ?? null)}
          </span>
        </span>
        <Switch
          label="Mostrar peso e medidas"
          checked={body}
          onCheckedChange={(v) => {
            setShowBody(v);
            remember.mutate(v);
          }}
        />
      </div>

      <div className="flex w-full items-center justify-between gap-3 rounded-card bg-card px-4 py-2">
        <b className="text-sm text-foreground">Nome no card</b>
        <Segmented<ShareNameChoice>
          label="Nome no card"
          value={nameChoice}
          onChange={setNameChoice}
          options={[
            { value: 'none', label: 'Nenhum' },
            { value: 'nickname', label: 'Apelido', disabled: !hasName },
            { value: 'name', label: 'Nome' },
          ]}
        />
      </div>

      <div className="grid w-full grid-cols-[2fr_1fr_1fr] gap-2">
        <button
          type="button"
          disabled={!svg || busy}
          onClick={() => void run('stories')}
          className={cn(action, 'bg-primary text-primary-foreground')}
        >
          <Icon name="image" size={16} />
          Stories
        </button>
        <button
          type="button"
          aria-label="Salvar imagem"
          disabled={!svg || busy}
          onClick={() => void run('save')}
          className={cn(action, 'bg-card text-foreground')}
        >
          <Icon name="download" size={16} />
          Salvar
        </button>
        <button
          type="button"
          aria-label="Mais opções"
          disabled={!svg || busy}
          onClick={() => void run('more')}
          className={cn(action, 'bg-card text-foreground')}
        >
          <Icon name="share" size={16} />
          Mais
        </button>
      </div>
    </div>
  );
}
