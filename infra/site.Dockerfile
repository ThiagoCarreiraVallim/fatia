# syntax=docker/dockerfile:1.7
# Site institucional + landing do conector (apps/site).
#
# Astro em modo estático: o build cospe HTML/CSS/fontes em `dist/` e o runtime é
# só nginx. Não há Node em produção, e nenhuma página envia JS ao cliente —
# não existe ilha interativa no site.

# ---------- Base ----------
FROM node:24-alpine AS base
# `npm i -g` em vez de corepack: o corepack saiu da distribuição do Node a
# partir da 25 e já está deprecado na 24. Assim o salto para a 26, quando ela
# virar LTS, é só trocar o número da tag.
RUN npm install -g pnpm@9.0.0
WORKDIR /app

# ---------- Deps ----------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/site/package.json apps/site/
# @fatia/design (tokens, ícones, contraste) também é consumido como source.
COPY packages/design/package.json packages/design/
RUN pnpm install --frozen-lockfile --filter @fatia/site...

# ---------- Build ----------
FROM base AS build
ENV ASTRO_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/site/node_modules ./apps/site/node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/site ./apps/site
COPY packages/design ./packages/design

# O site é estático: não há env em runtime, o domínio entra no HTML durante o
# build. Vem do ${DOMAIN} do compose.
ARG PUBLIC_DOMAIN=fat.ia.br
ENV PUBLIC_DOMAIN=${PUBLIC_DOMAIN}
# Preços do PRO na página /pro: vêm do BILLING_PRO_*_CENTS do compose, o mesmo da API.
ARG PUBLIC_PRO_MONTHLY_CENTS=1990
ARG PUBLIC_PRO_YEARLY_CENTS=17900
ENV PUBLIC_PRO_MONTHLY_CENTS=${PUBLIC_PRO_MONTHLY_CENTS}
ENV PUBLIC_PRO_YEARLY_CENTS=${PUBLIC_PRO_YEARLY_CENTS}
# O resto dos preços e os contatos do site (#415); vazios escondem o que depende deles.
ARG PUBLIC_SEAT_MONTHLY_CENTS=1490
ARG PUBLIC_PRO_TRIAL_DAYS=7
ARG PUBLIC_APP_STORE_URL=
ARG PUBLIC_PLAY_STORE_URL=
ARG PUBLIC_SUPPORT_EMAIL=
ARG PUBLIC_SUPPORT_WHATSAPP_URL=
ARG PUBLIC_COMPANY_NAME=
ARG PUBLIC_COMPANY_CNPJ=
ENV PUBLIC_SEAT_MONTHLY_CENTS=${PUBLIC_SEAT_MONTHLY_CENTS} PUBLIC_PRO_TRIAL_DAYS=${PUBLIC_PRO_TRIAL_DAYS} \
    PUBLIC_APP_STORE_URL=${PUBLIC_APP_STORE_URL} PUBLIC_PLAY_STORE_URL=${PUBLIC_PLAY_STORE_URL} \
    PUBLIC_SUPPORT_EMAIL=${PUBLIC_SUPPORT_EMAIL} PUBLIC_SUPPORT_WHATSAPP_URL=${PUBLIC_SUPPORT_WHATSAPP_URL} \
    PUBLIC_COMPANY_NAME=${PUBLIC_COMPANY_NAME} PUBLIC_COMPANY_CNPJ=${PUBLIC_COMPANY_CNPJ}

RUN pnpm --filter @fatia/site build

# ---------- Runner ----------
FROM nginx:1.29-alpine AS runner

COPY infra/site.nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/site/dist /usr/share/nginx/html

# `127.0.0.1`, nunca `localhost`. O entrypoint do nginx só acrescenta
# `listen [::]:80` quando o default.conf bate com o checksum do pacote — como
# substituímos o arquivo, ele pula esse passo e o nginx fica só em IPv4. O
# /etc/hosts do container resolve `localhost` para `::1` também, e o wget do
# BusyBox tenta IPv6 primeiro e falha sem cair para IPv4. Resultado: o site
# servia normalmente e o healthcheck reprovava.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1

EXPOSE 80
