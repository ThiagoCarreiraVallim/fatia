# Anotações das tools para o diretório do ChatGPT

> **Gerado** por `apps/api/src/mcp/__tests__/tool-catalog.spec.ts` (#568). Não edite à mão:
> mude a tool ou `apps/api/src/mcp/tool-hints.ts` e rode o spec com `GRAVAR_HINTS=1`.

As 181 tools que o `tools/list` serve, com os três hints que a OpenAI exige e a
justificativa de cada valor, em inglês, para o formulário de envio. O critério está em
`tool-hints.ts` e no [checklist do ChatGPT](./CHATGPT_SUBMISSION_CHECKLIST.md).

- `readOnlyHint: true` (82): as de leitura.
- `destructiveHint: true` (26): `block_user`, `delete_custom_exercise`, `delete_custom_food`, `delete_food_portion`, `delete_goal`, `delete_habit`, `delete_meal`, `delete_meal_item`, `delete_meal_photo`, `delete_meal_template`, `delete_my_account`, `delete_nutrient_target`, `delete_reminder`, `delete_set`, `delete_step_log`, `delete_training_block`, `delete_water_log`, `delete_weight_log`, `delete_workout_plan`, `delete_workout_session`, `forget_memory`, `grant_data_sharing`, `leave_group`, `remove_exercise_from_plan`, `revoke_data_sharing`, `set_group_sharing`.
- `openWorldHint: true` (15): `accept_group_invite`, `accept_plan_offer`, `answer_questionnaire`, `comment_on_group_post`, `create_group_post`, `decline_plan_offer`, `export_my_data`, `grant_data_sharing`, `join_group`, `join_group_challenge`, `set_agenda_interest`, `set_group_sharing`, `submit_assessment_request`, `unblock_user`, `vote_group_poll`.

## `accept_group_invite`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Joins a community through an invite; its staff then sees what the user chose to share.

## `accept_nutrition_plan`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `accept_plan_offer`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: true`: Tells the coach that the user accepted the workout plan they sent.

## `add_exercise_to_plan`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `add_meal_item`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `adopt_group_plan`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Copies a ready-made plan of a community into the user's own account; nothing is sent back to the community.

## `answer_questionnaire`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: With submit, sends the user's answers to the gym or coach that asked for them.

## `block_user`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Revokes another person's access to what the user publishes in the communities (and hides theirs); it lasts until unblock_user.
- `openWorldHint: false`: Hides the user and another person from each other in the communities, without notifying anyone.

## `clear_agenda_interest`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Removes the user's "I'm going" mark from a community class; nobody is notified and nothing is published.

## `clone_exercise`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `comment_on_group_post`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Publishes a comment on a community post; the other members of the community read it.

## `compare_assessments`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `complete_goal`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `copy_day`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `copy_meal`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `create_custom_exercise`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `create_custom_food`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `create_food_portion`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `create_goal`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `create_group_post`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Publishes a post on the wall of a community the user belongs to; its other members read it.

## `create_habit`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `create_reminder`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `create_training_block`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `create_workout_plan`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `decline_plan_offer`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Tells the coach that the user declined the workout plan they sent.

## `delete_custom_exercise`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one custom exercise the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_custom_food`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one custom food the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_food_portion`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one food portion the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_goal`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one goal the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_habit`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one habit the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_meal`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one meal the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_meal_item`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one meal item the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_meal_photo`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one meal photo the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_meal_template`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one meal template the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_my_account`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Deletes the user's Fatia account and all of its data; it cannot be restored.
- `openWorldHint: false`: Deletes the user's own account; nothing is published or sent.

## `delete_nutrient_target`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one nutrient target the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_reminder`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one reminder the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_set`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one set the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_step_log`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one step log the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_training_block`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one training block the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_water_log`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one water log the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_weight_log`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one weight log the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_workout_plan`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one workout plan the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `delete_workout_session`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Permanently deletes one workout session the user owns; it cannot be restored.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `explain_form`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `export_my_data`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Creates a link to a file with all of the user's data that opens without signing in, for 24 hours.

## `finish_workout_session`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `forget_memory`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Deletes a note the Fatia assistant saved about the user; it cannot be restored, only told again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `get_active_workout_session`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_assessment`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_cardio_progress`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_challenge_leaderboard`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_consistency`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_exercise_details`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_food`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_goal`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_group_invite`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_group_poll`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_last_set_for_exercise`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_load_prescription`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_me`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_meal`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_my_challenge_progress`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_notification_settings`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_nutrient_summary`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_nutrition_goals`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_nutrition_history`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_nutrition_plan`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_nutrition_summary`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_personal_record`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_questionnaire`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_steps_for_date`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_steps_history`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_steps_progress`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_streak`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_strength_progress`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_student_progress`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_today_summary`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_training_block`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_volume_progress`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_water_for_date`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_water_history`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_water_progress`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_week_summary`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_weekly_muscle_summary`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_weight_progress`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_workout_plan`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `get_workout_session`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `grant_data_sharing`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Replaces the whole list of data categories a professional can read; sending an empty list revokes their access.
- `openWorldHint: true`: Lets one professional of a community read chosen parts of the user's health data.

## `join_group`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Asks to join a gym or community; its owner may review the request, and its staff then sees what the user chose to share.

## `join_group_challenge`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Enters the user in a community challenge; the other participants see the user's nickname and score on the leaderboard.

## `leave_group`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Leaves a community and at once revokes every access its professionals had to the user's data; coming back needs a new request and new consent.
- `openWorldHint: false`: Takes the user out of a community and cuts its access to their data; nothing is published or sent.

## `list_achievements`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_assessment_requests`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_assessments`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_blocked_users`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_custom_foods`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_data_access_log`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_data_sharing`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_exercises_by_muscle`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_food_groups`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_goals`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_group_agenda`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_group_benefits`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_group_challenges`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_group_exercise_guides`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_group_plans`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_group_posts`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_group_tips`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_gym_visits`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_habits`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_inbox`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_meal_templates`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_meals`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_memories`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_my_foods`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_my_groups`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_my_students`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_nutrient_targets`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_pending_questionnaires`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_personal_records`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_plan_offers`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_planned_sessions`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_reminders`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_step_logs`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_water_logs`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_weight_logs`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_workout_plans`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `list_workout_sessions`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `log_assessment`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Records a body assessment the user made on their own, in their own account; it is not sent to anyone.

## `log_circuit_result`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `log_habit`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `log_meal`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `log_meal_template`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `log_plan_meal`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `log_set`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `log_steps`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `log_water`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `log_weight`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `mark_inbox_read`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `refresh_achievements`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `register_agenda_session`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Records a community class the user attended as a workout in the user's own log; nothing is published.

## `remove_exercise_from_plan`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Removes an exercise from a workout plan, and its sets and reps setup in that plan is lost.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `reorder_plan_exercises`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `reschedule_planned_session`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `revoke_data_sharing`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Revokes a professional's access to the user's data, from their next request on.
- `openWorldHint: false`: Takes back a professional's access to the user's data; it only narrows who can see the data.

## `save_meal_template`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `save_memory`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `save_session_as_plan`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `search_exercise`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `search_food`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `set_agenda_interest`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Marks "I'm going" on a class or event of a community; the community staff sees it.

## `set_exercise_favorite`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `set_food_favorite`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `set_group_sharing`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: true`: Replaces the permissions of a community's staff with the list sent; an empty list revokes everyone's access.
- `openWorldHint: true`: Sets which parts of the user's health data the staff of a community can see.

## `set_nutrient_target`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `set_nutrition_goals`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `start_workout_session`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `submit_assessment_request`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Sends a body assessment to the gym or coach that requested it.

## `suggest_nutrition_goals`

- `readOnlyHint: true`: Only looks up and returns data inside Fatia (the user's own records, the private communities they belong to and what members shared with them as staff, or Fatia's food and exercise catalogs); it creates, changes and sends nothing.
- `destructiveHint: false`: Read-only: it changes nothing.
- `openWorldHint: false`: Reads only inside Fatia: the user's account, the private communities they belong to and Fatia's own catalogs. It does not reach the public internet or anyone outside Fatia.

## `swap_plan_item`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `unblock_user`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Lets a person the user had blocked see the user's community posts again.

## `undo_plan_swap`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_custom_exercise`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_custom_food`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_goal`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_habit`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_me`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_meal`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_meal_item`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_notification_settings`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_plan_exercise`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_reminder`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_set`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_step_log`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_timezone`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_water_log`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_weight_log`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_workout_plan`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `update_workout_session`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Edits values the user set before, on a record that stays in the account; it deletes no record and revokes no access, and the user can set the value again.
- `openWorldHint: false`: Changes only the user's own Fatia account; nothing is published or sent to other people.

## `vote_group_poll`

- `readOnlyHint: false`: Creates, changes or removes data in Fatia when called, so it is not read-only.
- `destructiveHint: false`: Adds or records data; it deletes no record and revokes no access.
- `openWorldHint: true`: Submits the user's vote to a poll of a community; the result is shown to its members.
