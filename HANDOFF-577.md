# HANDOFF #577 — link do plugin oficial do Claude

Branch: fix/577-plugin-link-claude (worktree t3-da3bbbd3). Sem banco, sem API.

Decisões
- URL: site em `apps/site/src/lib/site.ts` (`claudePluginUrl`); web e app em `@fatia/api-client` (`CLAUDE_PLUGIN_URL` + `directInstall(provider)`), compartilhado.
- Tela Conectar sua IA: no Claude, botão "Adicionar ao Claude" acima; "Ou adicione à mão:" e os passos de antes embaixo. ChatGPT/outro: igual.
- Site /claude-connect: passos 2 e 3 viram um passo "Adicione o Fatia ao Claude" com botão; manual em texto menor.

Checklist
- [x] testes vermelhos (api-client, web, site)
- [ ] implementar api-client, web, mobile, site
- [ ] tutorial, connector/README, docs/MCP.md, README
- [ ] prints em ~/.cache/fatia-vis/plugin-link/
- [ ] lint/typecheck/test, PR
