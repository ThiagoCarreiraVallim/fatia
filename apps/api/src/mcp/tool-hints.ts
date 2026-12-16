import type { McpToolDef } from '../common/decorators/tool.decorator';

/**
 * `openWorldHint` de cada tool, e as justificativas dos três hints para o formulário do
 * diretório de plugins do ChatGPT (#568).
 *
 * A OpenAI exige `readOnlyHint`, `destructiveHint` e `openWorldHint` com boolean explícito em
 * **toda** tool (`annotations_required`). Os dois primeiros cada tool declara na classe. Este
 * fica aqui, numa decisão central, porque é uma pergunta só para o catálogo inteiro: "isto leva
 * o dado ou o conteúdo do usuário a outras pessoas?". O registry o serve no fio
 * (`wireAnnotations`), e o `tool-catalog.spec.ts` trava a lista do `true` e exige decisão
 * escrita para toda escrita de comunidade, avaliação ou conta.
 *
 * O critério da OpenAI: `true` para "post to public platforms, send messages to external
 * recipients, publish content … or submit forms"; `false` para o que fica "limited to a bounded
 * private account or workspace". No Fatia isso é: publicar no mural, enviar a quem pediu,
 * aparecer num ranking, abrir o dado para a equipe ou criar um link que abre sem login. Ler as
 * comunidades fechadas de que a pessoa faz parte não é: é o workspace dela. Nenhuma tool MCP
 * alcança a internet pública (o Open Food Facts é só do REST).
 *
 * As justificativas ficam em inglês, que é a língua do formulário, e o
 * `docs/CHATGPT_TOOL_HINTS.md` é gerado delas pelo spec.
 */

/** As tools com `openWorldHint: true`, com o motivo. A lista é travada pelo spec. */
export const OPEN_WORLD_TOOLS: Readonly<Record<string, string>> = {
  create_group_post:
    'Publishes a post on the wall of a community the user belongs to; its other members read it.',
  comment_on_group_post:
    'Publishes a comment on a community post; the other members of the community read it.',
  vote_group_poll:
    "Submits the user's vote to a poll of a community; the result is shown to its members.",
  join_group_challenge:
    "Enters the user in a community challenge; the other participants see the user's nickname and score on the leaderboard.",
  set_agenda_interest:
    'Marks "I\'m going" on a class or event of a community; the community staff sees it.',
  answer_questionnaire:
    "With submit, sends the user's answers to the gym or coach that asked for them.",
  submit_assessment_request: 'Sends a body assessment to the gym or coach that requested it.',
  accept_plan_offer: 'Tells the coach that the user accepted the workout plan they sent.',
  decline_plan_offer: 'Tells the coach that the user declined the workout plan they sent.',
  grant_data_sharing:
    "Lets one professional of a community read chosen parts of the user's health data.",
  set_group_sharing: "Sets which parts of the user's health data the staff of a community can see.",
  join_group:
    'Asks to join a gym or community; its owner may review the request, and its staff then sees what the user chose to share.',
  accept_group_invite:
    'Joins a community through an invite; its staff then sees what the user chose to share.',
  unblock_user: "Lets a person the user had blocked see the user's community posts again.",
  export_my_data:
    "Creates a link to a file with all of the user's data that opens without signing in, for 24 hours.",
  // Só na superfície de intenção, que produção não serve (`SuperficieDeIntencao`).
  share_my_data:
    "Lets one professional of a community read chosen parts of the user's health data.",
};

/**
 * Escritas de comunidade, avaliação e conta que ficam `openWorldHint: false`, com o motivo. É
 * onde a fronteira passa perto: o spec exige que toda escrita desses domínios esteja aqui ou em
 * `OPEN_WORLD_TOOLS`, para a decisão nunca ser um default esquecido.
 */
export const CLOSED_WORLD_SOCIAL_WRITES: Readonly<Record<string, string>> = {
  adopt_group_plan:
    "Copies a ready-made plan of a community into the user's own account; nothing is sent back to the community.",
  clear_agenda_interest:
    'Removes the user\'s "I\'m going" mark from a community class; nobody is notified and nothing is published.',
  register_agenda_session:
    "Records a community class the user attended as a workout in the user's own log; nothing is published.",
  leave_group:
    'Takes the user out of a community and cuts its access to their data; nothing is published or sent.',
  revoke_data_sharing:
    "Takes back a professional's access to the user's data; it only narrows who can see the data.",
  block_user:
    'Hides the user and another person from each other in the communities, without notifying anyone.',
  log_assessment:
    'Records a body assessment the user made on their own, in their own account; it is not sent to anyone.',
  delete_my_account: "Deletes the user's own account; nothing is published or sent.",
};

/** Por que cada `destructiveHint: true` é destrutiva. Fora os `delete_*`, que seguem o modelo. */
const DESTRUCTIVE_REASONS: Readonly<Record<string, string>> = {
  delete_my_account: "Deletes the user's Fatia account and all of its data; it cannot be restored.",
  remove_exercise_from_plan:
    'Removes an exercise from a workout plan, and its sets and reps setup in that plan is lost.',
  leave_group:
    "Leaves a community and at once revokes every access its professionals had to the user's data; coming back needs a new request and new consent.",
  forget_memory:
    'Deletes a note the Fatia assistant saved about the user; it cannot be restored, only told again.',
  revoke_data_sharing:
    "Revokes a professional's access to the user's data, from their next request on.",
  set_group_sharing:
    "Replaces the permissions of a community's staff with the list sent; an empty list revokes everyone's access.",
  block_user:
    "Revokes another person's access to what the user publishes in the communities (and hides theirs); it lasts until unblock_user.",
};

const READ_ONLY_TRUE =
  "Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.";
const READ_ONLY_FALSE =
  'Creates, changes or removes data in Fatia when called, so it is not read-only.';
const DESTRUCTIVE_FALSE_READ = 'Read-only: it changes nothing.';
const DESTRUCTIVE_FALSE_EDIT =
  'Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.';
const DESTRUCTIVE_FALSE_WRITE = 'Adds or records data; it deletes no record and revokes no access.';
const OPEN_WORLD_FALSE_READ =
  "Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.";
const OPEN_WORLD_FALSE_WRITE =
  "Changes only the user's own Fatia account; nothing is published or sent to other people.";

/**
 * Edição de algo que já existe ("overwriting", na régua da OpenAI): troca valor de um registro
 * que fica na conta. Fica `false` porque não some registro nem acesso de ninguém, e porque o
 * valor anterior era da própria pessoa, que o define de novo; as exclusões e revogações, essas
 * sim sem volta, são as destrutivas.
 */
const EDITS = /^(update|swap|undo|reorder|reschedule)_/;
const ALSO_EDITS = new Set([
  'set_nutrition_goals',
  'set_nutrient_target',
  'accept_nutrition_plan',
  'accept_plan_offer',
  'adopt_group_plan',
]);

/** As anotações como o `tools/list` as serve: as da classe, o `title` e o `openWorldHint`. */
export function wireAnnotations(
  tool: Pick<McpToolDef, 'name' | 'title' | 'annotations'>,
): McpToolDef['annotations'] & { title: string; openWorldHint: boolean } {
  return {
    title: tool.title,
    ...tool.annotations,
    openWorldHint: Object.prototype.hasOwnProperty.call(OPEN_WORLD_TOOLS, tool.name),
  };
}

export interface HintJustifications {
  readOnlyHint: string;
  destructiveHint: string;
  openWorldHint: string;
}

/** A justificativa em inglês de cada hint de uma tool, para o formulário da OpenAI. */
export function hintJustifications(
  tool: Pick<McpToolDef, 'name' | 'title' | 'annotations'>,
): HintJustifications {
  const a = wireAnnotations(tool);
  const lida = a.readOnlyHint === true;

  let destructive: string;
  if (a.destructiveHint) {
    destructive =
      DESTRUCTIVE_REASONS[tool.name] ??
      `Permanently deletes one ${tool.name.replace(/^delete_/, '').replace(/_/g, ' ')} the user owns; it cannot be restored.`;
  } else if (lida) {
    destructive = DESTRUCTIVE_FALSE_READ;
  } else {
    destructive =
      EDITS.test(tool.name) || ALSO_EDITS.has(tool.name)
        ? DESTRUCTIVE_FALSE_EDIT
        : DESTRUCTIVE_FALSE_WRITE;
  }

  const openWorld =
    OPEN_WORLD_TOOLS[tool.name] ??
    CLOSED_WORLD_SOCIAL_WRITES[tool.name] ??
    (lida ? OPEN_WORLD_FALSE_READ : OPEN_WORLD_FALSE_WRITE);

  return {
    readOnlyHint: lida ? READ_ONLY_TRUE : READ_ONLY_FALSE,
    destructiveHint: destructive,
    openWorldHint: openWorld,
  };
}
