# HANDOFF #526 + #527

- Branch: `fix/526-contraste-aviso-pwa` (de origin/main f207fbd5)
- Portas: API 4526, web 3526. Banco: `fatia_t526`.
- PIDs: /tmp/526-api.pid, /tmp/526-web.pid
- Prints: ~/.cache/fatia-vis/526/

## #526 contraste

Fonte dos tokens: `packages/design/src/tokens.ts`. Os três CSS (web, app, site) são gerados com
`pnpm --filter @fatia/design css` e conferidos por `css-parity.test.ts`. Mudar o token lá e
regenerar corrige web (3 blocos claros: data-theme, mídia, impressão), app e site juntos.

Pares reais: `text-primary` (= `--primary-text`) sobre `bg-primary-soft` (16%), `bg-primary/10`,
`/15`, `/20`, sobre `background` (#f4f5f2) ou `card` (#fff). Web, app (`bg-primary/15`) e site
(`claude-connect.astro`, `bg-primary/10`) usam o mesmo par.

Razões com #1a7f00 (claro): verde 10% no fundo 4,41; 15% 4,31; 16% 4,26; 20% 4,18. No cartão 4,50 a 4,80.

Decisão: `primary-text` claro #1a7f00 → #187700 (HSL 107.7 100% 23.4%, só a luminosidade cai 1,5 ponto).
Com ele: fundo 4,90 / 4,78 / 4,72 / 4,64; cartão 5,32 / 5,15 / 5,12 / 5,00; sobre `muted` puro 4,89.
`ring`, `ok`, `carbs` continuam #1a7f00 (texto sobre fundo/cartão, já passam 4,7).

### Vermelho (antes da correção)

`pnpm --filter @fatia/design exec vitest run src/__tests__/tokens-contrast.test.ts`

```
× selos e chips no tema light > --primary-text sobre o verde a 0.1 em --background passa 4,5:1
  AssertionError: expected 4.412631790313967 to be greater than or equal to 4.5
× ... a 0.15 em --background: expected 4.306894039815323
× ... a 0.16 em --background: expected 4.255887471322627
× ... a 0.2 em --background:  expected 4.178605046824086
Tests 4 failed | 113 passed (117)
```

## #527 aviso de instalação

`apps/web/src/components/pwa-install-prompt.tsx`, montado só em `apps/web/src/app/(app)/layout.tsx`.
Hoje: `fixed bottom-20 z-[60]`, sem reservar espaço.

## Checklist

- [x] teste de contraste vermelho
- [ ] token corrigido e CSS regenerados
- [ ] testes do app ajustados
- [ ] #527 teste vermelho
- [ ] #527 implementado
- [ ] prints antes/depois 390/1440 claro/escuro
- [ ] taste skill: covered e contrast zerados
- [ ] lint/typecheck/testes
- [ ] REDESIGN_PROGRESS
- [ ] PR + CI verde
- [ ] derrubar API/web e DROP DATABASE fatia_t526
