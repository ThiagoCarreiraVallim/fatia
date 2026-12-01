# HANDOFF #415 — Site: home, academias, personais, criadores, planos, ajuda e 404

- Branch: `redesign/415-site` (worktree t3-4856803a).
- Portas: API 3115, site 3215. Banco: `fatia_t415` (só para o teste de ponta a ponta do formulário).
- Briefs: `~/.cache/fatia-briefs/kiro-redesign.md`, `kiro-taste.md` (a skill manda mais que a prancha, decisão do usuário 2026-11-30).
- Skill: `~/.cache/taste-skill-src/repo/skills/taste-skill/` (não editar). Trabalho em `apps/site/.taste-skill/` (ignorado).
- Pranchas `Site-*` NÃO estão na cópia local do canvas (só listadas em `canvas.json`). Conteúdo tirado do texto da issue.

## Decisões

- site-kind `software`, page-type `software`. Paleta pela `start.mjs brand` com as cores da marca (escuro e claro, o claro numa media query). Tipo dealt: `schibsted` (Schibsted Grotesk, self-hosted pelo @fontsource, sem Google Fonts por privacidade).
- Deal do site: nav-cards, footer-dark, buttons tonal, logo = ícone do app (substitui o mark).
- Heróis: home split, academias triptych, personais collage, criadores centred, planos split, ajuda triptych, 404 collage.
- Momentos: home letters-assemble + line-carries-colour; academias word-highlight + pinned-chapters; personais pinned-chapters; criadores iris-opens; planos letters-assemble; ajuda marquee-row; 404 nenhum (waiver).
- Close/rhythm por página: home close-type/surface-pairs; academias close-type/space; personais close-word/dark-band; criadores close-type/dark-band; planos close-word/dark-band; ajuda close-word/space; 404 close-type.
- Kit copiado sem mudança em `apps/site/public/assets/` (fora do prettier e do eslint).
- Sem aviso de cookies: o site não grava cookie nem mede nada.
- Formulário de demo: `POST /api/public/demo-requests` (multipart do system.js), tabela `DemoRequest`, e-mail para `DEMO_REQUEST_EMAIL_TO` e webhook `DEMO_REQUEST_WEBHOOK_URL`; CORS só nessa rota para a origem do site.

## Checklist

- [ ] kit + layout Site.astro + Header/Footer documentados
- [ ] libs testadas (preços, calculadora, busca da ajuda) — vermelho antes
- [ ] 7 páginas
- [ ] API demo-requests (teste vermelho antes) + migration + env
- [ ] SEO: sitemap, robots, OG, JSON-LD
- [ ] checagens da skill em ~/.cache/fatia-vis/415/taste/
- [ ] passada visual 1440/1024/768/390/320, escuro e claro
- [ ] REDESIGN_PROGRESS (etapa 12) com divergências
- [ ] PR + CI verde; apagar este arquivo no último commit

## Estado

- Kit copiado, deps (schibsted, vitest) instaladas. Próximo: libs + testes.

- Memória (3b): vitest/jest com --maxWorkers=2; build, tsc, suíte inteira e Chrome da skill dentro de flock /tmp/fatia-heavy.lock, um de cada vez.

## Pausa (2026-11-30)
O Kiro atingiu o limite mensal de uso e o agente parou no meio. O orquestrador fez um commit wip do que estava na árvore (pode estar incompleto ou com teste vermelho). Retome lendo este HANDOFF, git log e git diff do último commit; as regras de memória da seção 3b de ~/.cache/fatia-briefs/kiro-redesign.md valem.
