# Fatia

Fatia is a nutrition and training app. This connector lets Claude read and update your own Fatia
account: meals, foods, workouts, sets, weight, water, steps, habits, goals and reminders, and the
gyms or communities you belong to. The app is in Brazilian Portuguese; Claude can talk to it in any
language.

- **Add to Claude:** <https://claude.ai/plugins/id/plugin_01NA6cH9HCresuZD4Vv7Yq98> (one click, from the
  connector directory)
- **Server:** `https://api.fat.ia.br/mcp` (remote MCP, OAuth sign-in; paste it as a custom connector
  if you prefer adding it by hand)
- **You need:** a Fatia account (free) at <https://app.fat.ia.br>. Nothing to install.
- **Docs:** <https://fat.ia.br/docs/en/>
- **Privacy policy:** <https://app.fat.ia.br/privacy> · **Terms:** <https://app.fat.ia.br/terms>

## What it can do

- **Read:** your day, meals and nutrients, the food database, workout plans and sessions, weight
  and body measurements, habits, goals, reminders, achievements and your communities.
- **Log and edit your own records:** meals and food items, workouts and sets, weight, water,
  steps, habits, goals, reminders, custom foods and exercises.

Every tool is annotated: reading tools are marked read-only; every tool that deletes, or takes away
someone's access, is marked destructive, so Claude asks before running it; and every tool that
publishes, sends or shows your data to other people is marked open-world. The actions below go
further than editing your own records, so they are listed one by one.

## Actions that delete

These remove data from your account for good:

- `delete_my_account`: deletes your Fatia account and all its data.
- `delete_meal`, `delete_meal_item`, `delete_meal_photo`, `delete_meal_template`: a meal, an
  item of a meal, the photo of a meal, or a saved meal.
- `delete_custom_food`, `delete_food_portion`, `delete_nutrient_target`: a food you created, a
  household measure, or a nutrient target.
- `delete_workout_plan`, `delete_workout_session`, `delete_set`, `remove_exercise_from_plan`,
  `delete_custom_exercise`, `delete_training_block`: a workout plan, a workout, a set, an exercise
  in a plan, an exercise you created, or a training block.
- `delete_weight_log`, `delete_water_log`, `delete_step_log`: a weight, water or steps entry.
- `delete_goal`, `delete_habit`, `delete_reminder`: a goal, a habit or a reminder.
- `forget_memory`: a note the Fatia assistant saved about you.
- `leave_group`: takes you out of a gym or community (see also "change access").
- `revoke_data_sharing`, `grant_data_sharing`, `set_group_sharing` and `block_user` are also marked
  destructive, because they replace or take away other people's access (see "change access").

## Actions that send or publish to other people

These are seen by other members or by the staff of a community you belong to. All of them are
marked open-world, except `clear_agenda_interest`, which only removes your mark and notifies no one:

- `create_group_post`: publishes a post on a community wall.
- `comment_on_group_post`: publishes a comment on a community post.
- `vote_group_poll`: casts your vote in a community poll.
- `join_group_challenge`: enters you in a community challenge; your progress shows on its
  leaderboard.
- `set_agenda_interest` / `clear_agenda_interest`: marks or unmarks "I'm going" on a class or
  event of a community, visible to its staff.
- `answer_questionnaire`: sends your answers to a questionnaire from your gym or coach (with
  `submit: true`; otherwise it only saves a draft).
- `submit_assessment_request`: sends a body assessment your gym or coach asked for.
- `accept_plan_offer` / `decline_plan_offer`: tells your coach you accepted or declined the workout
  plan they offered.

`export_my_data` creates a private download link to all your data, valid for 24 hours. The link is
returned only to you, but it opens without signing in, so it is marked open-world.

## Actions that change who can access your data

- `grant_data_sharing`: sets which parts of your data one professional in a community can read. It
  replaces that professional's previous list, and an empty list takes their access away
  (open-world and destructive).
- `revoke_data_sharing`: takes one professional's access back (destructive).
- `set_group_sharing`: sets what the staff of a community can see about you. It replaces the
  previous permissions, and an empty list takes everyone's access away (open-world and
  destructive).
- `join_group`, `accept_group_invite`: joins a gym or community (some need the owner's approval).
  Its staff then sees what you share with it (open-world).
- `leave_group`: leaves a community; its staff stops seeing your data (destructive).
- `block_user` / `unblock_user`: blocks another person in the communities (destructive), or lets
  them see your posts again (open-world).

## Payments

The connector cannot pay, buy, subscribe or change a plan. Fatia PRO is bought outside the
connector, in the Fatia app or website.

## Your data

Fatia stores health data (food, weight, body measurements, workouts). How it is used and kept is in
the [privacy policy](https://app.fat.ia.br/privacy).

## Support

<https://fat.ia.br/docs/en/> · issues: <https://github.com/ThiagoCarreiraVallim/fatia/issues>
