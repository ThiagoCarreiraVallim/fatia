# HANDOFF da revisão do PR #529 (#524), 2026-12-09

Revisão adversarial feita (Kiro). Relatório e testes: ~/.cache/fatia-review/529/ (tests.patch, dst-property-sim.ts).

## Achados

1. BLOQUEIA: o teto de avatar apaga a linha da pendente com a URL de envio ainda válida (10 min); o PUT posterior vira objeto órfão para sempre.
2. DEVERIA: `instantsOf` com ±12 h erra em Chatham/Auckland (fuso +12:45/+13).
3. NIT: pedidos simultâneos furam o teto.

## Feito neste wip

- tests.patch do revisor aplicado (4 testes vermelhos no código do PR + 2 verdes).
- reminder-rules.ts: janela ±36 h (corrige o achado 2).

## Falta

- media.service.ts `requestUpload`/`trimUnusedAvatars`: numa transação com
  `pg_advisory_xact_lock(hashtext('avatar:'+userId))`, listar as soltas (desc). O excesso é `slice(MAX-1)`.
  Se alguma do excesso tiver createdAt > now - (UPLOAD_URL_TTL_SEC + 5 min), responde 429
  ("Há fotos sendo enviadas. Tente de novo em alguns minutos."). Senão, apaga o excesso
  (primeiro no bucket, depois as linhas) e cria a linha nova, tudo na mesma transação.
  Subir USER_AVATAR_UNUSED_MAX para 5 (o 429 fica raro para quem tenta de novo).
- Ajustar os testes: o "#524 teto" precisa envelhecer o createdAt antes de passar do teto.
  O "órfão" e o "simultâneos" devem esperar 429 no excedente (allSettled).
- Rodar a API com jest --maxWorkers=2 (flock /tmp/fatia-heavy.lock) num banco descartável. Depois push, CI verde e squash-merge.
