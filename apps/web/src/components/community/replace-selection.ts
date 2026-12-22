/** A troca de filtro muda a entrada atual, sem acrescentar passos ao Voltar. */
export function replaceSelection(key: 'filter' | 'date' | 'modality', value: string | null) {
  const url = new URL(window.location.href);
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  window.history.replaceState(null, '', url);
}
