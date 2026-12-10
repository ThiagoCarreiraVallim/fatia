# Operações e recuperação de desastre

> Entregável da issue #93 (frente 3 da épica #38). Escrito para ser seguido por alguém que
> **não** é o mantenedor — se um passo exige conhecimento que só está na cabeça de uma pessoa, o
> runbook falhou.
>
> Observabilidade: seção [Observabilidade](#observabilidade) (issue #39). Retenção de dados em
> [`DATA_RETENTION.md`](./DATA_RETENTION.md).

## Topologia

| Componente     | Onde                                       | Notas                                         |
| -------------- | ------------------------------------------ | --------------------------------------------- |
| Site + landing | container nginx, mesmo compose             | Astro estático (`apps/site`), sem Node nem JS |
| API (NestJS)   | container, `infra/docker-compose.prod.yml` | Aplica migrations no boot                     |
| PWA (Next.js)  | container, mesmo compose                   | —                                             |
| Logto          | container, mesmo compose                   | IdP (ADR 008)                                 |
| Agente de IA   | container, mesmo compose, só rede interna  | Python (ADR 015); ver "Chat e agente"         |
| Postgres       | "Database" do Dokploy, **fora** do compose | **Dois** clusters: `fatia` e `logto`          |
| Traefik        | gerenciado pelo Dokploy                    | TLS via Let's Encrypt, `dokploy-network`      |
| Backups        | `infra/backup.sh` via cron no host         | Local + offsite opcional                      |

| Host             | Serviço                                |
| ---------------- | -------------------------------------- |
| `fat.ia.br`      | site institucional + `/claude-connect` |
| `www.fat.ia.br`  | redireciona para o apex                |
| `app.fat.ia.br`  | PWA                                    |
| `api.fat.ia.br`  | API + endpoint MCP em `/mcp`           |
| `auth.fat.ia.br` | Logto                                  |

Todos com redirect HTTP→HTTPS.

## Observabilidade

Auto-hospedado, sem nenhuma conta externa: OpenTelemetry na API, e Grafana + Tempo + Loki +
Prometheus num compose separado. Entregue pela issue #39.

### Onde vive cada coisa

| Sinal   | Onde fica  | Retenção | Responde a                                          |
| ------- | ---------- | -------- | --------------------------------------------------- |
| Trace   | Tempo      | 3 dias   | "onde esta requisição gastou o tempo"               |
| Log     | Loki       | 7 dias   | "o que aconteceu nesta requisição", com stack trace |
| Métrica | Prometheus | 15 dias  | "como está o conjunto" — taxa, latência, erro       |
| Painel  | Grafana    | —        | os três acima, com link cruzado                     |

Retenções curtas de propósito: os três dividem disco com o Postgres, e **disco cheio derruba o
banco e o `backup.sh` junto**. Prometheus tem, além do limite de tempo, um limite de 2 GB.

**A API não expõe `/metrics`.** Ela empurra OTLP para o collector, e é o collector que apresenta
as séries para o Prometheus raspar. Consequência boa: não existe rota de métrica para publicar
na internet por engano ao copiar labels de Traefik de um serviço vizinho.

### Como os três sinais se ligam

Todo log emitido dentro de uma requisição carrega `trace_id` e `span_id`, injetados pelo
`@opentelemetry/instrumentation-pino`. É por esse campo que se atravessa:

1. **Achei um erro no painel de logs** → o campo `TraceID` da linha é um link → abre o trace no
   Tempo.
2. **Estou olhando um trace lento** → botão "Logs for this span" → volta ao Loki filtrado por
   aquele `trace_id`.
3. **A métrica mostra p95 alto numa rota** → o painel de latência tem link para a métrica da
   rota; o trace da requisição concreta vem pelo caminho 1.

### Subir localmente

```bash
docker compose -f infra/docker-compose.observability.yml up -d

# a API só exporta quando a variável está preenchida
echo 'OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318' >> .env
pnpm --filter @fatia/api dev
```

Grafana em <http://localhost:3300> (`admin`/`admin`), dashboard **Fatia — API** na pasta
`Fatia`. Datasources e dashboard vêm de arquivo — não há passo de clicar em nada.

Para conferir que está entrando dado:

```bash
curl -s localhost:3000/api/nutrition/meals   # 401 serve: gera trace, log e métrica
# no Grafana → Explore → Loki → {service_name="fatia-api"}
```

Derrubar sem apagar o histórico: `docker compose -f infra/docker-compose.observability.yml down`
(com `-v` os volumes vão junto).

### Subir no Dokploy

Um **segundo Compose service** no mesmo projeto, separado da aplicação: o ciclo de deploy da
observabilidade não deve derrubar a API, e vice-versa.

1. **Criar o Compose service** no painel, apontando para o repositório, com os dois arquivos:

   ```
   infra/docker-compose.observability.yml
   infra/docker-compose.observability.dokploy.yml
   ```

   A sobreposição `.dokploy.yml` faz três coisas: coloca collector e Grafana na
   `dokploy-network`, publica o Grafana em `grafana.${DOMAIN}` com TLS, e **remove as portas
   publicadas no host** — nada deste stack escuta na interface pública.

2. **Variáveis de ambiente** do Compose service:

   ```bash
   DOMAIN=fat.ia.br
   GRAFANA_USER=admin
   GRAFANA_PASSWORD=<gerar com: openssl rand -base64 24>
   ```

   ⚠️ Trocar a senha do Grafana **antes** do primeiro deploy. Este Grafana lê log de produção;
   com `admin/admin` num subdomínio público, o dado de saúde de todo mundo fica a um palpite.

3. **Apontar o DNS** de `grafana.${DOMAIN}` para o mesmo IP e deployar. O Traefik pede o
   certificado no primeiro acesso.

4. **Ligar a exportação na API.** No Compose service da aplicação, acrescentar:

   ```bash
   OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
   OTEL_SERVICE_NAME=fatia-api
   ```

   O nome do host é o do serviço no compose da observabilidade — os dois estão na
   `dokploy-network`. Se o Dokploy prefixar o nome do container, use o nome que aparece em
   `docker ps`. Redeployar a API depois de acrescentar.

5. **Conferir**, do host:

   ```bash
   # 1. a API está exportando?
   docker logs <container-da-api> 2>&1 | grep -o 'trace_id":"[a-f0-9]*' | head -3
   # 2. o log chegou ao Loki? (pelo Grafana → Explore → Loki)
   #    {service_name="fatia-api"}
   # 3. a métrica chegou ao Prometheus?
   #    sum by (http_route) (rate(http_server_request_duration_seconds_count{job="fatia-api"}[5m]))
   # 4. /metrics NÃO responde de fora — tem de dar 404:
   curl -o /dev/null -w '%{http_code}\n' https://api.fat.ia.br/metrics
   ```

   Se o passo 1 não mostrar `trace_id`, a variável não chegou ao processo. É o modo de falha
   mais comum, e é silencioso: a API funciona normalmente, só não exporta nada.

### O que cada painel significa, e o que fazer

| Painel                  | Quando incomodar                  | Primeira ação                                                  |
| ----------------------- | --------------------------------- | -------------------------------------------------------------- |
| Taxa de erro 5xx        | acima de 1%                       | painel de logs de erro, seguir o `TraceID` da primeira linha   |
| Latência p95 por rota   | subiu e não voltou                | abrir um trace da rota; procurar o span que domina o tempo     |
| Requisições por segundo | caiu a zero com o serviço "no ar" | Traefik ou DNS, não a API — `/health` de fora                  |
| Chamadas de tool MCP    | uma tool com pico de falha        | painel de falhas por categoria; `NOT_FOUND` ≠ `INTERNAL`       |
| Logs de erro            | qualquer `level=error` novo       | é o substituto do Sentry — o stack trace está na própria linha |

### Lacunas declaradas — o que isto **não** cobre

Escritas aqui de propósito. Lacuna suposta coberta é pior que lacuna conhecida.

- **Não há alerta configurado.** O Grafana tem o motor de alerta, mas nenhuma regra nem contact
  point foi criada nesta entrega: regra apontando para contact point vazio é o pior dos mundos,
  porque parece coberto. Enquanto não houver, **o painel só avisa quem estiver olhando**. O
  único aviso automático que existe hoje é o do backup (`ALERT_WEBHOOK` + `BACKUP_PING_URL`).
- **Observabilidade no mesmo host que a aplicação.** Se o VPS morrer, o Grafana morre junto e
  não sobra registro do que aconteceu nos minutos finais. Mesma lacuna do Uptime Kuma, descrita
  na seção do `BACKUP_PING_URL`.
- **Sem uptime externo.** Nada aqui detecta o host inteiro sumir — detectar isso sem conta
  externa exige algo fora do host, e não existe.
- **Prisma não está instrumentado.** Não há span de query no banco: ligar `@prisma/instrumentation`
  exige mexer no `schema.prisma`, que estava fora do escopo desta entrega. Latência de banco
  aparece hoje como tempo dentro do span do controller, sem detalhe da query.
- **Só a API é instrumentada.** `apps/web`, `apps/mobile` e `apps/site` estão fora.

### Custo de recursos, medido

Medido nesta máquina com o stack completo e a API sob carga leve, depois de estabilizar:

| Container      | Memória em uso | Limite  |
| -------------- | -------------- | ------- |
| otel-collector | 148 MiB        | 192 MiB |
| tempo          | 186 MiB        | 256 MiB |
| grafana        | 109 MiB        | 256 MiB |
| loki           | 62 MiB         | 256 MiB |
| prometheus     | 46 MiB         | 256 MiB |
| **total**      | **~550 MiB**   | 1,2 GiB |

Some ~2,4 GB de imagem em disco (o Grafana sozinho é 1,16 GB) e os volumes, que ficaram na casa
de dezenas de MB nas primeiras horas.

Todos os cinco são Go, e **o GC do Go não enxerga o limite do cgroup**: sem `GOMEMLIMIT` ele
cresce até o dobro do heap vivo e o container morre pelo OOM killer, sem log de causa. Medido: o
Tempo estacionava em 91% do limite sem a variável e em 72% com ela. Ela está definida no compose
a ~75% de cada `limits.memory`.

**Num VPS de 2 GB o stack não cabe** junto com API (512 MB), PWA (384 MB), Logto (512 MB) e
Postgres. A partir de 4 GB cabe com folga. Se for preciso recortar, a ordem de corte é: primeiro
o **Tempo** (o trace só passa a valer de verdade quando o `apps/agent` da ADR 015 subir e houver
dois processos no caminho de uma requisição), depois o **Loki** — que economiza ~250 MiB e ainda
deixa métrica, painel e o `docker logs` com rotação.

## Login no app — o que o Logto de produção precisa (ADR 050)

O app faz cadastro, login e "esqueci a senha" em telas próprias, pela Experience API do Logto. Foi
conferido contra o **Logto 1.30** (o da produção) e o 1.36 (o do dev): os três fluxos funcionam nas
duas versões, sem M2M. **Não é preciso atualizar o Logto.**

### Na API (Dokploy)

- `LOGTO_MOBILE_APP_ID` = o App ID do app **Native** "Fatia Mobile" no Logto (o mesmo
  `EXPO_PUBLIC_LOGTO_APP_ID` do build do app). A API aceita o ID token do login com este `aud` e
  grava o e-mail e o nome reais (`POST /users/me/identity`). Vazio = a conta de quem entra sem M2M
  continua com `<sub>@logto.local`. Quem já estava logado pela versão antiga do app só é corrigido
  quando sair e entrar de novo: aquela sessão não pediu os escopos `profile email`.
- `LOGTO_M2M_APP_ID` / `LOGTO_M2M_APP_SECRET` (opcional, **precisa do M2M**): sem eles o login, o
  cadastro e o e-mail real funcionam; ficam desligados só o nome editado no app indo para o Logto e
  a troca de e-mail (a tela diz que não está disponível neste servidor). Para criar: console do
  Logto → _Applications → Create → Machine-to-machine_, e atribuir a role
  **Logto Management API access**.

### No Logto (console ou `pnpm logto:bootstrap`)

1. **App Native "Fatia Mobile"** com o redirect `fatia://auth/callback`. O login dentro do app nunca
   abre esse endereço, mas o Logto confere que ele está cadastrado.
2. **Conector de e-mail (SMTP)** — sem ele não há cadastro (o Logto exige e-mail verificado para
   cadastro por e-mail) nem "esqueci a senha". No console: _Connectors → Email → SMTP_.
3. **Experiência de login:** cadastro por **e-mail** com senha e verificação; login por e-mail e
   senha; "esqueci a senha" por código no e-mail.
4. **Google e Apple** (opcional): ver abaixo. Sem conector, o botão some no app e na web.

O `pnpm logto:bootstrap` faz 1 a 4 sozinho, mas **ele mesmo precisa do M2M** (usa a Management API).
Ele roda da sua máquina, com um `.env` apontando para a produção — as variáveis abaixo são lidas **só
pelo script** (`scripts/logto-bootstrap.ts`), por isso **não** estão no `docker-compose.prod.yml`:

```env
NODE_ENV=production                  # não cria os usuários de teste
LOGTO_ENDPOINT=https://auth.<DOMAIN>
LOGTO_AUDIENCE=https://api.<DOMAIN>
LOGTO_BASE_URL=https://app.<DOMAIN>
API_PUBLIC_URL=https://api.<DOMAIN>
LOGTO_M2M_APP_ID=...
LOGTO_M2M_APP_SECRET=...
EMAIL_SMTP_HOST=smtp.resend.com      # o mesmo provedor do MAIL_SMTP_URL da API
EMAIL_SMTP_PORT=465
EMAIL_SMTP_USER=resend
EMAIL_SMTP_PASS=<chave>
EMAIL_SMTP_SECURE=true
EMAIL_FROM=Fatia <nao-responda@<DOMAIN>>
LOGTO_GOOGLE_CLIENT_ID=...           # opcional
LOGTO_GOOGLE_CLIENT_SECRET=...
LOGTO_APPLE_SERVICE_ID=...           # opcional
LOGTO_APPLE_TEAM_ID=...
LOGTO_APPLE_KEY_ID=...
LOGTO_APPLE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----
LOGTO_VERSION=1.30                   # o mesmo do Dokploy; a Apple só liga com 1.46+
```

Cuidados com o bootstrap em produção: ele acha os apps **pelo nome** ("Fatia Web", "Fatia MCP",
"Fatia Mobile") — com outro nome ele cria um app novo — e **reaplica** as redirect URIs, apagando
as que não forem as dele. Se os apps de produção têm outros nomes, faça os passos 2 a 4 no console.

### Google

1. Google Cloud Console → _APIs e serviços → Tela de consentimento OAuth_: tipo externo, nome Fatia,
   domínio `<DOMAIN>`, escopos `openid`, `email`, `profile`.
2. _Credenciais → Criar credenciais → ID do cliente OAuth_, tipo **Aplicativo da Web**.
3. **URI de redirecionamento autorizado:** `https://auth.<DOMAIN>/callback/<id do conector>`. O id
   aparece no console do Logto (_Connectors → Social → Google_) depois do primeiro bootstrap; até lá,
   crie o conector pelo bootstrap, copie o id, cadastre a URI e pronto.
4. Copie o ID e a chave secreta para `LOGTO_GOOGLE_CLIENT_ID` / `LOGTO_GOOGLE_CLIENT_SECRET` e rode
   `pnpm logto:bootstrap`.

### Apple

> **Antes:** o Logto até 1.45 aceita e-mail forjado no login da Apple e deixa um Apple ID qualquer
> entrar na conta de outra pessoa
> ([GHSA-gfg4-7mg4-wpm2](https://github.com/logto-io/logto/security/advisories/GHSA-gfg4-7mg4-wpm2),
> crítico). O bootstrap só liga a Apple com `LOGTO_VERSION` 1.46 ou mais (#524). Se o conector já
> existe num Logto mais velho, apague-o no console até atualizar (ver "Atualizar o Logto" abaixo).

1. Apple Developer → _Certificates, Identifiers & Profiles → Identifiers_: um **Services ID** (por
   exemplo `br.ia.fat.signin`) com **Sign in with Apple** ligado; em _Configure_, o domínio
   `auth.<DOMAIN>` e o Return URL `https://auth.<DOMAIN>/callback/<id do conector>`.
2. _Keys → +_: uma chave com **Sign in with Apple**, ligada ao App ID principal. Baixe o `.p8` (só
   dá uma vez) e anote o **Key ID**.
3. O **Team ID** está no canto superior direito da conta.
4. Preencha `LOGTO_APPLE_SERVICE_ID`, `LOGTO_APPLE_TEAM_ID`, `LOGTO_APPLE_KEY_ID` e
   `LOGTO_APPLE_PRIVATE_KEY` (o conteúdo do `.p8` numa linha só, com `\n` no lugar das quebras) e
   rode `pnpm logto:bootstrap`.

O nome da pessoa vem do provedor (o Google sempre manda; a Apple só no primeiro consentimento) e
chega à Fatia pelo ID token.

### Atualizar o Logto (se um dia for preciso)

Não é preciso para a ADR 050. Se for, faça backup da database `logto`, troque `LOGTO_VERSION` no
Dokploy e, antes de subir a versão nova, rode as alterations do banco com a imagem nova:
`docker run --rm -e DB_URL=... svhd/logto:<versão> npm run cli db alteration deploy <versão>`.
Depois rode `pnpm --filter @fatia/api-client test` e o roteiro de login do `TESTAR_O_APP.md`.

## Mídia da comunidade — bucket R2 (ADR 028)

Imagens publicadas pela comunidade (dica, capa de plano, avatar) e, a partir da Fase 7b, vídeos de
exercício. Sem as variáveis abaixo a API sobe igual e o envio responde 503.

1. No Cloudflare R2, crie um bucket **privado** (sem domínio público), por exemplo `fatia-media`.
2. Gere um token de API S3 com permissão **Object Read & Write só nesse bucket** — a API não cria
   bucket nem mexe em CORS em produção.
3. Em _Settings › CORS policy_ do bucket, libere o app para enviar e ler direto:

   ```json
   [
     {
       "AllowedOrigins": ["https://app.<DOMAIN>"],
       "AllowedMethods": ["PUT", "GET"],
       "AllowedHeaders": ["*"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

4. Preencha no Dokploy (estão no `docker-compose.prod.yml`): `MEDIA_S3_ENDPOINT`
   (`https://<account>.r2.cloudflarestorage.com`), `MEDIA_S3_REGION=auto`, `MEDIA_S3_BUCKET`,
   `MEDIA_S3_ACCESS_KEY_ID` e `MEDIA_S3_SECRET_ACCESS_KEY`.
5. Confirme publicando uma dica com imagem pelo painel: a imagem aparece, e abrir o endereço dela sem
   a parte depois do `?` responde 403.

**Sem as cinco variáveis** a API sobe normalmente, mas todo envio pela URL assinada responde 503
(foto de perfil, imagens do mural e do conteúdo da equipe, vídeo de exercício, check-in com foto). O `GET
/users/me` devolve `mediaUploadEnabled: false`, e o app e a web escondem "Tirar foto / Galeria" em
Editar perfil com o aviso de que o envio não está disponível. Depois de preenchê-las e reiniciar a
API, o campo volta `true` e os botões aparecem. O app nativo envia direto para a URL assinada e não
depende do CORS acima (que vale só para o navegador).

No dev, o `pnpm dev` sobe o SeaweedFS do compose (`media`, porta 8333) e a API cria o bucket e o CORS
para `WEB_ORIGIN` ao subir. A faxina de arquivos pendentes ou sem uso roda de hora em hora dentro da
API (24 h de tolerância).

**Backup do bucket:** o `infra/backup.sh` copia a mídia para o offsite, cifrada (`MEDIA_S3_*` no
`.env.backup`; ver [Backup — setup do zero](#backup--setup-do-zero) e o
[drill](#drill-de-restore)). Ligue também o **versionamento de objetos** no bucket de produção, com
uma regra de ciclo de vida que **expira as versões antigas em 7 dias**: o versionamento desfaz uma
exclusão por engano no próprio R2, e a expiração mantém a exclusão LGPD dentro do prazo do
`DATA_RETENTION.md` (uma versão antiga é uma cópia do arquivo apagado).

## Backup — setup do zero

Tudo abaixo roda **no host**, via SSH. Leva ~15 minutos, quase todo em criar o bucket.

### 1. Criar o bucket

No **Backblaze B2** (mais barato para este volume) ou **Cloudflare R2** (sem taxa de egresso):

- crie um bucket **privado** chamado `fatia-backups`
- gere uma chave de aplicação com acesso **só a esse bucket**
- anote `keyID`, `applicationKey` e o **endpoint S3** do bucket

### 2. Instalar as dependências no host

```bash
# Debian/Ubuntu
sudo apt-get update && sudo apt-get install -y gnupg awscli
```

### 3. Gerar a passphrase

```bash
openssl rand -base64 32
```

> ⚠️ **Guarde esta passphrase no seu gerenciador de senhas ANTES de continuar.**
> Se ela existir apenas no VPS e o VPS morrer, os backups offsite viram lixo cifrado —
> você terá todas as cópias e não conseguirá abrir nenhuma. É o erro mais fácil de
> cometer e o mais caro de descobrir tarde.

### 4. Configurar

```bash
cd /opt/fatia
cp infra/.env.backup.example infra/.env.backup
nano infra/.env.backup          # preencher passphrase, bucket, chaves, webhook, ping
chmod 600 infra/.env.backup     # credenciais: só o dono lê
chmod +x infra/backup.sh
```

⚠️ O Fatia roda **dois clusters Postgres separados**: um da aplicação e um do Logto (contas
de usuário). `pg_dumpall` cobre todos os databases de **um** cluster — não os dois. Descubra os
dois nomes e preencha `PG_INSTANCES`:

```bash
docker ps --format '{{.Names}}' | grep -iE 'postgres|logto'
```

```bash
PG_INSTANCES="fatia:<container-da-app>:postgres logto:<container-do-logto>:postgres"
```

Dumpar só um traria os dados sem as contas (ou o contrário), e isso só apareceria na hora do
restore. Se qualquer instância falhar, o backup inteiro falha.

**A mídia da comunidade** (imagens de posts, capas, avatares, vídeos) não está no dump: preencha
`MEDIA_S3_*` com um token **só de leitura** no bucket R2 de mídia. O backup mantém um espelho em
`$BACKUP_DIR/media-mirror` (em claro, no host) e a cópia cifrada em `$BACKUP_DIR/media-sealed`, que
vai para `$S3_BUCKET/media/`. É incremental: só arquivo novo ou alterado é cifrado e enviado de
novo. O `--delete` nas duas pontas faz o que foi apagado em produção sair da cópia na execução
seguinte, e por isso o token do offsite precisa poder apagar. Conte com o espaço do espelho mais o
da cópia cifrada no disco do host.

O `backup.sh` carrega o `.env.backup` sozinho — não é preciso repetir variável nenhuma
na crontab (e credencial em crontab ficaria legível por qualquer `crontab -l`).

### 5. Rodar uma vez na mão

```bash
/opt/fatia/infra/backup.sh
```

Esperado: `Dump OK`, `Cifrando com AES-256`, `Offsite OK` e, com a mídia configurada,
`[media] Offsite OK (N objeto(s))`, e por fim `Concluído`. Se algum passo
falhar, o script sai com código 1 e dispara o `ALERT_WEBHOOK`.

### 6. Agendar

```bash
crontab -e
```

```cron
0 4 * * * /opt/fatia/infra/backup.sh >> /var/log/fatia-backup.log 2>&1
```

### 7. Confirmar que o alerta funciona

Vale testar antes de precisar. Rode apontando para um container inexistente:

```bash
PG_INSTANCES="fatia:nao-existe:postgres" /opt/fatia/infra/backup.sh; echo "exit=$?"
```

Variável passada na linha de comando tem precedência sobre o `.env.backup` — o script guarda os
valores vindos do ambiente e os reaplica depois de carregar o arquivo. Sem esse cuidado o
`. arquivo` sobrescreveria o que você passou, e este teste rodaria um backup **normal**: você
concluiria que o alerta funciona sem nunca tê-lo exercitado.

Deve sair `exit=1` e o webhook deve receber a notificação.

### 8. Configurar o ping de sucesso — `BACKUP_PING_URL`

#### Por que isto existe, se já tem o `ALERT_WEBHOOK`

Porque os dois cobrem modos de falha diferentes, e o que o webhook **não** cobre é o pior.

O `ALERT_WEBHOOK` só dispara quando o `backup.sh` roda, falha e chama `fail()`. Ele depende de
haver uma execução para reportar. O modo de falha que ninguém percebe é o oposto: **o backup que
nunca rodou.**

- alguém editou a crontab e apagou a linha
- o host reiniciou e o cron não voltou
- o disco encheu antes do script começar
- o arquivo perdeu o bit de execução num deploy

Em todos esses casos não existe erro para reportar, porque não existiu execução. O `fail()` nunca
roda, o canal do webhook fica calado — e um canal calado é indistinguível de "está tudo bem".
É assim que se descobre, meses depois, que o último backup é de fevereiro.

O `BACKUP_PING_URL` inverte a lógica. O script avisa **"rodei e deu certo"**, e é a **ausência**
do aviso, do outro lado, que dispara o alerta. Um dead-man's switch. Ninguém precisa lembrar de
conferir nada.

Os dois são complementares, não alternativas. O webhook de falha carrega **a mensagem** (`nenhum
container casa com o prefixo 'nao-existe'`), que é o que economiza tempo às 4 da manhã; o ping só
sabe dizer que não chegou. Mantenha os dois preenchidos.

#### Apontar para um Uptime Kuma auto-hospedado

Sem conta externa, coerente com a decisão de observabilidade da #39:

1. No Uptime Kuma, **Add New Monitor** → **Monitor Type: `Push`**.
2. Nome: `fatia-backup`.
3. **Heartbeat Interval**: `93600` segundos (26 h). O backup roda às 04:00, então a janela precisa
   ser 24 h **mais folga** para a duração real do backup. Curto demais gera falso alarme, e falso
   alarme repetido é treinamento para ignorar o canal.
4. **Retries**: `0`. Não há o que retentar — ou o ping do dia chegou, ou não chegou.
5. Configure a notificação do monitor (o mesmo canal do `ALERT_WEBHOOK` serve).
6. Copie a **Push URL** que o Kuma mostra e cole no `.env.backup`:

```bash
BACKUP_PING_URL=https://kuma.seu-host/api/push/<token>
```

O script faz um `GET` simples. O Kuma aceita parâmetros opcionais (`?status=up&msg=...`) se você
quiser um texto no painel, mas nada disso é necessário.

Qualquer endpoint que aceite `GET` serve — é uma URL, não um SDK. Trocar depois para
Healthchecks.io ou outro destino é editar esta linha, e só.

#### Confirmar

```bash
/opt/fatia/infra/backup.sh
```

O monitor deve sair de **pending** para **up**. Se não sair, o log traz
`AVISO: ping de sucesso não foi entregue` — o backup em si continua tendo dado certo, porque um
ping que falha **não** derruba o backup (seria um alerta de falha para um backup correto).

Agora prove que o ping **não** é enviado quando o backup falha:

```bash
PG_INSTANCES="fatia:nao-existe:postgres" /opt/fatia/infra/backup.sh; echo "exit=$?"
```

`exit=1`, o `ALERT_WEBHOOK` recebe a notificação de falha e o monitor do Kuma **não** recebe nada.
O ping fica no fim do script, depois da verificação de tamanho e integridade de cada dump, do
upload offsite e da retenção. Pingar antes de verificar seria anunciar sucesso de um dump
possivelmente truncado — pior que não pingar, porque transforma o monitor em falso conforto.

E o teste que realmente prova o valor, o único que não dá para pular: **desligue o cron e deixe a
janela vencer.** Os testes acima só provam que a URL está certa. Só este prova que o dead-man's
switch dispara sozinho.

> ⚠️ **Lacuna declarada:** um Uptime Kuma rodando **no mesmo host** que o backup morre junto com
> o VPS — perda total do host leva o monitor e o backup ao mesmo tempo, e ninguém é avisado.
> Hospedar o Kuma em outra máquina, ou aceitar um serviço externo (Healthchecks.io), fecha essa
> lacuna. Enquanto não fechar, ela está **declarada**, não suposta coberta.

### 9. Executar o primeiro drill de restore

Seção seguinte. **Enquanto isso não acontecer, você não tem backup — tem esperança.**

O passo continua aqui porque vale para **todo host novo**: um drill feito no servidor antigo não
diz nada sobre a restauração no novo. No host atual ele já foi executado em 01/08/2026, com os
dados conferidos — ver [Histórico de drills](#histórico-de-drills).

### Garantias do script

- Aborta se o dump sair com menos de 1 KB ou se o gzip não passar no teste de integridade — dump
  truncado passa desapercebido até a hora do restore.
- **Recusa enviar offsite sem cifra.** Sem `BACKUP_PASSPHRASE`, o upload não acontece.
- Confirma que o objeto existe no bucket depois do upload; `cp` com sucesso não é prova quando o
  endpoint é S3-compatível de terceiro.
- Sai com código 1 em qualquer falha e chama `ALERT_WEBHOOK`.
- Sem `S3_BUCKET`, avisa em log que o backup só existe naquele host.
- Mídia (`MEDIA_S3_BUCKET`): só com o offsite ligado; nada vai em claro; confere que o espelho, a
  cópia cifrada e o offsite têm o mesmo número de objetos, e falha se não fecharem.
- Pinga `BACKUP_PING_URL` **só no fim**, depois de tudo verificado — e um ping que falhe nunca
  derruba um backup que deu certo. Com a variável vazia, o comportamento é no-op silencioso.

## Drill de restore

**Backup não testado não conta.** Rode este drill ao configurar e a cada trimestre. Anote a
data e o tempo na tabela no fim deste doc.

Faça em **container descartável**, nunca contra produção:

```bash
# 1. Postgres temporário
docker run -d --rm --name fatia-restore-test \
  -e POSTGRES_USER=fatia -e POSTGRES_PASSWORD=temp \
  -p 55432:5432 postgres:16-alpine
sleep 5

# 2. Baixar o backup do offsite. São DOIS arquivos por execução, um por cluster:
#    fatia-fatia-<TS> (aplicação) e fatia-logto-<TS> (contas). Restaure os dois.
aws --endpoint-url "$S3_ENDPOINT" s3 cp \
  "$S3_BUCKET/fatia-fatia-YYYYMMDD-HHMMSS.sql.gz.gpg" /tmp/restore-app.sql.gz.gpg

# 3. Decifrar, descomprimir e restaurar
printf '%s' "$BACKUP_PASSPHRASE" \
  | gpg --batch --quiet --passphrase-fd 0 --decrypt /tmp/restore-app.sql.gz.gpg \
  | gunzip \
  | docker exec -i fatia-restore-test psql -U fatia

# 4. Verificar que os dados chegaram — não basta o psql não reclamar
docker exec fatia-restore-test psql -U fatia -d fatia -c \
  'SELECT (SELECT count(*) FROM "User") AS users,
          (SELECT count(*) FROM "Meal") AS meals,
          (SELECT count(*) FROM "WorkoutSession") AS sessions;'

# 5. Limpar
docker stop fatia-restore-test
rm -f /tmp/restore-test.sql.gz.gpg
```

Se as contagens vierem zeradas ou muito abaixo do esperado, **o backup não serve** — investigue
antes de precisar dele.

### A mídia, junto com o banco

Com o banco do passo 3 de pé, restaure a mídia num bucket **descartável** (nunca no de produção) e
confira que toda `MediaFile` pronta do banco restaurado tem o objeto:

```bash
# 6. Um bucket vazio para o teste, no R2 ou no B2, com um token de escrita nele
RESTORE_S3_BUCKET=fatia-media-drill \
RESTORE_S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com \
RESTORE_S3_ACCESS_KEY_ID=... RESTORE_S3_SECRET_ACCESS_KEY=... \
DATABASE_CONTAINER=fatia-restore-test DATABASE_USER=fatia \
  /opt/fatia/infra/restore-media.sh
```

O `restore-media.sh` lê o offsite e a passphrase do `.env.backup`, baixa `media/`, decifra cada
objeto e o sobe na mesma chave. Esperado: `Conferido: as N MediaFile READY do banco existem no
bucket`. Se faltar alguma, ele lista as chaves e sai com erro: é imagem que voltaria quebrada.

Diferença de idade esperada: a mídia espelha o **último** backup, e o dump pode ser mais antigo. Um
dump de dias atrás pode citar imagem que a pessoa apagou depois — essa chave aparece como faltando, e
está certo que falte. Para o drill, use o dump da mesma execução.

Depois do drill, apague o bucket descartável.

Para backup local não cifrado, pule o passo 2 e o `gpg`:

```bash
gunzip -c /opt/fatia/backups/fatia-YYYYMMDD-HHMMSS.sql.gz \
  | docker exec -i fatia-postgres psql -U fatia
```

## Cenário 1 — perda total do VPS

Tempo estimado: **1 a 2 horas**, dominado por propagação de DNS e emissão de certificado.

1. **Provisionar host novo** com Docker e Dokploy. Ver `infra/dokploy/README.md`.
2. **Apontar o DNS** do apex (`fat.ia.br`) e dos subdomínios (`api.`, `app.`, `auth.`, `www.`)
   para o novo IP. Faça isto cedo — a propagação corre em paralelo com o resto.
3. **Criar o Postgres** como Database do Dokploy, com os dois clusters: um para `fatia` e um para `logto`.
4. **Restaurar os dois dumps** mais recentes do offsite (passos 2 e 3 do drill, mirando os
   Postgres novos). São arquivos separados — `fatia-fatia-<TS>` para a aplicação e
   `fatia-logto-<TS>` para as contas — porque são **dois clusters distintos**.
   ⚠️ Restaurar só o da aplicação devolve os dados sem nenhuma conta: todo mundo perde o acesso
   ao próprio histórico. Restaurar só o do Logto devolve as contas vazias. Os dois, sempre.
5. **Restaurar a mídia** no bucket R2 de produção (recrie-o se ele se perdeu, com o CORS da seção
   [Mídia da comunidade](#mídia-da-comunidade--bucket-r2-adr-028)): `infra/restore-media.sh` com
   `RESTORE_S3_*` apontando para ele e `DATABASE_CONTAINER` no Postgres restaurado, para conferir.
6. **Recriar o Compose service** apontando para `infra/docker-compose.prod.yml`.
7. **Repor as variáveis de ambiente** no painel do Dokploy (ver `.env.production.example`).
   Precisam ser as **mesmas** de antes, em especial `LOGTO_COOKIE_SECRET` — trocá-la invalida as
   sessões do PWA.
8. **Deploy.** A API aplica migrations no boot; o dump restaurado já está na versão correta, então
   é no-op.
9. **Confirmar o TLS.** O Traefik pede certificado ao Let's Encrypt no primeiro acesso a cada
   subdomínio. Se falhar, quase sempre é DNS ainda não propagado — espere e tente de novo, com
   atenção ao rate limit do Let's Encrypt.
10. **Reinstalar o cron de backup** e rodar `backup.sh` na mão uma vez.
11. **Smoke test:**
    - `curl https://api.fat.ia.br/health`
    - `curl https://api.fat.ia.br/.well-known/oauth-authorization-server`
    - `curl -I https://fat.ia.br/claude-connect/`
    - Login no PWA
    - Conectar o Fatia no Claude e pedir uma leitura (ver [`MCP_OAUTH.md`](./MCP_OAUTH.md))

## Cenário 2 — corrupção de dados, host íntegro

1. **Parar a API** para não haver escrita durante o restore.
2. Tirar um dump do estado atual, mesmo corrompido — ele pode conter dados posteriores ao último
   backup que você vai querer garimpar depois.
3. Restaurar o último backup bom (o `pg_dumpall` usa `--clean --if-exists`, então recria os
   objetos).
4. Subir a API e conferir.

Perda de dados esperada: até 24 h (o backup é diário às 4h).

## Cenário 3 — vazamento de credencial

Rotacione, na ordem:

1. **Senha do Postgres** — no Dokploy, e depois `DATABASE_URL` no ambiente.
2. **`LOGTO_MCP_APP_SECRET`** — console do Logto e ambiente. Ver a seção de rotação em
   [`MCP_OAUTH.md`](./MCP_OAUTH.md): não desconecta quem já está conectado.
3. **`LOGTO_APP_SECRET`** (app do PWA) — console e ambiente.
4. **`LOGTO_COOKIE_SECRET`** — trocar **derruba todas as sessões do PWA**. Faça se houver
   suspeita de sessão comprometida; os usuários só precisam logar de novo.
5. **`BACKUP_PASSPHRASE`** — trocar não recifra os backups antigos. Mantenha a antiga arquivada
   enquanto houver backup cifrado com ela dentro da janela de retenção.
6. **Credenciais S3** — no provedor e no ambiente.
7. **`LOGTO_M2M_APP_SECRET`**, se configurado.

Depois: `docker compose up -d --force-recreate` para todo container ler as variáveis novas.

Se houver suspeita de acesso indevido a dados de usuário, considere as obrigações de comunicação
da LGPD (art. 48) — ANPD e titulares afetados.

## Cenário 4 — Logto indisponível

A API valida JWT via JWKS com cache. Com o Logto fora:

- **Quem já tem token válido continua funcionando** até ele expirar.
- **Login novo e refresh param.**

Não há fallback, e é uma dependência aceita conscientemente na ADR 008. Restaurar o Logto é a
única saída: `docker compose logs logto` e confirmar que ele alcança a database `logto`.

## Chat e agente

O chat passa por três saltos: **PWA/app → `api` → `agent` → OpenRouter**, e o agente volta à
`api` pelo `/mcp` (`http://fatia-api:3000/mcp`, rede interna — o nome próprio, porque a `dokploy-network` é compartilhada e `api` pode ser o serviço de outro projeto) com o Bearer de quem conversa (ADR 021).
O estado das conversas pausadas fica no schema `agent_checkpoint` do Postgres da Fatia (ADR 023).

| Variável (serviço `agent`)      | Para quê                                                                    |
| ------------------------------- | --------------------------------------------------------------------------- |
| `AI_BASE_URL`, `AI_API_KEY`     | gateway (OpenRouter); host e modelo precisam estar em `allowed_models.py`   |
| `AI_MODEL_TEXT`/`_VISION`/…     | modelo por capacidade                                                       |
| `AI_TIMEOUT_S` (120)            | silêncio tolerado do provedor                                               |
| `AI_MAX_RETRIES` (2)            | novas tentativas antes do primeiro token (429, 5xx, conexão caída)          |
| `AGENT_API_KEY`                 | segredo compartilhado com a `api` (ADR 018)                                 |
| `AGENT_CHECKPOINT_DATABASE_URL` | Postgres do estado das conversas; vazio = memória (não sobrevive a restart) |

**Healthcheck:** `GET /health` responde 200 sempre que o processo está vivo. O campo
`checkpointer.reachable` diz se o Postgres respondeu a um `SELECT 1` agora — `false` com o chat
falhando é banco, não modelo:

```bash
docker exec $(docker ps -qf name=agent) python -c \
  "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8100/health').read().decode())"
```

### Erro na hora, e o "tentar de novo" funciona

Era o sintoma de produção até a Fase 9b. Três causas, todas tratadas, e como reconhecer cada uma
se voltar:

| No log do `agent`                                                        | Causa                                                                     | O que já faz                                                                            |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `Turno de chat terminou em erro inesperado` + `psycopg…OperationalError` | conexão do checkpointer morta (rede do Swarm, restart ou backup do banco) | o pool confere a conexão antes de usar, keepalive TCP, `max_idle` 5 min                 |
| `Stream do provedor falhou antes do primeiro token (…)`                  | 429/5xx ou conexão caída no OpenRouter                                    | repete até `AI_MAX_RETRIES` com backoff e `Retry-After`                                 |
| (no log da `api`) `Conexão com o agente caiu antes da resposta`          | socket reusado que o uvicorn fechou                                       | uma nova tentativa (chat, foto, ditado e título); uvicorn com `--timeout-keep-alive 30` |

Para olhar o passado (antes do deploy da 9b), procure no log do `agent`:

```bash
docker logs $(docker ps -qf name=agent) --since 72h 2>&1 \
  | grep -E "Exception in ASGI application|OperationalError|server closed the connection" | tail -20
```

Se aparecer `Turno de chat terminou em erro inesperado` sem `psycopg`, é defeito nosso: o
traceback está logo abaixo da linha.

### Custo e cota da IA

A `api` grava cada chamada ao agente em `AiUsage` (turno, título, ditado e foto) com o modelo, o
custo estimado pela `AI_PRICE_TABLE` e quem pagou (`paidBy`: `USER`, `GROUP`, `INSTANCE`). Todas as
rotas de inferência do agente devolvem `usage`; a foto passou a devolver em outubro de 2026, e antes
disso entrava sempre como custo não medido.

**Tabela de preço.** Micro-dólares por milhão de tokens, inteiros, com a chave igual ao `model` que
o provedor devolve. Para o GLM 5.3 Flash no OpenRouter (preço de 19/10/2026, o mesmo para texto e
foto): `AI_PRICE_TABLE={"z-ai/glm-5.3-flash":{"in":47076,"out":160000}}`. Confira o preço em
<https://openrouter.ai/z-ai/glm-5.3-flash> quando trocar de modelo ou de provedor.

**O ditado não depende da tabela.** A voz liga sozinha quando a IA está na OpenRouter (#488), com o
Gemini 3.5 Flash Lite, e o preço dele vem no código (`DEFAULT_AI_PRICES`, em `ai-pricing.ts`:
US$ 0,30/M de entrada, em que entra o áudio, ~30 tokens por segundo, e US$ 2,50/M de saída, o
endpoint padrão de 24/11/2026). Sem isso, a 20ª transcrição do dia fecharia a IA da instância pela
tolerância de não medidos. Uma entrada com o mesmo nome na `AI_PRICE_TABLE` vale por cima, e um
sufixo de variante na resposta (`:nitro`, `:floor`) cai no preço do modelo base. O agente recusa
áudio acima de 150 s antes do provedor (o preço acompanha a duração), corta a saída em 2 048 tokens e
manda `reasoning.effort: minimal`. Para desligar só a voz: `AI_MODEL_TRANSCRIPTION=off`.

**Quanto custa, medido no formato da tabela:**

| Chamada                                                 | Tokens (entrada / saída) | Custo                         |
| ------------------------------------------------------- | ------------------------ | ----------------------------- |
| Foto de refeição                                        | ~1 200 / ~90             | ~71 micro-dólares             |
| Turno de chat com três voltas de tool (~20 k por volta) | ~60 000 / ~1 500         | ~3 065 micro-dólares          |
| Título da conversa                                      | ~300 / ~15               | ~16 micro-dólares (arredonda) |
| Ditado de 2 min (Gemini 3.5 Flash Lite)                 | ~3 900 / ~400            | ~2 170 micro-dólares          |

**Cotas sugeridas para o piloto:** `AI_QUOTA_DAILY_MICROS=60000` (US$ 0,06 por pessoa por dia, ~20
turnos longos; no pior caso ~US$ 1,80/mês por PRO, abaixo do preço do plano) e
`AI_QUOTA_GLOBAL_DAILY_MICROS=3000000` (US$ 3/dia, ~US$ 90/mês de teto para a instância).
`AI_QUOTA_UNPRICED_DAILY_CALLS=20` fica: ela só fecha se a medição se perder.

**Depois de ligar, confira que nada sai sem preço.** Chamada com `pricingKnown = false` conta na
tolerância **da instância inteira**; a 20ª do dia fecha a IA de todo mundo até a meia-noite UTC.
O motivo mais provável é o `model` da resposta não bater com a chave da tabela:

```bash
docker exec -i $(docker ps -qf name=postgres) psql -U fatia -d fatia -c "
  SELECT feature, model, \"pricingKnown\", count(*), sum(\"costMicros\")
  FROM \"AiUsage\" WHERE \"createdAt\" >= date_trunc('day', now() at time zone 'utc')
  GROUP BY 1, 2, 3 ORDER BY 1;"
```

Linha com `pricingKnown = f` e `model` preenchido: acrescente esse nome à `AI_PRICE_TABLE`. Com
`model` vazio: o agente não devolveu `usage` (versão antiga do agente, ou o provedor não mandou o
bloco), um turno quebrou no meio, ou um ditado estourou o tempo depois de chegar ao provedor — a
chamada pode ter sido cobrada, e por isso entra como não medida em vez de sumir.

### Langfuse — o que a IA fez, prompts e avaliações (ADR 034 e 055)

1. Conta em <https://us.cloud.langfuse.com> (região **US**; uma chave de outra região não funciona aqui). Organização e projeto `fatia`.
2. **Settings → Data retention:** 30 dias (é o teto do plano Hobby; nos pagos, escolha).
3. **Settings → API keys → Create:** copie a _public key_ (`pk-lf-…`) e a _secret key_
   (`sk-lf-…`).
4. No Dokploy, serviço `agent` (já no `docker-compose.prod.yml`): `LANGFUSE_PUBLIC_KEY`,
   `LANGFUSE_SECRET_KEY`; `LANGFUSE_ENVIRONMENT=production`. `LANGFUSE_SAMPLE_RATE` abaixo de 1
   reduz o volume. `LANGFUSE_USER_HMAC_KEY` (`openssl rand -hex 32`) **na `api` e no `agent`, o
   mesmo valor**: é a chave do pseudônimo da pessoa; vazia, vale a `AGENT_API_KEY`, e sem nenhuma
   das duas nenhum trace leva pessoa. Opcionais (padrões no compose): `LANGFUSE_CAPTURE_TOOL_IO`
   (entrada e saída das tools de registro, `true`), `LANGFUSE_PROMPTS_ENABLED` (`true`), `LANGFUSE_PROMPT_LABEL`
   (`production`), `LANGFUSE_PROMPT_CACHE_TTL_S` (`300`). Redeploy do `agent` e da `api` (a API
   passou a mandar o pseudônimo de quem pediu nas fotos, no ditado e no título).
5. Suba os prompts uma vez (e a cada deploy que mude um prompt no código), de dentro do container
   do agente:

   ```bash
   docker exec -it <container-do-agent> python -m fatia_agent.prompt_registry sync
   ```

   Ele cria `fatia-chat-system`, `fatia-chat-title`, `fatia-web-search-query`,
   `fatia-recognize-meal` e `fatia-read-label` com o rótulo `production` e o `config.code_sha` do
   texto do código. Sem rodar, o chat usa o texto do código — nada quebra.

6. Confirme mandando uma pergunta no chat: em **Tracing**, aparece `chat-chat` com a sessão igual
   ao id da conversa, tags `agent:fatia`, `client:web`/`client:app` e `model:…`, as gerações com
   tokens, custo, tempo até o primeiro token e o prompt `fatia-chat-system` com a versão, e as
   tools de registro com a entrada e a saída mascaradas (as de perfil, comunidade e equipe só com
   o tamanho em `result_chars`). Uma foto de prato aparece como `recognize-meal`.

**Ver traces.** Filtre por **Session** (id da conversa, que está na URL do chat), por tag
(`agent:staff` é o assistente da equipe, `agent:community` o agente da comunidade) ou por horário.
O `user_id` é um HMAC — para achar todos os turnos de uma pessoa, calcule-o com `hashed_user_id`
do `apps/agent/src/fatia_agent/tracing.py`. Pausas e retomadas são os eventos `pausa` e
`retomada`; avisos de log do turno, o evento `log`. O log do agente traz `trace_id=…`: cole na
busca do Langfuse para abrir o turno. Scores: `user_feedback` (👍 = 1, 👎 = 0, motivos em
metadata), `confirmation_refused` (1 recusou alguma escrita) e `tool_error` (na tool que falhou).

**Editar um prompt.** Em **Prompts**, abra o `fatia-*`, crie uma versão nova **mantendo o
`config` (`code_sha`)** e ponha nela o rótulo `production` (ou teste antes com `staging` num
agente com `LANGFUSE_PROMPT_LABEL=staging`). O agente pega a versão em até
`LANGFUSE_PROMPT_CACHE_TTL_S`. Só o trecho fixo é editável: a data, a persona e a memória são
montadas pelo turno. Versão com `code_sha` diferente do código atual é ignorada — depois de um
deploy que mudou o prompt no código, rode o `sync` de novo e refaça a edição em cima do texto
novo, se ainda fizer sentido. Versão maior que 2× o texto do código é ignorada (aviso no log do
agente). Para desligar de vez: `LANGFUSE_PROMPTS_ENABLED=false`. A `LANGFUSE_SECRET_KEY` cria
versões: se o env do agente vazar, rotacione-a (Settings → API keys).

**Rodar os experiments.** O benchmark do chat (`apps/agent/eval/chat/README.md`) vira dataset
`fatia-chat-benchmark` e experiment:

```bash
cd apps/agent
set -a && . ../../.env && set +a   # LANGFUSE_* e AI_BASE_URL/AI_API_KEY do OpenRouter
uv run python -m fatia_agent.eval.chat \
  --base-url https://openrouter.ai/api/v1 --model z-ai/glm-5.3-flash \
  --langfuse --experiment "glm-5.3 $(date +%F)" --judge-model z-ai/glm-5.3-flash
```

Em **Datasets → fatia-chat-benchmark → Runs**, cada rodada tem `checks_passed` e `check:<nome>`
por caso e, nos casos de registro de refeição, `judge_meal_logging` (0 a 1, com o motivo). O juiz
passa pelo OpenRouter como o resto da IA. Alternativa sem rodar nada local: **Evaluators → LLM as
a judge** na UI, com uma _LLM connection_ OpenAI-compatível apontada a
`https://openrouter.ai/api/v1` — ainda pelo OpenRouter.

## Avisos no celular — Expo push (ADR 033)

Os avisos da comunidade saem pela API HTTP da Expo. Sem `PUSH_ENABLED=true` a API só registra no
log o que mandaria (é o padrão no dev).

1. O app precisa do projeto EAS (`eas init`, `EAS_PROJECT_ID` no build): sem ele, Perfil →
   Notificações diz que a versão não recebe avisos.
2. Credenciais de push: no Android, a chave FCM v1 do projeto Firebase em `eas credentials`; no
   iOS, a chave APNs, que o EAS gera no primeiro build.
3. No Dokploy (estão no `docker-compose.prod.yml`): `PUSH_ENABLED=true`, e `EXPO_ACCESS_TOKEN` só
   se o projeto tiver _Enhanced Security for Push Notifications_ ligado.
4. Confirme ligando os avisos num celular e comentando, com outra conta, um post da primeira: o
   aviso chega com o app fechado, e o log da API não mostra `Push recusado`.

### Avisos no navegador — Web Push (ADR 036)

1. Gere o par de chaves uma vez: `npx web-push generate-vapid-keys`. Trocar o par desfaz todas
   as inscrições (cada navegador precisa ligar de novo).
2. No Dokploy, serviço `api` (já no `docker-compose.prod.yml`): `WEB_PUSH_VAPID_PUBLIC_KEY`,
   `WEB_PUSH_VAPID_PRIVATE_KEY` (segredo) e `WEB_PUSH_SUBJECT` (`mailto:` de quem opera).
3. Confirme em Perfil → Notificações, num Chrome de desktop: ligue "Avisos neste navegador" e
   comente, com outra conta, um post da primeira. O aviso chega com a aba fechada, e o toque abre
   o mural.
4. Recibos da Expo e janelas de agrupamento rodam sozinhos na API (15 min e 1 min). No log,
   `Recibo de push com erro: InvalidCredentials` pede revisar a chave FCM/APNs em `eas credentials`.

## Release do app nativo

O app (`apps/mobile`) não vai junto do deploy do backend — a distribuição é pelas
lojas, com ciclo próprio. O que segue é o runbook; o passo a passo de ambiente local
está em [`apps/mobile/README.md`](../apps/mobile/README.md).

### Pré-requisitos, uma vez só

| O quê                       | Onde                                 | Custo           |
| --------------------------- | ------------------------------------ | --------------- |
| Conta Expo                  | expo.dev                             | grátis          |
| `eas init` no projeto       | grava `projectId` em `app.config.ts` | —               |
| Apple Developer Program     | developer.apple.com                  | US$ 99/ano      |
| Google Play Console         | play.google.com/console              | US$ 25, uma vez |
| Application Native no Logto | console do Logto                     | —               |

**Nenhuma credencial de assinatura entra no repositório.** Certificados e keystores
são geridos pelo EAS (`eas credentials`). O `eas.json` versionado tem só perfis de
build e variáveis públicas (`EXPO_PUBLIC_*`), que vão inlinadas no bundle e são
legíveis por qualquer pessoa que baixe o app de qualquer forma.

### Perfis

| Perfil        | Para quê                              | Distribuição      | Artefato Android |
| ------------- | ------------------------------------- | ----------------- | ---------------- |
| `development` | dev client, deep link `fatia://` real | interna           | `.apk`           |
| `preview`     | testar antes de publicar              | interna           | `.apk`           |
| `production`  | loja                                  | TestFlight / Play | `.aab`           |

### Publicar

```bash
cd apps/mobile

# 1. build
eas build --profile production --platform all

# 2. enviar para as lojas
eas submit --profile production --platform ios      # → TestFlight
eas submit --profile production --platform android  # → faixa interna do Play
```

`autoIncrement` no perfil de produção cuida do build number; a versão que a pessoa
vê é a `version` do `app.config.ts`, e sobe junto do resto do monorepo.

### Antes de apertar o botão

- [ ] `pnpm --filter @fatia/mobile typecheck lint test build` passando
- [ ] Redirect URI da Application Native do Logto conferido — errar aqui só aparece
      no primeiro login em produção, depois do app já instalado
- [ ] `EXPO_PUBLIC_LOGTO_AUDIENCE` idêntico ao `LOGTO_AUDIENCE` da API, inclusive
      barra final: o Logto faz match exato e recusa com `invalid_target`
- [ ] Apagar conta funciona de dentro do app — Apple e Google **rejeitam** app que
      permite criar conta e não permite apagá-la
- [ ] Conta de revisão das lojas criada ou atualizada com `pnpm store:review-account`
      (ver [TESTAR_O_APP.md §7](./TESTAR_O_APP.md#7-conta-de-revisão-das-lojas)) e a senha
      colada no formulário de cada loja
- [ ] [Auditoria de paridade](./MOBILE_PARITY.md) sem linha pendente

### Quando um build quebra e o backend não

O app instalado continua falando com a API antiga. Mudança quebrando contrato na API
derruba **todas as versões já instaladas**, que não atualizam sozinhas como o PWA. Na
prática: a API não pode remover campo nem endpoint sem antes checar a versão mínima
em circulação.

## Checklist trimestral

- [ ] Drill de restore executado e anotado abaixo
- [ ] `BACKUP_PASSPHRASE` confirmada fora do VPS
- [ ] Log de backup sem falhas nos últimos 90 dias
- [ ] Ping de sucesso recebido nos últimos 7 dias (monitor `fatia-backup` em **up**) — um monitor
      parado em "pending" há semanas significa que o backup não roda desde então
- [ ] Validade dos certificados TLS
- [ ] Espaço em disco no host
- [ ] Backups offsite presentes e dentro da retenção configurada

## Histórico de drills

Preencher a cada execução. Uma linha vazia aqui significa que o backup **nunca foi testado**.

| Data       | Executado por | Backup usado                         | Tempo até restaurado | Resultado                                                           |
| ---------- | ------------- | ------------------------------------ | -------------------- | ------------------------------------------------------------------- |
| 01/08/2026 | Thiago        | dump do offsite (R2), do `backup.sh` | não cronometrado     | ✅ Restaurado e **dados conferidos** — primeiro drill, na Hostinger |

> O tempo não foi cronometrado nesta execução. Anote-o nas próximas: é o único dado da tabela que
> não dá para reconstruir depois, e é ele que diz quanto tempo o "Cenário 1 — perda total do VPS"
> realmente leva. Sem esse número, o roteiro do cenário 1 tem passos mas não tem duração.
