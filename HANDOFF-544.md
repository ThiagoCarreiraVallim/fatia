# HANDOFF #544 — web: ditado com estados, Hoje sem topos vazios, Sair sem corrida

- Branch: `fix/544-web-ditado-hoje-sair` (worktree t3-69f2b7a0)
- Portas: API 4544, web 3544. Banco: `fatia_t544` (apagar no fim: `DROP DATABASE fatia_t544`).
- Referência: app #519 (80dbd17f, `apps/mobile/src/chat/dictation-machine.ts`, `dictation-bar.tsx`) e #515 (f4f621ab).
- Prints: `~/.cache/fatia-vis/544/`

## Checklist

- [x] Ditado: máquina de estados na web (idle/starting/recording/transcribing) + testes vermelhos
- [x] Ditado: barra gravando (ponto, tempo, onda, Cancelar, Parar) e transcrevendo (spinner) no lugar do campo
- [x] Ditado: erro com botão de fechar; trava de toque duplo
- [x] Menu da IA usa o mesmo hook
- [ ] Hoje: verificar topos vazios na web
- [x] Sair: verificado, não se aplica (sem cofre de sessão no cliente; saída é navegação ao handler do servidor)
- [ ] Prints app | web (390/1440, escuro/claro)
- [ ] REDESIGN_PROGRESS, rebase, gitleaks, PR, CI

## Estado

- Ditado implementado e verde (red em ~/.cache/fatia-vis/544/red-dictation.txt). API 4544 e web 3544 rodando (PIDs em /tmp/544-*.pid). Próximo: Hoje e prints.
