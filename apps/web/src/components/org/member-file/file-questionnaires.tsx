'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  answerLabel,
  questionnairesPanelApi,
  responseStatusLabel,
  shortDate,
  type ResponseAnswers,
} from '@fatia/api-client';
import { StatusChip } from '@/components/org/panel-bits';
import { questionnaireKeys } from '@/components/org/questionnaire-keys';
import { cn } from '@/lib/utils';

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * Os questionários respondidos na ficha (#391, Pn-29b → Pn-05): só os que quem
 * olha pode ler (os que pediu, ou os abertos à equipe), cada abertura com
 * linha no histórico de acesso da pessoa. Abrir uma resposta mostra a anterior
 * do mesmo questionário ao lado, para comparar.
 */
export function FileQuestionnaires({
  groupId,
  membershipId,
  firstName,
  openResponseId,
}: {
  groupId: string;
  membershipId: string;
  firstName: string;
  openResponseId?: string | null;
}) {
  const [open, setOpen] = useState<string | null>(openResponseId ?? null);
  const q = useQuery({
    queryKey: questionnaireKeys.member(groupId, membershipId),
    queryFn: () => questionnairesPanelApi.member(groupId, membershipId),
  });

  return (
    <section
      aria-labelledby="ficha-questionarios"
      className="rounded-2xl border border-subtle bg-card p-4"
    >
      <h3 id="ficha-questionarios" className="text-sm font-bold text-foreground">
        Questionários
      </h3>
      {q.isPending ? (
        <p className="mt-1 text-xs text-muted-foreground">Carregando…</p>
      ) : q.isError ? (
        <p className="mt-1 text-xs text-warning">Não deu para carregar os questionários.</p>
      ) : q.data.items.length === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {`Nenhuma resposta da ${firstName} que você possa ler. Só quem pediu vê as respostas.`}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-subtle">
          {q.data.items.map((r, i) => {
            const anterior = q.data.items
              .slice(i + 1)
              .find((x) => x.questionnaireId === r.questionnaireId);
            const aberto = open === r.responseId;
            const st = responseStatusLabel(r);
            return (
              <li key={r.responseId} className="py-2">
                <button
                  type="button"
                  aria-expanded={aberto}
                  onClick={() => setOpen(aberto ? null : r.responseId)}
                  className="flex w-full items-center gap-2 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm">{r.title}</b>
                    <span className="text-xs text-muted-foreground">
                      {r.submittedAt ? shortDate(r.submittedAt, TZ) : shortDate(r.sentAt, TZ)}
                    </span>
                  </span>
                  {r.alert && <StatusChip label="Atenção" tone="warn" />}
                  <StatusChip label={st.label} tone={st.tone} />
                </button>
                {aberto && <Answers r={r} previous={anterior ?? null} />}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">
        Respostas são dado de saúde: abrir entra no histórico de acesso dela e nada vai para
        relatório.
      </p>
    </section>
  );
}

function Answers({ r, previous }: { r: ResponseAnswers; previous: ResponseAnswers | null }) {
  return (
    <table className="mt-2 w-full text-sm">
      <thead className="sr-only">
        <tr>
          <th>Pergunta</th>
          <th>Resposta</th>
          {previous && <th>Anterior</th>}
        </tr>
      </thead>
      <tbody>
        {r.questions.map((qq) => {
          const agora = answerLabel(qq, r.answers[qq.id]);
          const antes = previous ? answerLabel(qq, previous.answers[qq.id]) : null;
          return (
            <tr key={qq.id} className="align-top">
              <td className="py-1 pr-3 text-xs text-muted-foreground">{qq.text}</td>
              <td
                className={cn(
                  'py-1 pr-3 font-semibold',
                  qq.alertOnYes && r.answers[qq.id] === true && 'text-warning',
                )}
              >
                {agora}
              </td>
              {previous && (
                <td className="py-1 text-xs text-muted-foreground">
                  {antes === agora ? '=' : `antes: ${antes}`}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
