# HANDOFF #536: uma linha de botões só (ações da página na barra do topo)

Retomada (2º agente) depois do OOM do primeiro, que deixou o commit ed13b8e5.

- Branch remota `fix/536-acoes-barra-topo` (local: `t3/acoes-pagina-barra-topo-uma-linha`, rastreando a remota).
- Worktree: `/home/thiago/.t3/worktrees/fatia/t3-b3189548-93a48fc6bf6f787d`.
- Portas: API 4637 (`/tmp/536b-api.pid`), web 3637 (`/tmp/536b-web.pid`). Banco `fatia_t536b` (clonado de `fatia_t536`).
- No fim: `DROP DATABASE fatia_t536b` e `DROP DATABASE fatia_t536` (nomes exatos).
- Prints: `~/.cache/fatia-vis/536/`. Ferramentas (fora do git): `.taste-skill/` (porta 3637), `batch.sh <fase> [páginas]`.
- Mapa de ações por prancha: `python3 /tmp/536-heads.py` (lê o `<header class="sh-head">` de cada `Pn-*`).

## Decisões

- `PanelActions` (portal para o header do painel no md+; no celular, `mobile` vai para o topo do app, ou a linha fica na página).
- "Comunicado" e "Novo plano" só na Visão geral (Pn-01).
- Pn-09: "Enviar para…" no editor de treino (o mesmo `SendPlanForm` do alimentar).
- Fora (não existe o recurso/dado): Pn-05 WhatsApp e "Pedir avaliação" da ficha; Pn-24 "Gerar com IA".
- Pn-26: a página de comunicados também tem "Novo comunicado" (a web junta comunicados e enquetes).

## Checklist

- [x] Testes do shell (org-shell-actions) e de página real (org-shell-page-actions), vermelho na main provado (`~/.cache/fatia-vis/536/red-main-page-actions.txt`)
- [x] Área de ações no header do shell (portal)
- [x] Páginas migradas (revisado contra o mapa)
- [x] Pn-09 "Enviar para…" (teste vermelho → verde)
- [ ] Pn-08 `hx`: Nova dica / Novo plano alimentar somem com o painel lateral aberto
- [ ] Celular 390: Conteúdo quebra em duas linhas (3 botões)
- [ ] Prints 1440/1024/390 escuro/claro (fase `final`)
- [ ] Testes web, lint, typecheck
- [ ] REDESIGN_PROGRESS
- [ ] PR, CI verde

## Estado

Ambiente subindo; próximo: corrigir Pn-08 hx e o 390 do Conteúdo, depois a passada visual.
