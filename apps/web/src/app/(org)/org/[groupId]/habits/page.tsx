'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ListChecks, Plus } from 'lucide-react';
import { groupCan, groupHabitsApi, habitKindLabel, type HabitTemplate } from '@fatia/api-client';
import { useOrgGroup } from '@/components/org/org-shell';
import { HabitEditor, groupHabitsKey } from '@/components/org/habit-editor';
import { CountTabs, PanelPageHead } from '@/components/org/panel-bits';
import { useOptionalSidePanel } from '@/components/org/side-panel';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';

type Tab = 'community' | 'library';

/**
 * Hábitos da equipe (#390, Pn-34 e Pn-34b): a biblioteca da comunidade e a
 * padrão; escolher abre o editor no painel lateral (personalizar, enviar e
 * ver o envio). Só quem acompanha alunos (`habit.send`).
 */
export default function OrgHabitsPage() {
  const g = useOrgGroup();
  const pode = groupCan(g, 'habit.send');
  const panel = useOptionalSidePanel();
  const [tab, setTab] = useState<Tab>('community');
  // Fora do painel (teste, tela sem provedor), o editor abre em linha.
  const [inline, setInline] = useState<{ template: HabitTemplate | null } | null>(null);

  const lista = useQuery({
    queryKey: groupHabitsKey(g.id),
    queryFn: () => groupHabitsApi.list(g.id),
    enabled: pode,
  });

  if (!pode) {
    return (
      <EmptyState
        icon={ListChecks}
        title="Hábitos é de quem acompanha alunos"
        description="Dono, profissional e criador mandam hábitos para quem acompanham."
      />
    );
  }

  const abrir = (template: HabitTemplate | null) => {
    const title = template ? template.name : 'Hábito próprio';
    if (panel) {
      panel.open({
        title,
        subtitle: template?.source === 'library' ? 'Biblioteca padrão' : 'Hábitos da comunidade',
        body: (
          <HabitEditor
            key={template?.id ?? 'novo'}
            groupId={g.id}
            template={template}
            onClose={panel.close}
          />
        ),
      });
    } else {
      setInline({ template });
    }
  };

  const itens = lista.data ? lista.data[tab] : [];

  return (
    <div className="space-y-4">
      <PanelPageHead
        title="Hábitos"
        subtitle="Monte a biblioteca da comunidade e mande hábitos para quem você acompanha. O aluno aceita, ajusta ou recusa."
        action={
          <Button size="bar" onClick={() => abrir(null)}>
            <Plus aria-hidden />
            Hábito próprio
          </Button>
        }
      />

      {lista.data && (
        <CountTabs
          label="Biblioteca de hábitos"
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'community', label: 'Da comunidade', count: lista.data.community.length },
            { key: 'library', label: 'Biblioteca padrão', count: lista.data.library.length },
          ]}
        />
      )}

      {lista.isPending ? (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[72px] rounded-2xl" />
          ))}
        </div>
      ) : lista.isError ? (
        <ErrorState message="Não deu para abrir os hábitos." onRetry={() => void lista.refetch()} />
      ) : itens.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title="Nenhum hábito da comunidade ainda"
          description="Escolha um da biblioteca padrão ou crie um hábito próprio."
        />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {itens.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => abrir(t)}
                className="flex min-h-[72px] w-full items-center gap-3 rounded-2xl bg-card p-3 text-left shadow-[inset_0_0_0_1px_hsl(var(--border))] hover:bg-muted"
              >
                <span
                  aria-hidden
                  className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-primary/15 text-base"
                >
                  {t.emoji ?? '✓'}
                </span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm">{t.name}</b>
                  <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="shrink-0 rounded-md px-1.5 py-px shadow-[inset_0_0_0_1px_hsl(var(--border-strong))]">
                      {habitKindLabel(t.kind)}
                    </span>
                    <span className="truncate">
                      {[t.targetLabel, t.frequencyLabel].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </span>
                {t.source === 'community' && t.sentCount > 0 && (
                  <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                    enviado para {t.sentCount}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {inline && (
        <section aria-label="Editor de hábito" className="flex flex-col rounded-2xl bg-card">
          <HabitEditor
            key={inline.template?.id ?? 'novo'}
            groupId={g.id}
            template={inline.template}
            onClose={() => setInline(null)}
          />
        </section>
      )}
    </div>
  );
}
