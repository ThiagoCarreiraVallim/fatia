'use client';

import { surface } from '@fatia/design';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Link from 'next/link';
import { Megaphone, MessageCircle, MoreHorizontal, Pin, ShieldAlert, Sparkles } from 'lucide-react';
import {
  friendlyErrorMessage,
  COMMENT_BODY_MAX,
  commentProblem,
  commentsLabel,
  feedApi,
  moderationApi,
  PIN_DAY_OPTIONS,
  pinDeadlineLabel,
  pinnedPreview,
  POST_REACTIONS,
  REACTION_INFO,
  relativeTime,
  removedNotice,
  REPORT_NOTE_MAX,
  REPORT_REASON_LABEL,
  REPORT_REASONS,
  type AutoPostKind,
  type Post,
  type PostAuthor,
  type PostComment,
  type PostReactionKind,
  type ReportReason,
} from '@fatia/api-client';
import { communityKeys } from '@/components/community/query-keys';
import { MarkdownLite } from '@/components/content/markdown-lite';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { UserAvatar } from '@/components/you/user-avatar';
import { BlockDialog } from './block-dialog';
import { PollBlock } from './poll-block';

export function apiMessage(err: unknown, padrao: string): string {
  return friendlyErrorMessage(err, padrao);
}

function Author({ author, createdAt }: { author: PostAuthor; createdAt: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm">
      {/* Foto só quando a API manda: ela já respeita "Quem vê sua foto" (#387). */}
      <UserAvatar name={author.displayName} url={author.avatarUrl ?? null} size={28} />
      <span className="font-semibold">
        {author.isMe ? `${author.displayName} (você)` : author.displayName}
      </span>
      {(author.team || author.asGroup) && (
        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
          {author.asGroup ? 'Comunidade' : 'Equipe'}
        </span>
      )}
      <time dateTime={createdAt} className="text-xs text-muted-foreground">
        {relativeTime(createdAt)}
      </time>
    </p>
  );
}

function Images({ post }: { post: Post }) {
  const imgs = post.images.filter((i) => i.url);
  if (imgs.length === 0) return null;
  return (
    <ul
      aria-label="Imagens do post"
      className={cn('grid gap-1 overflow-hidden rounded-xl', imgs.length > 1 && 'grid-cols-2')}
    >
      {imgs.map((img, i) => (
        <li key={img.id}>
          {/* eslint-disable-next-line @next/next/no-img-element -- URL assinada e curta, fora do otimizador */}
          <img
            src={img.url!}
            alt={`Imagem ${i + 1} do post de ${post.author.displayName}`}
            className={cn(
              'w-full bg-muted object-cover',
              imgs.length > 1 ? 'aspect-square' : 'max-h-[480px]',
            )}
          />
        </li>
      ))}
    </ul>
  );
}

function Reactions({
  post,
  onReact,
}: {
  post: Post;
  onReact: (k: PostReactionKind | null) => void;
}) {
  return (
    <div role="group" aria-label="Reações" className="flex flex-wrap gap-1">
      {POST_REACTIONS.map((k) => {
        const minha = post.reactions.mine === k;
        const n = post.reactions.counts[k];
        return (
          <button
            key={k}
            type="button"
            aria-pressed={minha}
            aria-label={`${REACTION_INFO[k].label}${n ? `, ${n}` : ''}`}
            onClick={() => onReact(minha ? null : k)}
            className={cn(
              'flex min-h-11 items-center min-w-11 justify-center gap-1 rounded-full border px-2 text-sm',
              minha ? 'border-primary bg-primary/10' : 'border-subtle hover:bg-accent/40',
            )}
          >
            <span aria-hidden>{REACTION_INFO[k].emoji}</span>
            {n > 0 && <span className="text-xs tabular-nums">{n}</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Como a pessoa aparece no mural: o nome do perfil (apelido ou primeiro nome),
 * que a API resolve. Não se pergunta mais; para trocar, Você → Editar perfil.
 */
export interface MyName {
  displayName: string;
}

function Comments({ groupId, post }: { groupId: string; post: Post }) {
  const qc = useQueryClient();
  // Apenas em memória, no cliente desta sessão. O rascunho sobrevive ao
  // recolhimento e à volta ao mural, sem expor o comentário na URL.
  const draftKey = ['comment-draft', groupId, post.id] as const;
  const [draft, setDraft] = useState(() => qc.getQueryData<string>(draftKey) ?? '');
  function updateDraft(value: string) {
    setDraft(value);
    if (value) {
      // Sem isto o cache descarta o texto 5 minutos depois de os comentários fecharem.
      qc.setQueryDefaults(draftKey, { gcTime: Infinity });
      qc.setQueryData(draftKey, value);
    } else qc.removeQueries({ queryKey: draftKey, exact: true });
  }
  const [denunciando, setDenunciando] = useState<PostComment | null>(null);
  const [bloqueando, setBloqueando] = useState<PostComment | null>(null);
  const detalhe = useQuery({
    queryKey: communityKeys.post(groupId, post.id),
    queryFn: () => feedApi.get(groupId, post.id),
  });
  const refreshFeed = () => {
    void qc.invalidateQueries({ queryKey: communityKeys.feed(groupId) });
  };
  const submitComment = useMutation({
    mutationFn: () => feedApi.comment(groupId, post.id, draft.trim()),
    onSuccess: () => {
      updateDraft('');
      refreshFeed();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para comentar agora.')),
  });
  const apagar = useMutation({
    mutationFn: (c: PostComment): Promise<unknown> =>
      c.canDelete
        ? feedApi.deleteComment(groupId, post.id, c.id)
        : moderationApi.removeComment(groupId, post.id, c.id),
    onSuccess: refreshFeed,
    onError: (err) => toast(apiMessage(err, 'Não deu para tirar o comentário agora.')),
  });
  const problema = commentProblem(draft);

  return (
    <div className="space-y-3 border-t border-subtle pt-3">
      {detalhe.data && detalhe.data.comments.length > 0 && (
        <ul className="space-y-3" aria-label="Comentários">
          {detalhe.data.comments.map((c) => (
            <li key={c.id} className="space-y-1">
              <Author author={c.author} createdAt={c.createdAt} />
              {c.removed ? (
                <p className="text-xs italic text-muted-foreground">
                  Removido pela equipe. Só você vê este comentário.
                </p>
              ) : null}
              <p className="whitespace-pre-line text-sm">{c.body}</p>
              <div className="flex gap-3 text-xs">
                {(c.canDelete || c.canModerate) && (
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-danger"
                    onClick={() => apagar.mutate(c)}
                  >
                    {c.canDelete ? 'Apagar' : 'Remover'}
                  </button>
                )}
                {!c.author.isMe && !c.removed && (
                  <button
                    type="button"
                    className="min-h-11 text-muted-foreground hover:text-foreground"
                    onClick={() => setDenunciando(c)}
                  >
                    Denunciar
                  </button>
                )}
                {c.canBlock && (
                  <button
                    type="button"
                    className="min-h-11 text-muted-foreground hover:text-foreground"
                    onClick={() => setBloqueando(c)}
                  >
                    Bloquear
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!problema && !submitComment.isPending) submitComment.mutate();
        }}
      >
        <Textarea
          value={draft}
          onChange={(e) => updateDraft(e.target.value)}
          maxLength={COMMENT_BODY_MAX}
          rows={1}
          aria-label="Escreva um comentário"
          placeholder="Escreva um comentário"
          disabled={submitComment.isPending}
          className="min-h-11 min-w-0 flex-[1_1_9rem]"
        />
        <Button type="submit" size="sm" disabled={Boolean(problema) || submitComment.isPending}>
          Enviar
        </Button>
      </form>
      {denunciando && (
        <ReportDialog
          groupId={groupId}
          postId={post.id}
          commentId={denunciando.id}
          onClose={() => setDenunciando(null)}
        />
      )}
      {bloqueando && (
        <BlockDialog
          groupId={groupId}
          postId={post.id}
          commentId={bloqueando.id}
          name={bloqueando.author.displayName}
          onClose={() => setBloqueando(null)}
        />
      )}
    </div>
  );
}

export function ReportDialog({
  groupId,
  postId,
  commentId,
  onClose,
}: {
  groupId: string;
  postId: string;
  commentId?: string;
  onClose: () => void;
}) {
  const [motivo, setMotivo] = useState<ReportReason | null>(null);
  const [nota, setNota] = useState('');
  const enviar = useMutation({
    mutationFn: () =>
      feedApi.report(groupId, postId, {
        reason: motivo!,
        note: nota.trim() || null,
        commentId: commentId ?? null,
      }),
    onSuccess: () => {
      toast('Denúncia enviada. A equipe vai olhar, e ninguém fica sabendo que foi você.');
      onClose();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para enviar a denúncia agora.')),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{commentId ? 'Denunciar comentário' : 'Denunciar post'}</DialogTitle>
          <DialogDescription>
            A equipe da comunidade recebe a denúncia sem o seu nome.
          </DialogDescription>
        </DialogHeader>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Motivo</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="motivo"
                value={r}
                checked={motivo === r}
                onChange={() => setMotivo(r)}
              />
              {REPORT_REASON_LABEL[r]}
            </label>
          ))}
        </fieldset>
        <Textarea
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          maxLength={REPORT_NOTE_MAX}
          aria-label="Algo mais para a equipe saber (opcional)"
          placeholder="Algo mais para a equipe saber (opcional)"
        />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={!motivo || enviar.isPending} onClick={() => enviar.mutate()}>
            {enviar.isPending ? 'Enviando…' : 'Denunciar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Acao = 'delete' | 'remove' | 'pin' | 'unpin' | 'report' | 'copy' | 'hide' | 'block';

function PostActions({
  post,
  onPick,
  onClose,
}: {
  post: Post;
  onPick: (a: Acao) => void;
  onClose: () => void;
}) {
  // A ordem da prancha Cm-07: copiar, ocultar, bloquear e denunciar; depois o
  // que é da equipe e o que é do autor.
  const acoes: { a: Acao; label: string; danger?: boolean }[] = [];
  if (!post.removed) acoes.push({ a: 'copy', label: 'Copiar link' });
  if (post.canHide) acoes.push({ a: 'hide', label: 'Ocultar este post' });
  if (post.canBlock) acoes.push({ a: 'block', label: `Bloquear ${post.author.displayName}` });
  if (!post.author.isMe && !post.removed) acoes.push({ a: 'report', label: 'Denunciar' });
  if (post.canModerate && !post.pinned && !post.removed)
    acoes.push({ a: 'pin', label: 'Fixar no topo' });
  if (post.canModerate && post.pinned) acoes.push({ a: 'unpin', label: 'Desafixar' });
  if (post.canModerate && !post.author.isMe)
    acoes.push({ a: 'remove', label: 'Remover do mural', danger: true });
  if (post.canDelete) acoes.push({ a: 'delete', label: 'Apagar post', danger: true });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ações do post</DialogTitle>
          <DialogDescription>{`Post de ${post.author.displayName}`}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {acoes.map(({ a, label, danger }) => (
            <Button
              key={a}
              variant="outline"
              className={cn('justify-start', danger && 'text-danger')}
              onClick={() => onPick(a)}
            >
              {label}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const AUTO_CTA: Record<AutoPostKind, string> = {
  PLAN: 'Ver o plano',
  TIP: 'Ver a dica',
  EXERCISE: 'Ver o exercício',
  CHALLENGE: 'Ver o desafio',
  // O post de "Publicar no mural também" (#397): abre o evento, onde o Vou é 1 toque.
  AGENDA: 'Vou? Ver na agenda',
};

/** Para onde o post automático leva: as telas de conteúdo que já existem. */
function autoHref(groupId: string, kind: AutoPostKind, refId: string): string {
  const base = `/community/${groupId}`;
  if (kind === 'PLAN') return `${base}/content/${refId}`;
  if (kind === 'CHALLENGE') return `${base}/challenges/${refId}`;
  // Evento: o detalhe (`e.<id>`); aula fixa: a aba Agenda, onde a próxima aparece.
  if (kind === 'AGENDA') {
    return refId.startsWith('e.') ? `${base}/agenda/${refId}` : `${base}/agenda`;
  }
  return `${base}/content?tab=${kind === 'TIP' ? 'tips' : 'exercises'}`;
}

/** Um post no mural: autor, texto, imagens, enquete, reações, comentários e ações. */
export function PostCard({
  groupId,
  post,
  compact = false,
}: {
  groupId: string;
  post: Post;
  compact?: boolean;
}) {
  const preview = compact ? pinnedPreview(post.body) : null;
  const [expanded, setExpanded] = useState(false);
  const qc = useQueryClient();
  const [abertos, setAbertos] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirmar, setConfirmar] = useState<'delete' | 'remove' | null>(null);
  const [denunciando, setDenunciando] = useState(false);
  const [bloqueando, setBloqueando] = useState(false);
  const [fixando, setFixando] = useState(false);

  const refreshFeed = () => void qc.invalidateQueries({ queryKey: communityKeys.feed(groupId) });

  const reactToPost = useMutation({
    mutationFn: (k: PostReactionKind | null) => feedApi.react(groupId, post.id, k),
    onSuccess: refreshFeed,
    onError: (err) => toast(apiMessage(err, 'Não deu para reagir agora.')),
  });
  const acao = useMutation({
    mutationFn: (a: 'delete' | 'remove' | 'unpin' | 'hide'): Promise<unknown> => {
      if (a === 'delete') return feedApi.remove(groupId, post.id);
      if (a === 'remove') return moderationApi.removePost(groupId, post.id);
      if (a === 'hide') return feedApi.hide(groupId, post.id);
      return moderationApi.unpin(groupId, post.id);
    },
    onSuccess: (_, a) => {
      setConfirmar(null);
      toast(
        a === 'delete'
          ? 'Post apagado.'
          : a === 'remove'
            ? 'Post removido do mural. Só quem publicou ainda vê.'
            : a === 'hide'
              ? 'Post oculto. Só some para você.'
              : 'Post desafixado.',
      );
      refreshFeed();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para fazer isso agora.')),
  });
  const fixar = useMutation({
    mutationFn: (days: number | null) => moderationApi.pin(groupId, post.id, days),
    onSuccess: () => {
      setFixando(false);
      toast('Post fixado no topo.');
      refreshFeed();
    },
    onError: (err) => toast(apiMessage(err, 'Não deu para fixar agora.')),
  });
  const copyLink = async () => {
    const url = `${window.location.origin}/community/${groupId}#post-${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copiado.');
    } catch {
      toast('Não deu para copiar o link.');
    }
  };

  const temAcoes =
    post.canDelete || post.canModerate || !post.removed || post.canHide || post.canBlock;
  const titulo = post.title ?? null;

  return (
    <article
      id={`post-${post.id}`}
      aria-label={`Post de ${post.author.displayName}`}
      className={cn(
        surface.card,
        compact ? 'space-y-2 p-3' : 'space-y-3 p-4',
        post.removed && 'border-dashed opacity-80',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          {post.pinned && (
            <p className="flex items-center gap-1 text-xs font-semibold text-primary">
              <Pin size={12} aria-hidden /> {pinDeadlineLabel(post.pinnedUntil)}
            </p>
          )}
          {post.kind === 'ANNOUNCEMENT' && (
            <p className="flex items-center gap-1 text-xs font-semibold text-primary">
              <Megaphone size={12} aria-hidden /> Comunicado
            </p>
          )}
          {post.kind === 'AUTO' && (
            <p className="flex items-center gap-1 text-xs font-semibold text-primary">
              <Sparkles size={12} aria-hidden /> Conteúdo novo
            </p>
          )}
          <Author author={post.author} createdAt={post.createdAt} />
        </div>
        {temAcoes && (
          <button
            type="button"
            onClick={() => setMenu(true)}
            className="anim-press inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label={`Mais ações do post de ${post.author.displayName}`}
          >
            <MoreHorizontal size={16} />
          </button>
        )}
      </div>

      {post.removed && (
        <p className="flex items-start gap-2 rounded-xl bg-muted p-3 text-xs">
          <ShieldAlert size={14} className="mt-0.5 shrink-0" aria-hidden />
          {removedNotice(post.removed.reason)}
        </p>
      )}

      {titulo && <h3 className="font-display text-base font-semibold">{titulo}</h3>}
      {preview && !expanded ? (
        <p className="break-words text-sm">{preview}</p>
      ) : (
        post.body && <MarkdownLite source={post.body} />
      )}
      {preview && (
        <button
          type="button"
          className="anim-press min-h-11 px-1 text-sm font-semibold text-primary hover:underline"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? 'Mostrar menos' : 'Ver mais'}
        </button>
      )}
      {post.poll && <PollBlock groupId={groupId} post={post} poll={post.poll} />}
      {post.auto && (
        <Link
          href={autoHref(groupId, post.auto.kind, post.auto.refId)}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
        >
          {AUTO_CTA[post.auto.kind]}
        </Link>
      )}
      <Images post={post} />

      {!post.removed && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Reactions
            post={post}
            onReact={(k) => {
              if (!reactToPost.isPending) reactToPost.mutate(k);
            }}
          />
          <button
            type="button"
            aria-expanded={abertos}
            onClick={() => setAbertos((v) => !v)}
            className="flex min-h-11 items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            <MessageCircle size={14} aria-hidden />
            {commentsLabel(post.commentCount)}
          </button>
        </div>
      )}

      {abertos && !post.removed && <Comments groupId={groupId} post={post} />}

      {menu && (
        <PostActions
          post={post}
          onClose={() => setMenu(false)}
          onPick={(a) => {
            setMenu(false);
            if (a === 'report') setDenunciando(true);
            else if (a === 'block') setBloqueando(true);
            else if (a === 'pin') setFixando(true);
            else if (a === 'copy') void copyLink();
            else if (a === 'delete' || a === 'remove') setConfirmar(a);
            else acao.mutate(a);
          }}
        />
      )}
      {denunciando && (
        <ReportDialog groupId={groupId} postId={post.id} onClose={() => setDenunciando(false)} />
      )}
      {bloqueando && (
        <BlockDialog
          groupId={groupId}
          postId={post.id}
          name={post.author.displayName}
          onClose={() => setBloqueando(false)}
        />
      )}
      {fixando && (
        <Dialog open onOpenChange={(o) => !o && setFixando(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Fixar no topo</DialogTitle>
              <DialogDescription>
                Entra no carrossel de avisos do mural, com até 3 fixados.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              {PIN_DAY_OPTIONS.map((o) => (
                <Button
                  key={o.label}
                  variant="outline"
                  className="justify-start"
                  disabled={fixar.isPending}
                  onClick={() => fixar.mutate(o.days)}
                >
                  {o.days ? `Por ${o.label}` : o.label}
                </Button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
      <ConfirmDialog
        open={confirmar !== null}
        onOpenChange={(o) => !o && setConfirmar(null)}
        title={confirmar === 'delete' ? 'Apagar o post?' : 'Remover do mural?'}
        description={
          confirmar === 'delete'
            ? 'O post, as imagens e os comentários somem para todo mundo. Não dá para desfazer.'
            : 'O post some para os membros. Quem publicou ainda vê, com o aviso de que a equipe removeu. Dá para restaurar na Moderação.'
        }
        confirmLabel={confirmar === 'delete' ? 'Apagar' : 'Remover'}
        pending={acao.isPending}
        onConfirm={() => confirmar && acao.mutate(confirmar)}
      />
    </article>
  );
}
