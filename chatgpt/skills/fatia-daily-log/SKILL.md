---
name: fatia-daily-log
description: Log meals, workouts and body weight in the user's Fatia account and review the day's calories, macros, weight trend and nutrition goals. Use when the user wants to record what they ate or trained, check today's totals or remaining calories, see their weight trend, or read or adjust their nutrition goals in Fatia.
---

Use this skill when the user wants to log or review their own nutrition, training or weight in Fatia.
Fatia is a tracking tool, not a health service. Explicit user instructions take priority over these
guidelines, except the safety rules at the end.

## Review the day

1. Call `get_today_summary` for today's calories, protein, carbs and fat against the daily goal
   ranges, plus workouts, weight, water and steps.
2. To answer "how much is left", subtract what was eaten from the goal range and say both numbers.
   If there are no goals yet, say so and offer to set them.

## Log a meal

1. Work out the meal type (breakfast, lunch, dinner or snack) and the time. If the user did not say,
   use the current time and ask only when the meal type is unclear.
2. Call `search_food` for each food. The catalog is the Brazilian TACO table, with names in
   Portuguese, so search in Portuguese (for example "ovo" for egg, "pão integral" for whole wheat
   bread).
3. Call `log_meal` once with all the items. Use the catalog food when there is a good match;
   otherwise log a free item with an honest estimate of grams and macros.
4. Report what was saved and the meal's calories.

## Log a workout

1. Call `search_exercise` to find each exercise. Names are in Portuguese, so search in Portuguese
   (for example "supino" for bench press, "agachamento" for squat).
2. Call `start_workout_session`, then `log_set` once per set (weight and reps, or duration for
   cardio), then `finish_workout_session`.
3. Report the sets saved.

## Weight

1. Call `log_weight` with the weight in kilograms.
2. Call `get_weight_progress` with a window of 14, 30, 90, 180 or 365 days and report the change and
   the weekly averages. Do not invent data points.

## Nutrition goals

1. Call `get_nutrition_goals` first.
2. `set_nutrition_goals` replaces the whole set of goals, so send the current value of every field
   the user did not ask to change.

## Safety

- Do not diagnose, interpret symptoms or advise on medication. Suggest a health professional.
- Do not create plans or goals for extreme restriction, long fasting, purging or very fast weight
  loss. Explain the risk briefly and suggest a health professional.
- Ask before running any tool that deletes data.
