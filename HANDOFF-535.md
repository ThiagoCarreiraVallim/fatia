# HANDOFF #535: editores e estados abertos do painel

- Branch local `t3/fix-editor-plano-estados-painel`.
- Portas: API 4535 (`/tmp/535-api.pid`), web 3535 (`/tmp/535-web.pid`). Banco `fatia_t535`.
- Ferramentas (fora do git): `.taste-skill/` copiada da #520 (shoot-panel com porta 3535 e saída em `~/.cache/fatia-vis/535/`).
- Não mexer em `org-shell.tsx` / `<aside>` (#532).

## Checklist

- [ ] ambiente (deps, banco, seed, API, web, login)
- [ ] pranchas Pn-09, Pn-09b, Pn-24 renderizadas
- [ ] prints "antes" do editor de plano
- [ ] fix editor treino (fieldset, grade Dados do plano, rótulos)
- [ ] fix editor dieta
- [ ] demais estados
- [ ] lint/typecheck/vitest web
- [ ] PR + CI verde

## Estado atual

Começando.
