/**
 * O que sai do texto que o modelo lê numa resposta de tool (#572).
 *
 * As tools devolvem a linha do Prisma quase inteira, e a revisão do diretório do ChatGPT reprova
 * o que não é estritamente necessário: ids de conta, timestamps técnicos, telemetria. Um passo
 * só, aqui, no lugar de um `select` em cada uma das tools: tool nova já nasce limpa.
 *
 * Fica o que o modelo usa: os ids de registro que outra tool recebe (`mealId`, `goalId`,
 * `membershipId`, `blockId`…) e as datas que são dado da pessoa (`eatenAt`, `loggedAt`, `date`).
 * Nenhuma tool recebe id de usuário como entrada — o profissional chega ao aluno pelo
 * `membershipId` —, por isso id de pessoa sai em qualquer nível, seja de quem for.
 *
 * Só o texto: o `structuredContent` é montado do dado cru pelo produtor do cartão, que escolhe
 * campo a campo o que a tela desenha (o `tool-result-fields.spec.ts` confere os dois).
 */

/** Saem em qualquer nível, em qualquer tool. */
const ALWAYS_DROPPED: ReadonlySet<string> = new Set([
  // A conta de alguém. O id de pessoa terminado em `UserId` sai pela regra abaixo.
  'userId',
  'ownerId',
  'authorId',
  'logtoSub',
  // Timestamps técnicos: a data do registro, quando é dado da pessoa, tem campo próprio.
  'updatedAt',
  'deletedAt',
  // De onde o registro foi copiado: nenhuma tool recebe, e o modelo não tem o que fazer com ele.
  'clonedFromId',
  'fromTemplateId',
  'fromOfferId',
  'fromSessionId',
  // A coluna normalizada de busca, repetição do `name`.
  'searchName',
  // Telemetria.
  'traceId',
  'spanId',
]);

/** O id de alguém: `createdByUserId`, `assignedByUserId`, `blockedUserId`… */
const PERSON_ID = /UserId$/;

/**
 * As tools em que o `createdAt` é a data do registro para a pessoa (#572): o post, a
 * notificação, a memória, a avaliação, o início da meta. Fora delas, é timestamp técnico.
 */
export const CREATED_AT_KEPT_IN: ReadonlySet<string> = new Set([
  'compare_assessments',
  'get_assessment',
  'get_goal',
  'list_assessments',
  'list_goals',
  'list_group_posts',
  'list_inbox',
  'list_memories',
  'log_assessment',
]);

/**
 * Campos do primeiro nível que são da conta, e não dado que a pessoa reconheça. O `id` do
 * `get_me` é o id da própria conta: só sai para quem pede como dono (`revealOwnerId`).
 */
const OWN_ACCOUNT_FIELDS: Readonly<Record<string, ReadonlySet<string>>> = {
  get_me: new Set(['id', 'onboardingStep', 'onboardedAt']),
};

export interface SerializeOptions {
  /** O agente hospedado, que usa o `id` do `get_me` como dono da conversa. */
  revealOwnerId?: boolean;
  /** Quem pergunta: o `createdByUserId` vira `mine` comparado a ele. */
  ownerUserId?: string;
}

/**
 * O texto da resposta: o JSON de sempre, menos os campos acima. Pelo `replacer` do
 * `JSON.stringify`, que vê cada valor já depois do `toJSON` — `Date` e `Decimal` saem como
 * sempre saíram, e nenhum objeto de classe é desmontado.
 */
export function serializeForModel(
  tool: string,
  data: unknown,
  options: SerializeOptions = {},
): string {
  const keepCreatedAt = CREATED_AT_KEPT_IN.has(tool);
  const ownAccount = OWN_ACCOUNT_FIELDS[tool];
  let root: unknown;
  return JSON.stringify(
    data,
    function (this: unknown, key: string, value: unknown) {
      if (key === '') {
        root = value;
        return value;
      }
      // Índice de array não é chave de campo.
      if (Array.isArray(this)) return value;
      if (ALWAYS_DROPPED.has(key) || PERSON_ID.test(key)) return undefined;
      if (key === 'createdAt' && !keepCreatedAt) return undefined;
      if (this === root && ownAccount?.has(key)) {
        return key === 'id' && options.revealOwnerId ? value : undefined;
      }
      return value;
    },
    2,
  );
}
