# HANDOFF #532: menu lateral do painel com topo e rodapé fixos, acordeão e rolagem discreta

- Branch local `t3/painel-menu-acordeao-rolagem`; push para `origin fix/532-menu-painel`.
- Portas: API 4532 (`/tmp/532-api.pid`), web 3532 (`/tmp/532-web.pid`). Banco `fatia_t532`.
- Prints: `~/.cache/fatia-vis/532/{board,antes,depois}/`.
- Scripts de print (fora do git): `.taste-skill/` copiados da #520.

## Decisões

- Prancha Pn-01: itens 30 px, grupos com várias abertas (sem acordeão). O acordeão vem da issue.
- Preferência: `openGroup` (um grupo ou nenhum) no lugar de `closedGroups`. Preferência antiga
  (`closedGroups`) migra para o primeiro grupo que estava aberto; valor inválido volta ao padrão.
- Ao navegar, o grupo da seção ativa abre e fecha os outros. Clicar no grupo aberto o fecha.
- Barra de rolagem escondida (`scrollbar-width:none`, como o `.sh-body` da prancha), com degradê em
  cima e embaixo só quando há mais conteúdo naquela direção.

## Checklist

- [ ] Testes vermelhos (Vitest web)
- [ ] Implementação
- [ ] Prints antes
- [ ] Prints depois (1440×900, 1280×800, 1024×768, escuro/claro, aberto/recolhido) + checks
- [ ] lint, typecheck, vitest web
- [ ] REDESIGN_PROGRESS
- [ ] PR + CI verde
- [ ] Derrubar API, web e banco

## Estado

Início: lendo código e prancha.
