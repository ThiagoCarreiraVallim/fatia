'use client';

import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ApiError,
  WEEKDAYS,
  communityAgendaAdminApi,
  formatMinute,
  parseClockInput,
  type AgendaClass,
  type AgendaEvent,
} from '@fatia/api-client';
import { ImageField, type ImageValue } from '@/components/content/image-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

type Kind = 'class' | 'event';
type Join = 'show' | 'booking';

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: (id: string) => React.ReactNode;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/**
 * Aula fixa (toda semana) ou evento (uma vez), Pn-39e: nome, dia ou dias, hora
 * digitável, duração, quem conduz, sala ou local, descrição, "Como participar"
 * (só aparecer ou o link do app da academia), "Publicar no mural também" e
 * rascunho. Editar uma aula fixa aqui é "editar todas".
 */
export function AgendaForm({
  groupId,
  today,
  editing,
  onDone,
  onCancel,
}: {
  groupId: string;
  today: string;
  editing?: { kind: 'class'; value: AgendaClass } | { kind: 'event'; value: AgendaEvent } | null;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const c = editing?.kind === 'class' ? editing.value : null;
  const e = editing?.kind === 'event' ? editing.value : null;
  const base = c ?? e;
  const [kind, setKind] = useState<Kind>(editing?.kind ?? 'class');
  const [title, setTitle] = useState(base?.title ?? '');
  const [modality, setModality] = useState(base?.modality ?? '');
  const [weekdays, setWeekdays] = useState<number[]>(c?.weekdays ?? []);
  const [date, setDate] = useState(e?.date ?? today);
  const [time, setTime] = useState(formatMinute(base?.startMinute ?? 19 * 60));
  const [duration, setDuration] = useState(String(base?.durationMin ?? 60));
  const [host, setHost] = useState(base?.hostName ?? '');
  const [place, setPlace] = useState(c?.room ?? e?.location ?? '');
  const [online, setOnline] = useState(e?.online ?? false);
  const [onlineUrl, setOnlineUrl] = useState(e?.onlineUrl ?? '');
  const [description, setDescription] = useState(base?.description ?? '');
  const [join, setJoin] = useState<Join>(base?.bookingUrl ? 'booking' : 'show');
  const [bookingUrl, setBookingUrl] = useState(base?.bookingUrl ?? '');
  const [cover, setCover] = useState<ImageValue | null>(
    e?.coverFileId ? { fileId: e.coverFileId, url: e.coverUrl } : null,
  );
  const [postToFeed, setPostToFeed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draft = !base || base.status === 'DRAFT';

  const save = useMutation<unknown, Error, boolean>({
    mutationFn: async (publish: boolean) => {
      const startMinute = parseClockInput(time);
      if (!title.trim()) throw new Error('Dê um nome à aula ou ao evento.');
      if (startMinute === null) throw new Error('Hora no formato 19:00.');
      const durationMin = Number(duration);
      if (!Number.isInteger(durationMin) || durationMin < 5) {
        throw new Error('A duração vai em minutos, a partir de 5.');
      }
      if (kind === 'class' && weekdays.length === 0) throw new Error('Escolha os dias da semana.');
      const comum = {
        title: title.trim(),
        durationMin,
        startMinute,
        hostName: host.trim() || null,
        description: description.trim() || null,
        bookingUrl: join === 'booking' ? bookingUrl.trim() || null : null,
        ...(draft ? { publish } : publish ? { publish: true } : {}),
        postToFeed: publish && postToFeed,
      };
      if (kind === 'class') {
        const input = {
          ...comum,
          modality: modality.trim() || title.trim(),
          weekdays: [...weekdays].sort((a, b) => a - b),
          room: place.trim() || null,
        };
        return c
          ? communityAgendaAdminApi.updateClass(groupId, c.id, input)
          : communityAgendaAdminApi.createClass(groupId, input);
      }
      const input = {
        ...comum,
        modality: modality.trim() || null,
        date,
        location: online ? null : place.trim() || null,
        online,
        onlineUrl: online ? onlineUrl.trim() || null : null,
        coverFileId: cover?.fileId ?? null,
      };
      return e
        ? communityAgendaAdminApi.updateEvent(groupId, e.id, input)
        : communityAgendaAdminApi.createEvent(groupId, input);
    },
    onSuccess: (_r, publish) => {
      toast(publish ? 'Publicado na agenda.' : 'Rascunho salvo. Só a equipe vê.');
      onDone();
    },
    onError: (err) =>
      setError(
        err instanceof ApiError
          ? apiMessage(err, 'Não deu para salvar agora.')
          : (err as Error).message,
      ),
  });

  return (
    <form
      aria-label="Aula ou evento"
      className="space-y-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        setError(null);
        save.mutate(true);
      }}
    >
      {!editing && (
        <Segmented<Kind>
          label="Tipo"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'class', label: 'Aula fixa (toda semana)' },
            { value: 'event', label: 'Evento (uma vez)' },
          ]}
        />
      )}
      <Field label="Nome">
        {(id) => (
          <Input id={id} value={title} maxLength={80} onChange={(v) => setTitle(v.target.value)} />
        )}
      </Field>
      <Field
        label={kind === 'class' ? 'Modalidade' : 'Tipo do evento'}
        hint={kind === 'class' ? 'O filtro da agenda. Vazio usa o nome.' : 'Ex.: Aulão, Corrida.'}
      >
        {(id) => (
          <Input
            id={id}
            value={modality}
            maxLength={40}
            onChange={(v) => setModality(v.target.value)}
          />
        )}
      </Field>

      {kind === 'class' ? (
        <div className="space-y-1">
          <p className="text-sm font-medium">Dias</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dias da semana">
            {WEEKDAYS.map((d) => {
              const on = weekdays.includes(d.iso);
              return (
                <button
                  key={d.iso}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setWeekdays((w) => (on ? w.filter((x) => x !== d.iso) : [...w, d.iso]))
                  }
                  className={cn(
                    'h-9 min-w-11 rounded-chip px-3 text-sm font-semibold',
                    on ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground',
                  )}
                >
                  {d.short}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <Field label="Data">
          {(id) => (
            <Input id={id} type="date" value={date} onChange={(v) => setDate(v.target.value)} />
          )}
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Hora">
          {(id) => (
            <Input
              id={id}
              inputMode="numeric"
              placeholder="19:00"
              value={time}
              onChange={(v) => setTime(v.target.value)}
            />
          )}
        </Field>
        <Field label="Duração (min)">
          {(id) => (
            <Input
              id={id}
              inputMode="numeric"
              value={duration}
              onChange={(v) => setDuration(v.target.value.replace(/\D/g, ''))}
            />
          )}
        </Field>
      </div>

      <Field label={kind === 'class' ? 'Professor' : 'Quem conduz'}>
        {(id) => (
          <Input id={id} value={host} maxLength={60} onChange={(v) => setHost(v.target.value)} />
        )}
      </Field>

      {kind === 'event' && (
        <label className="flex min-h-11 items-center gap-3">
          <Checkbox checked={online} onCheckedChange={setOnline} label="Evento online" />
          <span className="text-sm">Evento online</span>
        </label>
      )}
      {kind === 'event' && online ? (
        <Field label="Link de acesso" hint="Só quem é da comunidade vê.">
          {(id) => (
            <Input
              id={id}
              type="url"
              placeholder="https://"
              value={onlineUrl}
              onChange={(v) => setOnlineUrl(v.target.value)}
            />
          )}
        </Field>
      ) : (
        <Field
          label={kind === 'class' ? 'Sala' : 'Local'}
          hint={kind === 'event' ? 'Com local, o evento mostra o mapa.' : undefined}
        >
          {(id) => (
            <Input
              id={id}
              value={place}
              maxLength={kind === 'class' ? 60 : 200}
              onChange={(v) => setPlace(v.target.value)}
            />
          )}
        </Field>
      )}

      <Field label="Descrição">
        {(id) => (
          <Textarea
            id={id}
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(v) => setDescription(v.target.value)}
          />
        )}
      </Field>

      {kind === 'event' && (
        <ImageField
          groupId={groupId}
          purpose="agenda_cover"
          label="Capa (opcional)"
          value={cover}
          onChange={setCover}
        />
      )}

      <div className="space-y-2">
        <p className="text-sm font-medium">Como participar</p>
        <Segmented<Join>
          label="Como participar"
          value={join}
          onChange={setJoin}
          options={[
            { value: 'show', label: 'Só aparecer' },
            { value: 'booking', label: 'Reservar no app da academia' },
          ]}
        />
        {join === 'booking' && (
          <Field
            label="Link da reserva"
            hint="Abre fora do Fatia. O Fatia não fica sabendo de quem reservou."
          >
            {(id) => (
              <Input
                id={id}
                type="url"
                placeholder="https://"
                value={bookingUrl}
                onChange={(v) => setBookingUrl(v.target.value)}
              />
            )}
          </Field>
        )}
        <p className="text-xs text-muted-foreground">
          O Fatia não faz reserva. Se escolher o app da academia, o membro vê o botão com o seu
          link. “Vou” é só interesse: sem vaga, lista de espera ou presença.
        </p>
      </div>

      <div className="flex min-h-14 items-center gap-3 rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_hsl(var(--border))]">
        <span className="flex-1">
          <span className="block text-sm font-semibold">Publicar no mural também</span>
          <span className="block text-xs text-muted-foreground">
            vira um cartão com o botão Vou
          </span>
        </span>
        <Switch
          checked={postToFeed}
          onCheckedChange={setPostToFeed}
          label="Publicar no mural também"
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t border-border bg-background px-4 py-3">
        {onCancel && !draft && (
          <Button type="button" variant="outline" className="mr-auto" onClick={onCancel}>
            Voltar
          </Button>
        )}
        {draft && (
          <Button
            type="button"
            variant="outline"
            disabled={save.isPending}
            onClick={() => {
              setError(null);
              save.mutate(false);
            }}
          >
            Salvar rascunho
          </Button>
        )}
        <Button type="submit" disabled={save.isPending}>
          {draft ? 'Publicar' : 'Salvar'}
        </Button>
      </div>
    </form>
  );
}
