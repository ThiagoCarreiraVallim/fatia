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
