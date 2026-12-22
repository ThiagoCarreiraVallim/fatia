interface LoadedConversation {
  isNew: boolean;
  agentName: string | null;
  title: string | null;
}

export function conversationHeading(
  id: string | undefined,
  cached: readonly unknown[],
  loaded: LoadedConversation | null,
): string {
  if (loaded)
    return loaded.agentName ?? loaded.title ?? (loaded.isNew ? 'Nova conversa' : 'Conversa');
  // A lista, a busca e o contador de pendências dividem a mesma raiz de cache.
  if (id) {
    for (const list of cached) {
      if (!Array.isArray(list)) continue;
      const match = list.find((row) => row?.id === id);
      if (typeof match?.title === 'string') return match.title;
    }
  }
  return 'Conversa';
}
