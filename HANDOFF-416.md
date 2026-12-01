# HANDOFF #416

- Branch `feat/416-pagina-publica-convite`; API 3116, web 3216, banco `fatia_t416` (URL em /tmp/416-dburl).
- Migration `20261130200000_community_page` (aditiva): `GroupMembership.publicProfile`, `GroupPageVisitDay`.

## Checklist

- [x] Pranchas renderizadas (~/.cache/fatia-vis/416/board, vídeo do Si-01)
- [x] API: vitrine, visitas, faixa da equipe, aparecer na página, estado do convite, slugs reservados (testes verdes)
- [ ] Web: `/[slug]` e `/c/[token]` com o shell do site
- [ ] nginx do site: slug e /c/ → app
- [ ] prints, checagens da skill, docs, PR

## Decisões

- Páginas na web (Next, precisa de SSR para OG e sessão); o site estático manda `/<slug>` e `/c/` para `app.` (302).
- Checklist: capa, descrição, pública, entrada aberta/aprovação, 1 plano ou desafio.
- Equipe só com `publicProfile` (liga na faixa da equipe).
- Visitas: beacon do navegador, dedupe em memória por hash de IP+UA+slug+dia (UTC).
- Esconder faixa: localStorage por usuário e grupo.
- Si-04 fica na #386.
