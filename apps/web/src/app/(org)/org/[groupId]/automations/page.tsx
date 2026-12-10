'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  ArrowRight,
  Crown,
  Dumbbell,
  Gift,
  Layers,
  Plus,
  QrCode,
  Repeat,
  Send,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  AUTOMATION_ACTIONS,
  AUTOMATION_COPY,
  AUTOMATION_TRIGGERS,
  automationDraftError,
  automationsApi,
  automationStatus,
  automationThen,
  automationWhen,
  filterAutomations,
  groupCan,
  type Automation,
  type AutomationFilter,
  type AutomationInput,
  type AutomationOptions,
} from '@fatia/api-client';
import { orgKeys } from '@/components/community/query-keys';
import { useOrgGroup } from '@/components/org/org-shell';
import { PanelPageHead } from '@/components/org/panel-bits';
import { apiErrorText } from '@/components/org/seat-forms';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

const keys = {
  list: (groupId: string) => [...orgKeys.all(groupId), 'automations'] as const,
  options: (groupId: string) => [...orgKeys.all(groupId), 'automations', 'options'] as const,
};

const ICON: Record<string, LucideIcon> = {
  users: Users,
  qr: QrCode,
  layers: Layers,
  gift: Gift,
  dumbbell: Dumbbell,
  send: Send,
  crown: Crown,
};

const FILTERS: { value: AutomationFilter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'active', label: 'Ativas' },
  { value: 'paused', label: 'Pausadas' },
];

/**
 * Automações (#409, Pn-31): "quando acontece algo, o Fatia faz a próxima
 * tarefa". Lista com o filtro Estado, cartões "quando / então / rodou N vezes"
 * ou "pausada por", estado vazio com exemplo e o quadro fixo dos gatilhos e
 * ações. Nenhum gatilho usa dado de saúde.
 */
export default function OrgAutomationsPage() {
  const g = useOrgGroup();
  const qc = useQueryClient();
  const pode = groupCan(g, 'automation.manage');
  const [filter, setFilter] = useState<AutomationFilter>('all');
  const [creating, setCreating] = useState(false);
  const list = useQuery({
    queryKey: keys.list(g.id),
    queryFn: () => automationsApi.list(g.id),
    enabled: pode,
  });

  if (!pode) {
    return (
      <EmptyState
        title="Só o dono e os profissionais cuidam das automações"
        description="Peça ao dono da comunidade se precisar de uma automação."
      />
    );
  }

  const shown = list.data ? filterAutomations(list.data, filter) : [];
  return (
    <div className="space-y-4">
      <PanelPageHead
        title={AUTOMATION_COPY.title}
        subtitle={AUTOMATION_COPY.subtitle}
        action={
          <Button size="bar" onClick={() => setCreating(true)}>
            <Plus aria-hidden /> {AUTOMATION_COPY.newButton}
          </Button>
        }
        // O filtro fica na faixa do título; a barra do topo tem só a ação (Pn-31, #536).
        aside={
          list.data &&
          list.data.length > 0 && (
            <Segmented
              label="Estado"
              options={FILTERS}
              value={filter}
              onChange={setFilter}
              className="w-full sm:w-72"
            />
          )
        }
      />

      {list.isPending ? (
        <Skeleton className="h-48 rounded-2xl bg-card" />
      ) : list.isError ? (
        <EmptyState
          title="Não deu para carregar as automações"
          action={
            <Button variant="outline" onClick={() => list.refetch()}>
              Tentar novamente
            </Button>
          }
        />
      ) : list.data.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-subtle bg-card px-6 py-12 text-center">
          <span className="flex h-13 w-13 items-center justify-center rounded-2xl bg-muted p-3.5">
            <Repeat size={22} aria-hidden />
          </span>
          <h2 className="text-lg font-bold">{AUTOMATION_COPY.emptyTitle}</h2>
          <p className="max-w-md text-sm text-muted-foreground">{AUTOMATION_COPY.emptyBody}</p>
          <Button onClick={() => setCreating(true)}>
            <Plus size={16} aria-hidden /> {AUTOMATION_COPY.emptyCta}
          </Button>
        </div>
      ) : shown.length === 0 ? (
        <p className="rounded-2xl border border-subtle bg-card p-6 text-sm text-muted-foreground">
          {filter === 'paused' ? 'Nenhuma automação pausada.' : 'Nenhuma automação ativa.'}
        </p>
      ) : (
        <ul aria-label="Automações" className="space-y-2.5">
          {shown.map((a) => (
            <AutomationCard
              key={a.id}
              groupId={g.id}
              a={a}
              onChanged={() => qc.invalidateQueries({ queryKey: keys.list(g.id) })}
            />
          ))}
        </ul>
      )}

      <section className="rounded-2xl border border-subtle bg-card p-4">
        <h2 className="text-sm font-semibold">{AUTOMATION_COPY.catalogTitle}</h2>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {AUTOMATION_COPY.catalogBody}
        </p>
      </section>

      {creating && (
        <CreateDialog
          groupId={g.id}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            setFilter('all');
            void qc.invalidateQueries({ queryKey: keys.list(g.id) });
          }}
        />
      )}
    </div>
  );
}

function AutomationCard(p: { groupId: string; a: Automation; onChanged: () => void }) {
  const { a } = p;
  const [confirm, setConfirm] = useState(false);
  const trig = AUTOMATION_TRIGGERS.find((t) => t.key === a.trigger);
  const act = AUTOMATION_ACTIONS.find((x) => x.key === a.action);
  const TrigIcon = ICON[trig?.icon ?? 'users'] ?? Users;
  const ActIcon = ICON[act?.icon ?? 'send'] ?? Send;
  const toggle = useMutation({
    mutationFn: (on: boolean) =>
      on ? automationsApi.resume(p.groupId, a.id) : automationsApi.pause(p.groupId, a.id),
    onSuccess: p.onChanged,
    onError: (e) => toast(apiErrorText(e, 'Não deu para mudar agora.')),
  });
  const remove = useMutation({
    mutationFn: () => automationsApi.remove(p.groupId, a.id),
    onSuccess: () => {
      setConfirm(false);
      p.onChanged();
    },
    onError: (e) => toast(apiErrorText(e, 'Não deu para apagar agora.')),
  });
  const status = automationStatus(a);
  return (
    <li className="rounded-2xl border border-subtle bg-card px-4 py-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col gap-2.5 md:flex-row md:items-center md:gap-3',
            !a.enabled && 'opacity-55',
          )}
        >
          <Side label={AUTOMATION_COPY.when} icon={TrigIcon} text={automationWhen(a)} />
          <ArrowRight
            size={16}
            aria-hidden
            className="hidden shrink-0 text-muted-foreground md:block"
          />
          <Side label={AUTOMATION_COPY.then} icon={ActIcon} text={automationThen(a)} accent />
        </div>
        <div className="flex items-center justify-between gap-3 lg:justify-end">
          <span className="text-xs text-muted-foreground">{status}</span>
          <div className="flex items-center gap-1">
            <Switch
              checked={a.enabled}
              onCheckedChange={(on) => toggle.mutate(on)}
              disabled={toggle.isPending}
              label={a.enabled ? 'Pausar automação' : 'Retomar automação'}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Apagar automação"
              onClick={() => setConfirm(true)}
            >
              <Trash2 size={16} aria-hidden />
            </Button>
          </div>
        </div>
      </div>
      {(a.name || a.failedCount > 0) && (
        <div className="mt-2 space-y-1 border-t border-subtle pt-2 text-xs">
          {a.name && <p className="text-muted-foreground">{a.name}</p>}
          {a.failedCount > 0 && (
            <p className="text-warning">
              {a.failedCount === 1 ? 'Não rodou 1 vez' : `Não rodou ${a.failedCount} vezes`}
              {a.failures[0] ? ` · ${a.failures[0].memberName}: ${a.failures[0].error}` : ''}
            </p>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Apagar esta automação?"
        description="Ela para de rodar. O que já foi enviado continua com as pessoas."
        confirmLabel="Apagar"
        pendingLabel="Apagando..."
        pending={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </li>
  );
}

function Side(p: { label: string; icon: LucideIcon; text: string; accent?: boolean }) {
  const Icon = p.icon;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <span className="inline-flex h-6 shrink-0 items-center rounded-md px-2 text-xs text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border))]">
        {p.label}
      </span>
      <span
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
          p.accent ? 'bg-primary/15 text-primary' : 'bg-muted text-foreground',
        )}
      >
        <Icon size={16} aria-hidden />
      </span>
      <span className="min-w-0 text-sm font-semibold">{p.text}</span>
    </div>
  );
}

function CreateDialog(p: { groupId: string; onClose: () => void; onCreated: () => void }) {
  const opts = useQuery({
    queryKey: keys.options(p.groupId),
    queryFn: () => automationsApi.options(p.groupId),
  });
  const [draft, setDraft] = useState<AutomationInput>({
    trigger: 'JOINED_VIA_INVITE',
    action: 'SEND_PLAN',
    triggerParams: {},
    actionParams: {},
  });
  const [tried, setTried] = useState(false);
  const trig = AUTOMATION_TRIGGERS.find((t) => t.key === draft.trigger)!;
  const act = AUTOMATION_ACTIONS.find((x) => x.key === draft.action)!;
  const erro = automationDraftError(draft);
  const create = useMutation({
    mutationFn: () => automationsApi.create(p.groupId, { ...draft, name: draft.name || null }),
    onSuccess: () => {
      toast('Automação criada e ativa.');
      p.onCreated();
    },
    onError: (e) => toast(apiErrorText(e, 'Não deu para criar agora.')),
  });
  const choices = (o: AutomationOptions | undefined, param: string | null) => {
    if (!o || !param) return [];
    switch (param) {
      case 'inviteId':
        return o.invites;
      case 'offerId':
        return o.offers;
      case 'templateId':
        return o.templates;
      case 'questionnaireId':
        return o.questionnaires;
      default:
        return o.programs;
    }
  };
  const acoes = AUTOMATION_ACTIONS.filter((x) => x.key !== 'GRANT_SEAT' || opts.data?.canGrantSeat);

  return (
    <Dialog open onOpenChange={(o) => !o && p.onClose()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>Nova automação</DialogTitle>
        <DialogDescription>{AUTOMATION_COPY.noLinkHint}</DialogDescription>
        {opts.isPending ? (
          <Skeleton className="h-56 rounded-xl bg-muted" />
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setTried(true);
              if (!erro) create.mutate();
            }}
          >
            <Field label="Quando">
              <Pick
                label="Gatilho"
                value={draft.trigger}
                items={AUTOMATION_TRIGGERS.map((t) => ({ id: t.key, name: t.label }))}
                onChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    trigger: v as AutomationInput['trigger'],
                    triggerParams: {},
                  }))
                }
              />
              {trig.param && (
                <Pick
                  label={paramLabel(trig.param)}
                  value={draft.triggerParams?.[trig.param] ?? ''}
                  items={choices(opts.data, trig.param)}
                  onChange={(v) => setDraft((d) => ({ ...d, triggerParams: { [trig.param!]: v } }))}
                />
              )}
            </Field>
            <Field label="Então">
              <Pick
                label="Ação"
                value={draft.action}
                items={acoes.map((x) => ({ id: x.key, name: x.label }))}
                onChange={(v) =>
                  setDraft((d) => ({
                    ...d,
                    action: v as AutomationInput['action'],
                    actionParams: {},
                    confirmSeatCost: false,
                  }))
                }
              />
              <Pick
                label={paramLabel(act.param)}
                value={draft.actionParams?.[act.param] ?? ''}
                items={choices(opts.data, act.param)}
                onChange={(v) => setDraft((d) => ({ ...d, actionParams: { [act.param]: v } }))}
              />
              {draft.action === 'GRANT_SEAT' && (
                <div className="space-y-2 rounded-xl bg-muted p-3">
                  <p className="text-xs text-muted-foreground">{AUTOMATION_COPY.seatCost}</p>
                  <Checkbox
                    checked={!!draft.confirmSeatCost}
                    onCheckedChange={(c) => setDraft((d) => ({ ...d, confirmSeatCost: c }))}
                    label="Entendi: cada assento é cobrado"
                  />
                </div>
              )}
            </Field>
            <div className="space-y-1.5">
              <Label htmlFor="automation-name">Nome (opcional)</Label>
              <Input
                id="automation-name"
                maxLength={80}
                placeholder="Ex.: Boas-vindas da recepção"
                value={draft.name ?? ''}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              />
            </div>
            {tried && erro && (
              <p role="alert" className="text-sm text-destructive">
                {erro}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={p.onClose}>
                Cancelar
              </Button>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? 'Criando...' : 'Criar e ativar'}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field(p: { label: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {p.label}
      </legend>
      {p.children}
    </fieldset>
  );
}

function Pick(p: {
  label: string;
  value: string;
  items: { id: string; name: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <Select value={p.value || undefined} onValueChange={p.onChange}>
      <SelectTrigger className="h-11" aria-label={p.label}>
        <SelectValue placeholder={p.items.length ? p.label : `${p.label}: nenhum ainda`} />
      </SelectTrigger>
      <SelectContent>
        {p.items.map((i) => (
          <SelectItem key={i.id} value={i.id}>
            {i.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function paramLabel(param: string): string {
  switch (param) {
    case 'inviteId':
      return 'Link de convite';
    case 'offerId':
      return 'Programa à venda';
    case 'templateId':
      return 'Plano';
    case 'questionnaireId':
      return 'Questionário';
    default:
      return 'Programa';
  }
}
