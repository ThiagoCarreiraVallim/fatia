'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bot, ShieldCheck, Sparkles } from 'lucide-react';
import { AgentAvatar } from '@/components/chat/agente';
import {
  friendlyErrorMessage,
  groupCan,
  AGENT_INSTRUCTIONS_MAX,
  AGENT_NAME_MAX,
  agentProblem,
  groupAgentApi,
  suggestedAgentName,
  type GroupAgent,
} from '@fatia/api-client';
import { ImageField, type ImageValue } from '@/components/content/image-field';
import { useOrgGroup } from '@/components/org/org-shell';
import { PanelPageHead } from '@/components/org/panel-bits';
import { orgKeys } from '@/components/community/query-keys';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

function apiErrorMessage(err: unknown, fallback: string): string {
  return friendlyErrorMessage(err, fallback);
}

/** O que o agente conhece da academia (Pn-12). A agenda entrou com a #397. */
const FONTES = [
  'Planos e dicas publicados',
  'Exercícios da casa',
  'Desafios abertos',
  'Avisos fixados',
  'Agenda e eventos',
];

/**
 * O agente da comunidade (Fase 7c, ADR 031; Pn-12 e Pn-12b na #411): nome,
 * avatar e orientações de tom e foco. Ligado, ele aparece para os membros PRO
 * no chat. O primeiro "Ligar" passa pelo aceite, registrado uma vez.
 */
export default function OrgAgentPage() {
  const g = useOrgGroup();
  const agente = useQuery({
    queryKey: orgKeys.agent(g.id),
    queryFn: () => groupAgentApi.get(g.id),
    enabled: groupCan(g, 'group.update'),
  });

  if (!groupCan(g, 'group.update')) {
    return (
      <EmptyState
        icon={Bot}
        title="Só o dono e o admin configuram o agente"
        description="Peça a quem é dono ou admin da comunidade para mudar o agente do chat."
      />
    );
  }
  if (agente.isError) {
    return (
      <EmptyState
        icon={Bot}
        title="Não deu para abrir o agente"
        description="Tente de novo em alguns instantes."
        action={
          <Button variant="outline" onClick={() => void agente.refetch()}>
            Tentar de novo
          </Button>
        }
      />
    );
  }
  if (!agente.data) return <Skeleton className="h-96 rounded-2xl" />;
  return (
    <div className="space-y-4">
      <PanelPageHead
        title="Agente da comunidade"
        subtitle={`A IA com o nome e o jeito da ${g.name}, no chat dos membros PRO.`}
      />
      <AgentForm atual={agente.data} />
    </div>
  );
}

function AgentForm({ atual }: { atual: GroupAgent }) {
  const g = useOrgGroup();
  const qc = useQueryClient();
  const [nome, setNome] = useState(atual.configured ? atual.name : suggestedAgentName(g.name));
  const [orientacoes, setOrientacoes] = useState(atual.instructions);
  // Sem aceite, o agente nasce desligado: ligar abre o aceite (Pn-12b).
  const [ligado, setLigado] = useState(atual.configured ? atual.enabled : false);
  const [aceite, setAceite] = useState(false);
  const [avatar, setAvatar] = useState<ImageValue | null>(
    atual.avatar ? { fileId: atual.avatar.id, url: atual.avatar.url } : null,
  );

  const problema = agentProblem({ name: nome, instructions: orientacoes });
  const avatarMudou = (avatar?.fileId ?? null) !== (atual.avatar?.id ?? null);
  const mudou =
    !atual.configured ||
    nome.trim() !== atual.name ||
    orientacoes.trim() !== atual.instructions ||
    ligado !== atual.enabled ||
    avatarMudou;

  const salvar = useMutation({
    mutationFn: (opts: { enabled: boolean; accepted?: boolean }) =>
      groupAgentApi.put(g.id, {
        name: nome.trim(),
        instructions: orientacoes.trim(),
        enabled: opts.enabled,
        ...(opts.accepted ? { accepted: true } : {}),
        ...(avatarMudou ? { avatarFileId: avatar?.fileId ?? null } : {}),
      }),
    onSuccess: (salvo) => {
      qc.setQueryData(orgKeys.agent(g.id), salvo);
      setLigado(salvo.enabled);
      setAceite(false);
      toast(salvo.enabled ? 'Agente salvo e ligado no chat.' : 'Agente salvo. Ele está desligado.');
    },
    onError: (err) => toast(apiErrorMessage(err, 'Não deu para salvar o agente agora.')),
  });

  const alternar = (v: boolean) => {
    if (v && !atual.acceptedAt) {
      if (problema) return;
      setAceite(true);
      return;
    }
    setLigado(v);
  };

  const avatarDaPrevia = avatar?.url ?? g.avatarUrl;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <form
        aria-label="Agente do chat"
        className="space-y-4 rounded-card bg-card p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (!problema) salvar.mutate({ enabled: ligado });
        }}
      >
        <label className="flex min-h-11 cursor-pointer items-center gap-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
          <input
            type="checkbox"
            role="switch"
            aria-label="Ligado no chat"
            className="h-5 w-5 accent-primary"
            checked={ligado}
            onChange={(e) => alternar(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-semibold">{ligado ? 'Ligado' : 'Desligado'}</span>
            <span className="block text-xs text-muted-foreground">
              {ligado
                ? 'Os membros PRO conversam com o agente da comunidade.'
                : 'Os membros conversam com o assistente do Fatia.'}
            </span>
          </span>
        </label>

        <div className="space-y-1">
          <Label htmlFor="agente-nome">Nome</Label>
          <Input
            id="agente-nome"
            maxLength={AGENT_NAME_MAX}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            aria-describedby="agente-nome-ajuda"
          />
          <p id="agente-nome-ajuda" className="text-xs text-muted-foreground">
            {`Até ${AGENT_NAME_MAX} caracteres, numa linha.`}
          </p>
        </div>

        <ImageField
          groupId={g.id}
          purpose="agent_avatar"
          label="Avatar do agente"
          aspect="aspect-square max-w-32"
          value={avatar}
          onChange={setAvatar}
        />
        {!avatar && g.avatarUrl ? (
          <p className="-mt-2 text-xs text-muted-foreground">
            Sem avatar próprio, o agente usa o da comunidade.
          </p>
        ) : null}

        <div className="space-y-1">
          <Label htmlFor="agente-orientacoes">
            Orientações{' '}
            <span className="font-normal text-muted-foreground" aria-live="polite">
              {`· ${orientacoes.length}/${AGENT_INSTRUCTIONS_MAX}`}
            </span>
          </Label>
          <Textarea
            id="agente-orientacoes"
            rows={5}
            maxLength={AGENT_INSTRUCTIONS_MAX}
            value={orientacoes}
            placeholder="Ex.: fale como a equipe da academia, de forma animada e direta. Sugira os planos prontos da casa e os exercícios que dá para fazer com os nossos aparelhos."
            onChange={(e) => setOrientacoes(e.target.value)}
          />
        </div>

        <section
          aria-labelledby="fontes"
          className="space-y-2 rounded-xl border border-subtle p-3.5"
        >
          <h2 id="fontes" className="text-sm font-semibold">
            O que o agente conhece da academia
          </h2>
          <ul className="flex flex-wrap gap-1.5">
            {FONTES.map((f) => (
              <li
                key={f}
                className="rounded-md bg-primary/15 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-primary-text"
              >
                {f}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Ex.: “Que horas é o spinning amanhã?” → “Amanhã às 7h e às 19h, na Sala 2.”
          </p>
        </section>

        <section
          aria-labelledby="limites"
          className="space-y-1.5 rounded-xl border border-subtle p-3.5"
        >
          <h2 id="limites" className="flex items-center gap-1.5 text-sm font-semibold">
            <ShieldCheck size={16} aria-hidden className="text-primary-text" />O que as orientações
            não mudam
          </h2>
          <p className="text-xs text-muted-foreground">
            O agente lê os dados do próprio membro só dentro da conversa dele. A equipe não lê essas
            conversas e não ganha acesso a nada por causa do agente. Ele não grava, não compartilha
            e não publica sem o OK do membro, e não dá diagnóstico.
          </p>
        </section>

        {atual.acceptedAt ? (
          <p className="text-xs text-muted-foreground">
            {`Aceite registrado${atual.acceptedBy ? ` por ${atual.acceptedBy}` : ''} em ${new Date(atual.acceptedAt).toLocaleDateString('pt-BR')}.`}
          </p>
        ) : null}

        {problema ? (
          <p role="alert" className="text-sm text-destructive">
            {problema}
          </p>
        ) : null}
        <Button type="submit" disabled={!mudou || Boolean(problema) || salvar.isPending}>
          {salvar.isPending ? 'Salvando...' : 'Salvar'}
        </Button>
      </form>

      <section aria-labelledby="previa" className="space-y-2 self-start">
        <h2 id="previa" className="text-sm font-semibold text-muted-foreground">
          Como aparece no chat
        </h2>
        <div className="space-y-3 rounded-card bg-card p-4">
          <div className="flex items-center gap-3">
            <AgentAvatar url={avatarDaPrevia} />
            <p className="min-w-0 truncate text-sm font-semibold">
              {nome.trim() || 'Sem nome'}{' '}
              <span className="text-xs font-normal text-muted-foreground">{g.name}</span>
            </p>
          </div>
          <p className="ml-auto w-fit rounded-2xl bg-muted px-3 py-2 text-sm">
            que horas é o spinning amanhã?
          </p>
          <p className="text-sm text-muted-foreground">
            Amanhã tem às <b className="text-foreground">7h</b> e às{' '}
            <b className="text-foreground">19h</b>, na Sala 2. Quer que eu te lembre 1 h antes?
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          {ligado
            ? 'Quem tem assento pago pela comunidade começa as conversas novas com ele. Os outros membros escolhem no chat.'
            : 'Desligado: não aparece para ninguém.'}
        </p>
      </section>

      <AgentConsent
        open={aceite}
        provider={atual.provider}
        agentName={nome.trim() || 'O agente'}
        saving={salvar.isPending}
        onClose={() => setAceite(false)}
        onConfirm={() => salvar.mutate({ enabled: true, accepted: true })}
      />
    </div>
  );
}

/** Pn-12b: o aceite antes do primeiro "Ligado", uma vez por comunidade. */
function AgentConsent({
  open,
  provider,
  agentName,
  saving,
  onClose,
  onConfirm,
}: {
  open: boolean;
  provider: string;
  agentName: string;
  saving: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const g = useOrgGroup();
  const [li, setLi] = useState(false);
  return (
    <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle className="flex items-center gap-2">
            <Sparkles aria-hidden className="h-4 w-4 text-primary-text" />
            Ligar o agente
          </DrawerTitle>
          <DrawerDescription>
            Antes de ligar, confira o que acontece com as mensagens dos membros. O aceite é feito
            uma vez.
          </DrawerDescription>
        </DrawerHeader>
        <div className="space-y-3 overflow-y-auto px-4 pb-2 text-sm">
          <section className="rounded-xl border border-subtle p-3.5">
            <h3 className="font-semibold">O que o agente faz</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Responde no chat dos membros PRO com o nome e o jeito da {g.name}. Usa os planos,
              dicas, exercícios, desafios, avisos e a agenda que vocês publicaram. Lê os registros
              do membro só dentro da conversa dele.
            </p>
          </section>
          <section className="rounded-xl border border-subtle p-3.5">
            <h3 className="font-semibold">Quem recebe a mensagem</h3>
            <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-xs">
              <dt>Provedor do modelo de IA</dt>
              <dd className="text-right text-muted-foreground">{`${provider} · processa e não guarda`}</dd>
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">
              Ninguém recebe para treinar modelos ou para anúncios. Detalhes na{' '}
              <a href="/privacy" className="underline">
                política de privacidade
              </a>
              .
            </p>
          </section>
          <section className="rounded-xl border border-subtle p-3.5">
            <h3 className="font-semibold">O que muda para os membros</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {`Eles passam a ver "${agentName} · ${g.name}" no chat, com um aviso na primeira conversa. Quem preferir pode voltar ao assistente do Fatia.`}
            </p>
          </section>
          <div className="flex items-center gap-3 rounded-xl border border-subtle p-3.5">
            <Checkbox checked={li} onCheckedChange={setLi} label="Li e vou informar meus alunos" />
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              className="text-left font-semibold"
              onClick={() => setLi(!li)}
            >
              Li e vou informar meus alunos
            </button>
          </div>
        </div>
        <DrawerFooter className="flex-row justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Agora não
          </Button>
          <Button onClick={onConfirm} disabled={!li || saving}>
            {saving ? 'Ligando...' : 'Ligar agente'}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
