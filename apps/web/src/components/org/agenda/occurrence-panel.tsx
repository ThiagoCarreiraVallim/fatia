'use client';

import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AGENDA_STATUS_LABEL,
  ApiError,
  cancelConfirmCopy,
  communityAgendaAdminApi,
  formatMinute,
  longDateLabel,
  parseClockInput,
  teamGoingLabel,
  type ManageOccurrence,
} from '@fatia/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

function apiMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

/**
 * Cancelar (Pn-39c, Pn-M5): o motivo aparece riscado na agenda e vai no aviso a
 * quem marcou "Vou". A confirmação diz quantos recebem (ou "menos de 5"). Na
 * aula fixa, "só esta" ou "todas daqui em diante".
 */
export function CancelDialog({
  groupId,
  occurrence: o,
  open,
  onOpenChange,
  onDone,
}: {
  groupId: string;
  occurrence: ManageOccurrence;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState('');
  const cancel = useMutation({
    mutationFn: (scope: 'one' | 'all') =>
      communityAgendaAdminApi.cancel(groupId, o.id, { reason: reason.trim(), scope }),
    onSuccess: () => {
      toast(
        o.kind === 'class' ? 'Aula cancelada. Quem marcou Vou foi avisado.' : 'Evento cancelado.',
      );
      onOpenChange(false);
      onDone();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para cancelar agora.')),
  });
  const ok = reason.trim().length > 0 && !cancel.isPending;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Cancelar {o.title} de {longDateLabel(o.date)}?
          </DialogTitle>
          <DialogDescription>{cancelConfirmCopy(o.going, o.kind)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <label htmlFor={id} className="block text-sm font-medium">
            Motivo
          </label>
          <Input
            id={id}
            value={reason}
            maxLength={200}
            placeholder="Ex.: professor doente"
            onChange={(e) => setReason(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Aparece na agenda, riscada.</p>
        </div>
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          {o.kind === 'class' && (
            <Button variant="outline" disabled={!ok} onClick={() => cancel.mutate('all')}>
              Cancelar todas daqui em diante
            </Button>
          )}
          <Button variant="destructive" disabled={!ok} onClick={() => cancel.mutate('one')}>
            {o.kind === 'class' ? 'Cancelar só esta' : 'Cancelar evento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A ocorrência aberta no painel lateral (Pn-39d): quando, onde, "N vão" (só
 * com 5+), status e as ações: editar esta, editar todas, duplicar, cancelar,
 * desfazer o cancelamento e publicar ou apagar o rascunho.
 */
export function OccurrencePanel({
  groupId,
  occurrence: o,
  onEdit,
  onChanged,
}: {
  groupId: string;
  occurrence: ManageOccurrence;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const [cancelando, setCancelando] = useState(false);
  const [editandoEsta, setEditandoEsta] = useState(false);
  const [hora, setHora] = useState(formatMinute(o.startMinute));
  const [prof, setProf] = useState(o.hostName ?? '');
  const horaId = useId();
  const profId = useId();
  const done = (msg: string) => () => {
    toast(msg);
    onChanged();
  };
  const fail = (err: unknown) => toast(apiMessage(err, 'Não deu agora. Tente de novo.'));
  const restore = useMutation({
    mutationFn: () => communityAgendaAdminApi.restore(groupId, o.id),
    onSuccess: done('Voltou para a agenda.'),
    onError: fail,
  });
  const duplicate = useMutation<unknown>({
    mutationFn: () =>
      o.kind === 'class'
        ? communityAgendaAdminApi.duplicateClass(groupId, o.sourceId)
        : communityAgendaAdminApi.duplicateEvent(groupId, o.sourceId),
    onSuccess: done('Cópia criada como rascunho.'),
    onError: fail,
  });
  const publish = useMutation<unknown>({
    mutationFn: () =>
      o.kind === 'class'
        ? communityAgendaAdminApi.updateClass(groupId, o.sourceId, { publish: true })
        : communityAgendaAdminApi.updateEvent(groupId, o.sourceId, { publish: true }),
    onSuccess: done('Publicado na agenda.'),
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: () =>
      o.kind === 'class'
        ? communityAgendaAdminApi.deleteClass(groupId, o.sourceId)
        : communityAgendaAdminApi.deleteEvent(groupId, o.sourceId),
    onSuccess: done('Rascunho apagado.'),
    onError: fail,
  });
  const editOne = useMutation({
    mutationFn: () => {
      const startMinute = parseClockInput(hora);
      if (startMinute === null) throw new Error('Hora no formato 19:00.');
      return communityAgendaAdminApi.editOccurrence(groupId, o.id, {
        startMinute,
        hostName: prof.trim() || null,
      });
    },
    onSuccess: done('Só esta aula mudou. Quem marcou Vou foi avisado se o horário mudou.'),
    onError: (err) =>
      toast(err instanceof ApiError ? apiMessage(err, 'Não deu agora.') : (err as Error).message),
  });

  return (
    <section aria-label={o.title} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={o.status === 'DRAFT' ? 'pending' : o.canceled ? 'outline' : 'default'}>
          {o.canceled && o.status !== 'CANCELED' ? 'Cancelada' : AGENDA_STATUS_LABEL[o.status]}
        </Badge>
        <span className="text-xs text-muted-foreground">
          {o.kind === 'class' ? 'Aula fixa' : 'Evento'}
          {o.modality ? ` · ${o.modality}` : ''}
        </span>
      </div>
      <dl className="space-y-2 text-sm">
        <div>
          <dt className="text-xs text-faint">Quando</dt>
          <dd className={o.canceled ? 'line-through' : ''}>
            <span className="first-letter:uppercase">{longDateLabel(o.date)}</span>,{' '}
            {formatMinute(o.startMinute)} · {o.durationMin} min
          </dd>
        </div>
        {(o.room || o.location || o.online) && (
          <div>
            <dt className="text-xs text-faint">Onde</dt>
            <dd>{o.online ? 'Online' : (o.room ?? o.location)}</dd>
          </div>
        )}
        {o.hostName && (
          <div>
            <dt className="text-xs text-faint">
              {o.kind === 'class' ? 'Professor' : 'Quem conduz'}
            </dt>
            <dd>{o.hostName}</dd>
          </div>
        )}
        {o.canceledReason && (
          <div>
            <dt className="text-xs text-faint">Motivo</dt>
            <dd>{o.canceledReason}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-faint">Vou</dt>
          <dd>{teamGoingLabel(o.going)}</dd>
          <dd className="text-xs text-muted-foreground">
            Só a contagem, nunca quem. Com menos de 5, nem o número.
          </dd>
        </div>
      </dl>

      {editandoEsta && (
        <div className="space-y-3 rounded-2xl bg-surface-3 p-3">
          <p className="text-sm font-semibold">Editar só esta aula</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label htmlFor={horaId} className="block text-xs">
                Hora
              </label>
              <Input id={horaId} value={hora} onChange={(e) => setHora(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor={profId} className="block text-xs">
                Professor
              </label>
              <Input id={profId} value={prof} onChange={(e) => setProf(e.target.value)} />
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" disabled={editOne.isPending} onClick={() => editOne.mutate()}>
              Salvar esta
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditandoEsta(false)}>
              Voltar
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {o.status === 'DRAFT' && (
          <Button disabled={publish.isPending} onClick={() => publish.mutate()}>
            Publicar
          </Button>
        )}
        {!o.canceled && o.kind === 'class' && o.status !== 'DRAFT' && !editandoEsta && (
          <Button variant="outline" onClick={() => setEditandoEsta(true)}>
            Editar esta
          </Button>
        )}
        {o.status !== 'CANCELED' && (
          <Button variant="outline" onClick={onEdit}>
            {o.kind === 'class' ? 'Editar todas' : 'Editar'}
          </Button>
        )}
        <Button variant="outline" disabled={duplicate.isPending} onClick={() => duplicate.mutate()}>
          Duplicar
        </Button>
        {o.status !== 'DRAFT' && !o.canceled && (
          <Button variant="outline" className="text-danger" onClick={() => setCancelando(true)}>
            Cancelar
          </Button>
        )}
        {o.canceled && (
          <Button variant="outline" disabled={restore.isPending} onClick={() => restore.mutate()}>
            Desfazer o cancelamento
          </Button>
        )}
        {o.status === 'DRAFT' && (
          <Button
            variant="ghost"
            className="text-danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Apagar rascunho
          </Button>
        )}
      </div>
      <CancelDialog
        groupId={groupId}
        occurrence={o}
        open={cancelando}
        onOpenChange={setCancelando}
        onDone={onChanged}
      />
    </section>
  );
}
