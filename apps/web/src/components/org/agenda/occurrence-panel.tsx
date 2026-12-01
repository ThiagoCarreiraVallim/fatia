'use client';

import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AGENDA_STATUS_LABEL,
  ApiError,
  cancelConfirmCopy,
  classScheduleLabel,
  communityAgendaAdminApi,
  formatMinute,
  parseClockInput,
  shortDateLabel,
  teamGoingLabel,
  type AgendaClass,
  type AgendaEvent,
  type ManageOccurrence,
} from '@fatia/api-client';
import { EventCover } from '@/components/agenda/agenda-ui';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { cn } from '@/lib/utils';

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

/** O pé do painel lateral: as ações ficam embaixo, como na Pn-39c e Pn-39d. */
function Footer({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-4 mt-6 flex justify-end gap-2 border-t border-border bg-background px-4 py-3">
      {children}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => React.ReactNode;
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

type ClassMode = 'cancel' | 'one' | 'all';

/**
 * A aula fixa aberta no painel (Pn-39c): o resumo e "O que mudar": cancelar
 * só hoje (com o motivo, que aparece riscado, e o aviso a quem marcou "Vou"),
 * editar esta ocorrência ou editar todas. Rascunho publica ou apaga.
 */
export function ClassOccurrencePanel({
  groupId,
  occurrence: o,
  klass,
  onEditAll,
  onChanged,
  onClose,
}: {
  groupId: string;
  occurrence: ManageOccurrence;
  klass: AgendaClass | null;
  onEditAll: () => void;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<ClassMode>('cancel');
  const [reason, setReason] = useState('');
  const [hora, setHora] = useState(formatMinute(o.startMinute));
  const [prof, setProf] = useState(o.hostName ?? '');
  const [sala, setSala] = useState(o.room ?? '');
  const done = (msg: string) => () => {
    toast(msg);
    onChanged();
  };
  const fail = (err: unknown) =>
    toast(err instanceof ApiError ? apiMessage(err, 'Não deu agora.') : (err as Error).message);
  const cancel = useMutation({
    mutationFn: (scope: 'one' | 'all') =>
      communityAgendaAdminApi.cancel(groupId, o.id, { reason: reason.trim(), scope }),
    onSuccess: done('Aula cancelada. Quem marcou Vou foi avisado.'),
    onError: fail,
  });
  const editOne = useMutation({
    mutationFn: () => {
      const startMinute = parseClockInput(hora);
      if (startMinute === null) throw new Error('Hora no formato 19:00.');
      return communityAgendaAdminApi.editOccurrence(groupId, o.id, {
        startMinute,
        hostName: prof.trim() || null,
        room: sala.trim() || null,
      });
    },
    onSuccess: done('Só esta aula mudou. Se o horário mudou, quem marcou Vou foi avisado.'),
    onError: fail,
  });
  const restore = useMutation({
    mutationFn: () => communityAgendaAdminApi.restore(groupId, o.id),
    onSuccess: done('Voltou para a agenda.'),
    onError: fail,
  });
  const duplicate = useMutation<unknown>({
    mutationFn: () => communityAgendaAdminApi.duplicateClass(groupId, o.sourceId),
    onSuccess: done('Cópia criada como rascunho.'),
    onError: fail,
  });
  const publish = useMutation<unknown>({
    mutationFn: () => communityAgendaAdminApi.updateClass(groupId, o.sourceId, { publish: true }),
    onSuccess: done('Publicada na aba Agenda.'),
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: () => communityAgendaAdminApi.deleteClass(groupId, o.sourceId),
    onSuccess: done('Rascunho apagado.'),
    onError: fail,
  });

  const draft = o.status === 'DRAFT';
  const extra = [
    shortDateLabel(o.date),
    o.hostName,
    klass ? `aula fixa de ${classScheduleLabel(klass).split(' · ')[0]}` : 'aula fixa',
    klass?.bookingUrl ? 'reserva no app da academia' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section aria-label={o.title} className="space-y-4">
      <div className="rounded-2xl bg-card p-3.5 shadow-[inset_0_0_0_1px_hsl(var(--border))]">
        <p className={cn('font-semibold', o.canceled && 'line-through')}>
          {[o.title, formatMinute(o.startMinute), o.room].filter(Boolean).join(' · ')}
        </p>
        <p className="text-xs text-muted-foreground">{extra}</p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {draft ? (
            <span className="font-semibold text-brand">Rascunho · só a equipe vê</span>
          ) : (
            <>Vou: {teamGoingLabel(o.going)} · só a contagem, nunca quem</>
          )}
        </p>
        {o.canceled && o.canceledReason && (
          <p className="mt-1.5 text-xs text-danger">Cancelada · {o.canceledReason}</p>
        )}
      </div>

      {draft ? (
        <Footer>
          <Button
            variant="ghost"
            className="mr-auto text-danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Apagar rascunho
          </Button>
          <Button variant="outline" onClick={onEditAll}>
            Editar
          </Button>
          <Button disabled={publish.isPending} onClick={() => publish.mutate()}>
            Publicar
          </Button>
        </Footer>
      ) : o.canceled ? (
        <Footer>
          <Button variant="outline" className="mr-auto" onClick={onClose}>
            Fechar
          </Button>
          <Button disabled={restore.isPending} onClick={() => restore.mutate()}>
            Desfazer o cancelamento
          </Button>
        </Footer>
      ) : (
        <>
          <div className="space-y-2">
            <p className="text-sm font-medium">O que mudar</p>
            <Segmented<ClassMode>
              label="O que mudar"
              value={mode}
              onChange={(m) => (m === 'all' ? onEditAll() : setMode(m))}
              options={[
                { value: 'cancel', label: 'Cancelar só hoje' },
                { value: 'one', label: 'Editar esta' },
                { value: 'all', label: 'Editar todas' },
              ]}
            />
          </div>

          {mode === 'cancel' ? (
            <>
              <Field label="Motivo" hint="Aparece riscado na agenda, com o motivo.">
                {(id) => (
                  <Input
                    id={id}
                    value={reason}
                    maxLength={200}
                    placeholder="Ex.: professor doente"
                    onChange={(e) => setReason(e.target.value)}
                  />
                )}
              </Field>
              <div className="rounded-2xl p-3.5 shadow-[inset_0_0_0_1px_hsl(var(--border))]">
                <p className="text-sm font-semibold">Quem é avisado</p>
                <p className="text-xs text-muted-foreground">
                  {cancelConfirmCopy(o.going, 'class')} As outras semanas continuam iguais.
                </p>
              </div>
              <button
                type="button"
                className="text-xs font-semibold text-muted-foreground underline hover:text-foreground disabled:opacity-50"
                disabled={!reason.trim() || cancel.isPending}
                onClick={() => cancel.mutate('all')}
              >
                Cancelar todas daqui em diante
              </button>
              <Footer>
                <Button
                  variant="outline"
                  className="mr-auto"
                  disabled={duplicate.isPending}
                  onClick={() => duplicate.mutate()}
                >
                  Duplicar
                </Button>
                <Button variant="outline" onClick={onClose}>
                  Voltar
                </Button>
                <Button
                  disabled={!reason.trim() || cancel.isPending}
                  onClick={() => cancel.mutate('one')}
                >
                  Cancelar a aula de hoje
                </Button>
              </Footer>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Hora">
                  {(id) => (
                    <Input
                      id={id}
                      inputMode="numeric"
                      value={hora}
                      onChange={(e) => setHora(e.target.value)}
                    />
                  )}
                </Field>
                <Field label="Sala">
                  {(id) => <Input id={id} value={sala} onChange={(e) => setSala(e.target.value)} />}
                </Field>
              </div>
              <Field label="Professor">
                {(id) => <Input id={id} value={prof} onChange={(e) => setProf(e.target.value)} />}
              </Field>
              <p className="text-xs text-muted-foreground">
                Muda só a aula de {shortDateLabel(o.date)}. Se o horário mudar, quem marcou Vou é
                avisado.
              </p>
              <Footer>
                <Button variant="outline" onClick={onClose}>
                  Voltar
                </Button>
                <Button disabled={editOne.isPending} onClick={() => editOne.mutate()}>
                  Salvar esta
                </Button>
              </Footer>
            </>
          )}
        </>
      )}
    </section>
  );
}

/**
 * O evento aberto no painel (Pn-39d): a capa, "N pessoas" de Vou (só com 5
 * ou mais), o status, "Publicar no mural", "Duplicar", "Cancelar evento" (com o
 * motivo e a nova data opcional) e "Editar".
 */
export function EventOccurrencePanel({
  groupId,
  occurrence: o,
  event,
  onEdit,
  onChanged,
  onClose,
}: {
  groupId: string;
  occurrence: ManageOccurrence;
  event: AgendaEvent | null;
  onEdit: () => void;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [cancelando, setCancelando] = useState(false);
  const [reason, setReason] = useState('');
  const [novaData, setNovaData] = useState('');
  const [novaHora, setNovaHora] = useState(formatMinute(o.startMinute));
  const done = (msg: string) => () => {
    toast(msg);
    onChanged();
  };
  const fail = (err: unknown) =>
    toast(err instanceof ApiError ? apiMessage(err, 'Não deu agora.') : (err as Error).message);
  const cancel = useMutation({
    mutationFn: () => {
      const min = parseClockInput(novaHora);
      return communityAgendaAdminApi.cancel(groupId, o.id, {
        reason: reason.trim(),
        rescheduledTo: novaData && min !== null ? { date: novaData, startMinute: min } : null,
      });
    },
    onSuccess: done('Evento cancelado. Quem marcou Vou foi avisado.'),
    onError: fail,
  });
  const restore = useMutation({
    mutationFn: () => communityAgendaAdminApi.restore(groupId, o.id),
    onSuccess: done('Voltou para a agenda.'),
    onError: fail,
  });
  const duplicate = useMutation<unknown>({
    mutationFn: () => communityAgendaAdminApi.duplicateEvent(groupId, o.sourceId),
    onSuccess: done('Cópia criada como rascunho.'),
    onError: fail,
  });
  const update = useMutation<unknown, Error, { publish?: boolean; postToFeed?: boolean }>({
    mutationFn: (input) => communityAgendaAdminApi.updateEvent(groupId, o.sourceId, input),
    onSuccess: (_r, input) =>
      done(
        input.postToFeed ? 'Publicado no mural, com o botão Vou.' : 'Publicado na aba Agenda.',
      )(),
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: () => communityAgendaAdminApi.deleteEvent(groupId, o.sourceId),
    onSuccess: done('Rascunho apagado.'),
    onError: fail,
  });

  const status = o.canceled
    ? 'Cancelado'
    : event?.postedToFeed
      ? 'Publicado no mural'
      : AGENDA_STATUS_LABEL[o.status];
  const onde = o.online ? 'Online' : o.location;

  return (
    <section aria-label={o.title} className="space-y-4">
      <EventCover coverUrl={event?.coverUrl ?? null} online={o.online} className="h-32 rounded-2xl">
        <span className="absolute bottom-2.5 left-3 rounded-pill bg-black/45 px-2.5 py-1 text-[11px] font-extrabold uppercase text-white">
          Evento
        </span>
      </EventCover>
      <div>
        <p className={cn('font-display text-lg font-bold', o.canceled && 'line-through')}>
          {o.title}
        </p>
        <p className="text-xs text-muted-foreground">
          {[shortDateLabel(o.date), formatMinute(o.startMinute), onde].filter(Boolean).join(' · ')}
        </p>
      </div>
      <dl className="space-y-2 rounded-2xl p-3.5 text-sm shadow-[inset_0_0_0_1px_hsl(var(--border))]">
        <div className="flex items-center justify-between">
          <dt className="text-xs text-muted-foreground">Vou</dt>
          <dd className="font-display text-base font-bold">
            {o.going === null ? 'menos de 5' : `${o.going} pessoas`}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-xs text-muted-foreground">Status</dt>
          <dd className="inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-xs shadow-[inset_0_0_0_1px_hsl(var(--border))]">
            <span
              aria-hidden
              className={cn(
                'size-1.5 rounded-full',
                o.canceled ? 'bg-danger' : o.status === 'DRAFT' ? 'bg-faint' : 'bg-brand',
              )}
            />
            {status}
          </dd>
        </div>
        {o.canceledReason && <p className="text-xs text-danger">{o.canceledReason}</p>}
        <p className="text-xs text-muted-foreground">
          “Vou” é só interesse. Sem vaga, lista de espera ou presença.
        </p>
      </dl>

      {!o.canceled && !cancelando && (
        <div className="flex flex-wrap gap-2">
          {o.status === 'DRAFT' ? (
            <Button disabled={update.isPending} onClick={() => update.mutate({ publish: true })}>
              Publicar
            </Button>
          ) : (
            !event?.postedToFeed && (
              <Button
                variant="outline"
                className="gap-1.5"
                disabled={update.isPending}
                onClick={() => update.mutate({ postToFeed: true })}
              >
                <Icon name="mega" size={16} /> Publicar no mural
              </Button>
            )
          )}
          <Button
            variant="outline"
            className="gap-1.5"
            disabled={duplicate.isPending}
            onClick={() => duplicate.mutate()}
          >
            <Icon name="layers" size={16} /> Duplicar
          </Button>
          {o.status === 'DRAFT' ? (
            <Button
              variant="ghost"
              className="text-danger"
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              Apagar rascunho
            </Button>
          ) : (
            <Button variant="ghost" className="gap-1.5" onClick={() => setCancelando(true)}>
              <Icon name="x" size={16} /> Cancelar evento
            </Button>
          )}
        </div>
      )}

      {cancelando && (
        <div className="space-y-3 rounded-2xl bg-surface-3 p-3.5">
          <Field label="Motivo" hint="Aparece no evento, riscado, e vai no aviso.">
            {(id) => (
              <Input
                id={id}
                value={reason}
                maxLength={200}
                placeholder="Ex.: chuva forte prevista"
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nova data (opcional)">
              {(id) => (
                <Input
                  id={id}
                  type="date"
                  value={novaData}
                  onChange={(e) => setNovaData(e.target.value)}
                />
              )}
            </Field>
            <Field label="Hora">
              {(id) => (
                <Input
                  id={id}
                  inputMode="numeric"
                  value={novaHora}
                  onChange={(e) => setNovaHora(e.target.value)}
                />
              )}
            </Field>
          </div>
          <p className="text-xs text-muted-foreground">{cancelConfirmCopy(o.going, 'event')}</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelando(false)}>
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={!reason.trim() || cancel.isPending}
              onClick={() => cancel.mutate()}
            >
              Cancelar evento
            </Button>
          </div>
        </div>
      )}

      <Footer>
        <Button variant="outline" onClick={onClose}>
          Fechar
        </Button>
        {o.canceled ? (
          <Button disabled={restore.isPending} onClick={() => restore.mutate()}>
            Desfazer o cancelamento
          </Button>
        ) : (
          <Button className="gap-1.5" onClick={onEdit}>
            <Icon name="edit" size={16} /> Editar
          </Button>
        )}
      </Footer>
    </section>
  );
}
