# Plugin do Fatia para o ChatGPT

Pacote para o diretório de plugins da OpenAI ([platform.openai.com/plugins](https://platform.openai.com/plugins)),
no formato "Agent Plugins" da [doc de submissão](https://developers.openai.com/plugins/deploy/submission)
(lida em 15/12/2026). O pacote da Anthropic fica em [`../connector/`](../connector/). Os dois
apontam para o mesmo servidor, `https://api.fat.ia.br/mcp`.

| Arquivo                           | O que é                                                                                                                                       |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `plugin.json`                     | Identidade, textos da listagem (em inglês, com tradução `pt-BR`), URLs, starter prompts, os 5+3 casos de revisão, release notes e país (`BR`) |
| `mcp.json`                        | O servidor remoto e o OAuth: `authorize`, `token` e `register` do facade, modo `dcr`                                                          |
| `skills/fatia-daily-log/SKILL.md` | Skill obrigatória: sem ao menos uma skill, o upload falha com `plugin_runtime_surface_missing`                                                |
| `build-zip.sh`                    | Monta o ZIP                                                                                                                                   |

O logo não fica aqui: o build copia `apps/site/public/icons/icon-512.png` (logo) e `icon-192.png`
(ícone do composer) para `assets/` dentro do ZIP.

O spec `apps/api/src/mcp/__tests__/chatgpt-plugin-package.spec.ts` monta o ZIP e falha se um texto
passar do limite, se faltar campo, se os casos não forem 5+3, se aparecer `test_credentials` ou se
um caso citar tool que não existe no catálogo.

## Montar o ZIP

Na raiz do repositório:

```bash
bash chatgpt/build-zip.sh
# ou, com o vídeo já gravado:
DEMO_RECORDING_URL=https://... bash chatgpt/build-zip.sh
```

O ZIP sai em `chatgpt/fatia-chatgpt-plugin.zip`, que não vai para o git. Só precisa de `bash` e
`python3`. Sem `DEMO_RECORDING_URL`, o script avisa e monta sem o campo `demo_recording_url`. Nesse
caso, informe o link do vídeo no portal.

Para mudar texto, caso de teste ou release notes, edite `plugin.json` e suba o `version` antes de
reenviar. A OpenAI recusa um ZIP novo com a mesma versão (`plugin_version_unchanged`).

## Enviar no portal

Antes, confira o bloco E do [checklist](../docs/CHATGPT_SUBMISSION_CHECKLIST.md): organização,
identidade verificada, idade e países.

1. **Verificar o domínio.** Em [platform.openai.com/plugins](https://platform.openai.com/plugins), o
   portal mostra um token. Ponha esse token na env `OPENAI_APPS_CHALLENGE` de produção e faça o
   deploy. Confira que `https://api.fat.ia.br/.well-known/openai-apps-challenge` devolve só o token,
   em texto puro. Depois clique em **Verify Domain**.
2. **Subir o ZIP.** Clique em **Upload new or existing plugin**, escolha a **Developer identity**
   verificada e depois **Upload plugin** com o `fatia-chatgpt-plugin.zip`.
3. **Ver os achados do pacote.** Em **Metadata & Skills**, espere as checagens. A da skill pode levar
   até 2 horas. Se houver **Issues**, clique em **Copy issues**, corrija aqui, monte de novo e use
   **Upload plugin to fix issues**.
4. **Conectar e rodar o Scan Tools.** Em **MCPs**, escolha `fatia` e depois **Connect**. Confira a
   URL `https://api.fat.ia.br/mcp` e o OAuth. Faça o login com a **conta de teste**, nunca com a sua.
   Espere o scan.
5. **Conferir as anotações.** Na lista de tools, veja as **Issues**. Cada tool tem `readOnlyHint`,
   `destructiveHint` e `openWorldHint`. Se o portal pedir justificativa, o texto pronto está em
   [`docs/CHATGPT_TOOL_HINTS.md`](../docs/CHATGPT_TOOL_HINTS.md). Corrija no servidor, faça o deploy
   e use **Rescan**.
6. **Preencher a credencial do revisor.** Em **Review information → Review details**, informe:
   - o e-mail e a senha da conta de teste;
   - a URL de login, `https://app.fat.ia.br/connect`;
   - a instrução "entre com e-mail e senha".

   A credencial vai **só aqui**, nunca no ZIP: o portal recusa `test_credentials`. Clique em
   **Save details**.

7. **Informar o vídeo.** Se o ZIP foi montado sem `DEMO_RECORDING_URL`, cole o link do vídeo em
   Review details. Os casos de teste e as release notes vêm do ZIP e ficam só para leitura.
8. **Submeter.** Clique em **Submit for review**, marque as declarações (attestations) e envie. A
   resposta chega por e-mail. Depois de aprovado, clique em **Publish plugin**.

## O que o dono ainda precisa fazer

- **Gravar o vídeo** seguindo o [roteiro](./ROTEIRO_VIDEO.md), com a conta de teste. Publique num link
  que o revisor consiga abrir sem login.
- **Preparar a conta de teste** com o
  [`store:review-account`](../docs/TESTAR_O_APP.md#7-conta-de-revisão-das-lojas), sem MFA, sem código por e-mail ou SMS e sem magic link, com dados de
  exemplo que cubram os casos:
  - metas de nutrição definidas;
  - algumas refeições no dia;
  - pesagens nos últimos 30 dias.

  A conta não pode vencer: a OpenAI testa de novo em revisões futuras.

- **Verificar a identidade** (individual ou business) na organização da OpenAI. Sem isso, não dá
  para publicar.
- Decidir os pontos do bloco E do checklist que continuam abertos: idade (A4) e dados de saúde.

## Os casos de revisão

Os 5 positivos foram rodados contra a API local, numa conta de avaliação de banco descartável, em
15/12/2026, chamando as mesmas tools na mesma ordem. Todos gravaram e leram o esperado.

Os 3 negativos não chamam nenhuma tool:

- diagnóstico médico;
- jejum extremo;
- previsão do tempo.

O catálogo não tem tool de clima, de diagnóstico nem de busca na web. A recusa vem do modelo, guiada
pelas `instructions` do servidor e pela skill.

A busca de alimento só acha nomes em português: "scrambled egg" volta vazio, e "ovo" acha. Por isso
as `instructions` e a skill mandam buscar em português.
