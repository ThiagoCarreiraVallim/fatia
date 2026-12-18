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
  grant_data_sharing:
    'Replaces the whole list of data categories a professional can read; sending an empty list revokes their access.',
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
const DESTRUCTIVE_FALSE_WRITE =
  'Only adds data; it deletes, replaces and cancels nothing, and revokes no access.';
const OPEN_WORLD_FALSE_READ =
  "Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.";
const OPEN_WORLD_FALSE_WRITE =
  "Changes only the user's own Fatia account; nothing is published or sent to other people.";

/**
 * As tools que sobrescrevem, cancelam ou enviam sem volta, com o motivo. Não apagam registro, e
 * por isso a classe as declara `destructiveHint: false`: é dela que o chat do Fatia tira o cartão
 * "Excluir" e a gravação automática (ADR 039 e 051).
 *
 * No fio elas vão como `destructiveHint: true`. A régua da OpenAI (§6.3) é `false` "only for
 * additive writes", lista "overwriting" e "cancellation" entre as destrutivas, e diz que poder
 * desfazer não basta. O `overwriteHint`, fora da spec, conta ao agente qual das duas é.
 */
export const OVERWRITING_TOOLS: Readonly<Record<string, string>> = {
  accept_nutrition_plan:
    "Replaces the nutrition plan in use and, when the plan says so, the user's daily goals.",
  accept_plan_offer:
    "Accepting an update replaces the exercises of the user's plan, and the coach is told.",
  adopt_group_plan: "With applyGoals, replaces the user's calorie and macro goals with the plan's.",
  answer_questionnaire:
    'A draft replaces the previous draft, and answers that were submitted can no longer be changed.',
  clear_agenda_interest: 'Cancels the "I\'m going" mark the user had on a community class.',
  complete_goal: 'Closes an open goal of the user by changing its status.',
  decline_plan_offer:
    'Refuses a workout plan the coach sent, replacing any earlier answer, and the coach is told.',
  finish_workout_session:
    'Closes an open workout; on one already closed, it replaces the end time, notes or feedback sent again.',
  join_group_challenge: 'Sending a nickname replaces the one the user had in the community.',
  log_habit: 'Replaces the value the habit had on that day; zero clears it.',
  reorder_plan_exercises: 'Replaces the order of the exercises in a workout plan.',
  reschedule_planned_session: 'Replaces the date of a planned workout.',
  set_exercise_favorite: 'Replaces the favorite mark of an exercise; false removes it.',
  set_food_favorite: 'Replaces the favorite mark of a food; false removes it.',
  set_nutrient_target: 'Replaces the target the user already had for that nutrient, if any.',
  set_nutrition_goals: "Replaces the user's daily calorie, protein, carbs and fat ranges.",
  submit_assessment_request:
    'Sends the measurements to the gym or coach and closes their request; it cannot be sent again.',
  swap_plan_item: 'Replaces a food of the nutrition plan for that day.',
  unblock_user: 'Removes a block the user had set on another person.',
  undo_plan_swap: 'Removes a food swap the user had made in the nutrition plan for that day.',
  update_custom_exercise: 'Replaces values of an exercise the user created.',
  update_custom_food: 'Replaces values of a food the user created.',
  update_goal: 'Replaces values of a goal the user already had.',
  update_habit: 'Replaces values of a habit the user already had.',
  update_me: "Replaces values of the user's profile.",
  update_meal: 'Replaces values of a meal the user already had.',
  update_meal_item: 'Replaces values of a meal item the user already had.',
  update_notification_settings: "Replaces the user's notification preferences.",
  update_plan_exercise: 'Replaces values of a plan exercise the user already had.',
  update_reminder: 'Replaces values of a reminder the user already had.',
  update_set: 'Replaces the reps, load or other values of a logged set.',
  update_step_log: 'Replaces values of a step log the user already had.',
  update_timezone: "Replaces the time zone of the user's account.",
  update_water_log: 'Replaces values of a water log the user already had.',
  update_weight_log: 'Replaces values of a weight log the user already had.',
  update_workout_plan: 'Replaces values of a workout plan the user already had.',
  update_workout_session: 'Replaces values of a workout session the user already had.',
  vote_group_poll: "Voting again replaces the user's earlier vote, and a vote cannot be withdrawn.",
};

const overwrites = (name: string) => Object.prototype.hasOwnProperty.call(OVERWRITING_TOOLS, name);

/**
 * As anotações como o `tools/list` as serve: as da classe, o `title`, o `openWorldHint` e, no que
 * sobrescreve, o `destructiveHint: true` com o `overwriteHint`.
 */
export function wireAnnotations(
  tool: Pick<McpToolDef, 'name' | 'title' | 'annotations'>,
): McpToolDef['annotations'] & { title: string; openWorldHint: boolean; overwriteHint?: true } {
  return {
    title: tool.title,
    ...tool.annotations,
    ...(overwrites(tool.name) ? { destructiveHint: true, overwriteHint: true as const } : {}),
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
      OVERWRITING_TOOLS[tool.name] ??
      `Permanently deletes one ${tool.name.replace(/^delete_/, '').replace(/_/g, ' ')} the user owns; it cannot be restored.`;
  } else {
    destructive = lida ? DESTRUCTIVE_FALSE_READ : DESTRUCTIVE_FALSE_WRITE;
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
