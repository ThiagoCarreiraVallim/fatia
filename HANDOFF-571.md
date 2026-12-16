# HANDOFF #571 — política cita o ChatGPT e os prazos; aviso de saúde na /connect

- Branch: `fix/571-privacy-chatgpt-retencao` (de origin/main 78d75751)
- Worktree: /home/thiago/.t3/worktrees/fatia/t3-6073b250-d7b7eefc8a1bd964
- Banco: não precisa (só web, testes vitest)
- Portas: web de print em 3571 (se subir)

## Decisões
- Aviso de saúde só na `/connect`, logo abaixo do formulário (perto de Entrar e do Google),
  num bloco `bg-card`. Não vai na `/forgot-password?authorize=` nem em outra tela.
- Site (`apps/site`): não tem cópia da política; tem dois textos que dizem "o Fatia não tem chave de
  API de IA" (falso desde a IA hospedada): `docs-content.ts` (privacyBody) e `claude-connect.astro`.
  Ajustados para ficar coerentes.
- Prazos: só os que estão em `docs/DATA_RETENTION.md`; lacunas vão no relatório.

## Checklist
- [ ] testes vermelhos da /privacy (ChatGPT/OpenAI, MCP, prazos, categorias, data)
- [ ] testes vermelhos da /connect (aviso antes de autorizar, link /privacy)
- [ ] implementar /privacy
- [ ] implementar /connect
- [ ] site coerente
- [ ] lint, typecheck, testes web e site
- [ ] prints /connect 390 e 1440, claro e escuro, em ~/.cache/fatia-vis/571/
- [ ] PR

## Estado
Começando os testes.
