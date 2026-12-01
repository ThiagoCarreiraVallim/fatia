# HANDOFF #415 · site fiel ao canvas

- Branch `redesign/415-site-canvas`. Site dev na 3315 (PID em /tmp/415-site.pid). API 3115 só para o formulário; banco `fatia_t415b` só se testar o formulário.
- Ferramentas em `~/.cache/fatia-vis/415/`: `shoot.mjs` (prancha/site, dobras, VIDEO=1), `convert.py` + `build_*.py` (geram as páginas a partir das pranchas), `scope_css.py`, `extract-chrome.mjs`, `sbs-all.sh`.
- Decisões: miolo = marcação e folha das pranchas (`board.css`, presa a `.w`); header e rodapé da versão anterior (`chrome.css`, presos a `.kc`); rodapé sem o fechamento, com entrada ao rolar própria; rota /criadores (a da prancha).
- Checklist: [x] páginas [x] prints 1440/390 [ ] vídeos prancha × site [ ] lint/typecheck/build/test [ ] docs [ ] PR
