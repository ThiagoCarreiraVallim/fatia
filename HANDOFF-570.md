# HANDOFF #570: pacote ZIP do plugin do ChatGPT

- Branch: `feat/570-chatgpt-plugin-zip` (de origin/main 91f2ef4e)
- Banco: `fatia_t570` (descartável; migrado e com TACO + exercícios)
- API local: porta 3570 (só para rodar os casos)

## Formato (doc lida em 15/12/2026, cópia .md em scratchpad)

Formato "Agent Plugins" (portátil), raiz do ZIP:

- `plugin.json` com `$schema` https://agent-plugins.org/schemas/1.0.0/plugin.schema.json
  - raiz: `name` (≤64, ASCII letra/dígito/_/-), `version` (semver ≤64), `description` (≤1024 pelo
    erro `plugin_description_too_long`; a tabela diz 4000), `author{name≤120,email≤320,url≤2048}`,
    `homepage`, `repository`, `license`, `keywords` (≤25)
  - `extensions["com.openai"].interface`: `displayName` ≤30, `shortDescription` ≤30 (uma linha),
    `longDescription` ≤4000, `developerName` ≤80 (vem da identidade verificada), `category` (lista
    fixa; "Healthcare"), `capabilities` (≤20, ≤120 cada), `websiteURL`/`supportURL`/
    `privacyPolicyURL`/`termsOfServiceURL` (HTTPS ≤1024), `defaultPrompt` (≤3, ≤128, únicos, sem
    @menção), `brandColor` (#RRGGBB, contraste ≥2:1 com branco), `logo`/`composerIcon` (caminho
    `./`, PNG/JPEG/WebP/SVG, quadrado, 48–4096 px, ≤5 MiB)
  - `extensions["com.openai"].review`: `test_cases.positive` (exatamente 5: `description`, `prompt`,
    `tools_triggered` string, `expected_behavior`), `test_cases.negative` (exatamente 3:
    `description`, `prompt`), `demo_recording_url`, `commerce`, `commerce_description`
  - `extensions["com.openai"].publication`: `countries` (["BR"]), `release_notes`, `translations`
  - proibidos: `test_credentials`, `reviewer_instructions`
- `mcp.json` com `$schema` https://agent-plugins.org/schemas/1.0.0/mcp.schema.json, `mcpServers.<nome>`
  `{type:"streamable-http", url, extensions["com.openai"].auth{type:"oauth", authorizationUrl,
  tokenUrl, registrationUrl, client:{mode:"dcr"}}}`
- `skills/<nome>/SKILL.md` — **obrigatório**: `plugin_runtime_surface_missing` /
  `archive_plugin_files_missing` exigem ao menos uma skill válida (front matter `name`,
  `description` ≤1024, corpo não vazio; `plugin:skill` ≤64)
- `assets/` com o logo
- Sem hooks, sem `.app.json`.

## Decisões

- Logo: o build copia `apps/site/public/icons/icon-512.png` (512×512 PNG) para `assets/logo.png`;
  sem binário duplicado no git.
- URLs: site https://fat.ia.br, suporte https://fat.ia.br/ajuda/, privacidade
  https://app.fat.ia.br/privacy, termos https://app.fat.ia.br/terms (os de fat.ia.br redirecionam).
- OAuth: https://api.fat.ia.br/oauth/{authorize,token,register} (conferido no
  /.well-known/oauth-authorization-server de produção).

## Checklist

- [ ] testes vermelhos (pacote + instructions)
- [ ] chatgpt/plugin.json, mcp.json, skill, release notes
- [ ] instructions no McpServer
- [ ] build-zip.sh + README
- [ ] rodar os 8 casos na API local
- [ ] checklist A3
- [ ] lint/typecheck/testes, PR

## Estado

Início.
