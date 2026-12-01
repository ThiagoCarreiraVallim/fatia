/** Chaves da avaliação no painel (#383). Sob o grupo, para sair junto ao trocar de comunidade. */
export const assessmentOrgKeys = {
  requests: (groupId: string, membershipId?: string) =>
    ['community', 'org', groupId, 'assessments', 'requests', membershipId ?? 'all'] as const,
  student: (groupId: string, membershipId: string) =>
    ['community', 'org', groupId, 'assessments', 'student', membershipId] as const,
  compare: (groupId: string, membershipId: string, a: string, b: string) =>
    ['community', 'org', groupId, 'assessments', 'compare', membershipId, a, b] as const,
};
