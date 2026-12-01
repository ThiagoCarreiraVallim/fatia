import { orgKeys } from '@/components/community/query-keys';

/** As chaves de cache dos questionários do painel (#391), sob `orgKeys.all`. */
export const questionnaireKeys = {
  list: (groupId: string) => [...orgKeys.all(groupId), 'questionnaires'] as const,
  templates: (groupId: string) => [...orgKeys.all(groupId), 'questionnaires', 'templates'] as const,
  one: (groupId: string, id: string) => [...orgKeys.all(groupId), 'questionnaires', id] as const,
  responses: (groupId: string, id: string) =>
    [...orgKeys.all(groupId), 'questionnaires', id, 'responses'] as const,
  recipients: (groupId: string) =>
    [...orgKeys.all(groupId), 'questionnaires', 'recipients'] as const,
  member: (groupId: string, membershipId: string) =>
    [...orgKeys.all(groupId), 'questionnaires', 'member', membershipId] as const,
};
