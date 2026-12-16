"""Superfície HTTP do agente.

Duas rotas de diagnóstico (`/health`, `/capabilities`) e quatro de inferência:
`/recognize-meal` (#139), `/read-label` (#375), `/chat` (#248, ADR 023), `/title` e `/transcribe`
(#141). O que a superfície estabelece é o **contrato de erro**: todo
`AIProviderError`, todo `McpError` e todo corpo inválido viram um envelope
`{"error": {"code", "message"}}` com um `code` estável, que é o que o NestJS
traduz para o cliente cair no caminho manual.

No `/chat` isso vale para **toda** recusa anterior ao primeiro byte, sem
exceção — credencial do agente, corpo inválido, Bearer recusado pelo `/mcp`,
retomada que não responde à pausa pendente (409). As recusas de formato de
imagem e de áudio do `/recognize-meal` e do `/transcribe` continuam como
`HTTPException`: são o contrato da #139, e o NestJS as traduz por status.

As quatro rotas de inferência são autenticadas por segredo compartilhado com o
`apps/api` — ver `settings.agent_auth_unavailable_reason`. É a fronteira de
custo: rota que dispara inferência paga não pode ser anônima (ADR 018).

**A identidade do usuário é exigência de uma rota e ausência deliberada nas
outras**, e a diferença é o que cada uma precisa alcançar:

- `/recognize-meal`, `/title` e `/transcribe` **não** recebem identidade. Olham
  uma foto, um texto ou um áudio e devolvem sugestão; não falam com o banco nem
  com o `/mcp`. Um Bearer de usuário ali só aumentaria o estrago de um
  comprometimento, sem comprar nada.
- `/chat` **exige** o Bearer do usuário, o encaminha ao `/mcp` e deriva dele o
  dono da conversa (`get_me`), nunca do corpo. É a inversão registrada na ADR
  021, e ela não é conveniência: é a única forma de o agente alcançar dado sem
  ganhar credencial de domínio — o que criaria um **segundo** ponto de
  isolamento por `userId`, num serviço em outra linguagem e sem os testes que
  protegem o primeiro (ADR 010 e ADR 015).

O `/chat` lê e escreve em três camadas (ADR 022) e **tem estado**: o grafo
pausa em `interrupt()` — confirmar uma escrita, responder a `ask_user`, pedir
mais orçamento — e a thread `{userId}:{conversationId}` espera no checkpointer
do schema `agent_checkpoint` (ADR 023). O que o checkpointer grava é o estado
da conversa; o Bearer e o provedor viajam no runtime context, que não é
serializado, e a foto do turno entra só no prompt, com uma marca no estado.
"""

import base64
import binascii
import json
import logging
import secrets
import uuid
from collections.abc import AsyncGenerator, AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, Any, Literal

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import UUID4, BaseModel, Field, model_validator

from . import __version__
from .allowed_models import unreviewed_host_reason, unreviewed_models, usable_models
from .audio_duration import audio_duration_seconds
from .chat import (
    Checkpointer,
    ContextoDoTurno,
    GrafoDaConversa,
    McpClient,
    auto_writable,
    build_mcp_client,
    camada_restrita,
    interrupcao_pendente,
    montar_grafo,
    sem_desligadas,
    stream_chat_events,
    thread_da_conversa,
    todas_permitidas,
    web,
)
from .chat.errors import (
    McpError,
    McpNotConfigured,
    McpRefused,
    McpResponseUnparseable,
    McpTimeout,
    McpUnauthenticated,
    McpUnauthorized,
    McpUnreachable,
)
from .chat.graph import MAX_CARACTERES_POR_MENSAGEM
from .chat.state import FotoDoTurno
from .chat.titulo import gerar_titulo
from .http_pool import SharedTransport
from .prompt_registry import PromptRef, resolve_prompt, warm_up
from .providers import build_provider
from .providers.base import TextCapability, Usage
from .providers.errors import (
    AgentKeyRejected,
    AIEndpointNotAllowed,
    AIModelNotAllowed,
    AIProviderError,
    AIProviderNotConfigured,
    AIProviderRefused,
    AIProviderTimeout,
    AIResponseTruncated,
    AIResponseUnparseable,
)
from .recognition import MEDIA_TYPES_ACEITOS, read_label, recognize_meal
from .settings import (
    AgentSettings,
    agent_auth_unavailable_reason,
    ai_unavailable_reason,
    endpoint_host,
)
from .staff import StaffToolClient, StaffTurn, run_staff_turn, staff_api_base
from .staff.loop import StaffTurnInterrupted, summed_usage
from .tracing import (
    NOOP_TRACE,
    TracedProvider,
    TracedTools,
    bound,
    install_logging,
    record_feedback,
    record_generation,
    shutdown_langfuse,
    start_turn_trace,
)

# Quem pediu a chamada (#546), já como HMAC: o `apps/api` calcula o mesmo pseudônimo que o
# chat usa (`tracing.hashed_user_id`), e o id cru não viaja. Não é credencial e não decide
# nada — é o agrupamento por pessoa no painel. Fora do formato (32 hex), é ignorado — sem
# `max_length` aqui: um header longo demais derrubaria a foto com 422 por causa do painel.
TraceUserHeader = Annotated[str | None, Header(alias="X-Fatia-Trace-User")]
# De onde a pessoa fala (`web` ou `app`), só para tag do trace. Header, e não corpo: o corpo do
# `/chat` recusa campo desconhecido, e um `apps/api` novo na frente de um agente velho derrubaria
# o chat durante o deploy.
ClientHeader = Annotated[str | None, Header(alias="X-Fatia-Client", max_length=8)]

# Teto do lado do agente. O `apps/api` já corta antes (é ele quem fala com o
# aparelho), mas quem gasta a inferência é este serviço, e um teto que só existe
# no chamador não é teto.
MAX_IMAGEM_BYTES = 4 * 1024 * 1024


class RecognizeMealRequest(BaseModel):
    """Foto em base64. **Nenhum campo de identidade** — ver o docstring do módulo."""

    model_config = {"extra": "forbid"}

    image_base64: str = Field(min_length=1)
    media_type: str = "image/jpeg"


class TitleRequest(BaseModel):
    """A primeira mensagem de uma conversa. Sem identidade: é só texto a nomear."""

    model_config = {"extra": "forbid"}

    text: Annotated[str, Field(min_length=1, max_length=MAX_CARACTERES_POR_MENSAGEM)]


class FeedbackRequest(BaseModel):
    """O voto da pessoa numa resposta, para o score do trace (ADR 034).

    Sem o comentário livre: ele pode trazer dado de saúde, e o Langfuse só
    precisa do sinal e dos motivos fechados.
    """

    model_config = {"extra": "forbid", "populate_by_name": True}

    run_id: Annotated[str, Field(alias="runId", min_length=1, max_length=64)]
    review: Annotated[str | None, Field(pattern="^(like|dislike)$")] = None
    reasons: Annotated[list[Annotated[str, Field(max_length=40)]], Field(max_length=10)] = []


class ChatMessage(BaseModel):
    """Uma fala já gravada pelo `apps/api`, para semear uma thread fria.

    **Sem teto de tamanho aqui**, ao contrário de `message`: o histórico carrega
    a resposta do modelo, e o tamanho dela não é de ninguém. Quem limita é o
    grafo, cortando na montagem do prompt — ver `MAX_CARACTERES_POR_MENSAGEM`.
    """

    model_config = {"extra": "forbid"}

    role: Annotated[str, Field(pattern="^(user|assistant)$")]
    content: Annotated[str, Field(min_length=1)]


class ChatMemory(BaseModel):
    """Uma anotação que a pessoa pediu para o assistente lembrar (`UserMemory`)."""

    model_config = {"extra": "forbid"}

    id: Annotated[str, Field(min_length=1, max_length=64)]
    content: Annotated[str, Field(min_length=1, max_length=500)]


_NOME_DE_TOOL = Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[a-z][a-z0-9_]*$")]


class ChatToolModes(BaseModel):
    """O modo da IA por categoria (ADR 039, #385), já traduzido em nomes de tool pelo `apps/api`.

    `off`: saem do catálogo deste turno (categoria Desligada). `auto`: gravam sem cartão,
    com o `/mcp` conferindo de novo o modo, os tetos e o "nunca automático".
    """

    model_config = {"extra": "forbid"}

    auto: Annotated[list[_NOME_DE_TOOL], Field(default_factory=list, max_length=200)]
    off: Annotated[list[_NOME_DE_TOOL], Field(default_factory=list, max_length=200)]


class ChatPersona(BaseModel):
    """O agente da comunidade nesta conversa (Fase 7c, ADR 031).

    Os limites são os do `apps/api` (`group-agent.service.ts`), repetidos aqui
    porque a garantia não pode depender de quem chama: o nome vai numa frase do
    prompt, fora de cerca, e não pode trazer quebra de linha nem `<`/`>`.
    """

    model_config = {"extra": "forbid", "populate_by_name": True}

    group_id: Annotated[UUID4, Field(alias="groupId")]
    name: Annotated[str, Field(min_length=2, max_length=40, pattern=r"^[^\x00-\x1f\x7f<>]+$")]
    community: Annotated[str, Field(min_length=1, max_length=120)]
    instructions: Annotated[str, Field(max_length=2000)] = ""

    def para_o_prompt(self) -> dict[str, str]:
        return {
            "groupId": str(self.group_id),
            "name": self.name,
            "community": self.community,
            "instructions": self.instructions,
        }


logger = logging.getLogger(__name__)

MAX_FOTOS_POR_MENSAGEM = 3

# O ditado é curto por natureza: dois minutos de opus mal passam de 1 MB, e dois de AAC a
# 128 kbps (o app) ficam perto de 2 MB. O teto de bytes protege a memória do processo.
MAX_AUDIO_BYTES = 4 * 1024 * 1024
# O custo protege outro teto (#488): a transcrição é cobrada em tokens de áudio, proporcionais à
# duração, e 4 MB de opus a 6 kbps são 90 minutos. O app para em 120 s e a web também; a folga é
# para o fim do contêiner, que passa um pouco do que foi gravado. Ver `audio_duration`.
MAX_AUDIO_SECONDS = 150
AUDIO_ACEITO = frozenset(
    {
        "audio/webm",
        "audio/ogg",
        "audio/mp4",
        "audio/x-m4a",
        "audio/aac",
        "audio/mpeg",
        "audio/wav",
        "audio/x-wav",
    }
)


class ChatPhoto(BaseModel):
    """Uma foto do turno, em base64, **já sem EXIF** — removido no aparelho (ADR 020)."""

    model_config = {"extra": "forbid", "populate_by_name": True}

    media_type: Annotated[str, Field(alias="mediaType")]
    data: Annotated[str, Field(min_length=1)]


class ChatResume(BaseModel):
    """A resposta a uma pausa: qual pausa (`interruptId`) e o que a pessoa disse.

    O id não é enfeite. Sem ele, uma resposta dada a uma pergunta barata poderia
    ser reenviada contra uma confirmação de escrita — o grafo retomaria a pausa
    que estivesse pendente, fosse qual fosse. Ver `chat_route`.
    """

    model_config = {"extra": "forbid", "populate_by_name": True}

    interrupt_id: Annotated[str, Field(alias="interruptId", min_length=1, max_length=200)]
    value: Any = None


class ChatRequest(BaseModel):
    """Um turno novo (`message`) **ou** a retomada de uma pausa (`resume`).

    **Nenhum campo de identidade.** O Bearer vem no header, e o dono da conversa
    sai dele (`get_me`), não do corpo: `extra: "forbid"` recusa qualquer campo
    inventado, e um token ou um `userId` no corpo acabariam em log de requisição
    e em relatório de validação (ADR 021 e 023).

    `conversationId` é gerado pelo PWA na primeira mensagem, e é ele que torna
    a conversa retomável: uma thread com id inventado aqui não teria como
    receber a resposta a uma pergunta.

    `history` é o que o `apps/api` tem gravado. Só é lido quando a thread está
    fria — ver `hidratar` em `chat/graph.py`.
    """

    model_config = {"extra": "forbid", "populate_by_name": True}

    conversation_id: Annotated[UUID4, Field(alias="conversationId")]
    message: Annotated[str | None, Field(min_length=1, max_length=MAX_CARACTERES_POR_MENSAGEM)] = (
        None
    )
    resume: ChatResume | None = None
    history: Annotated[list[ChatMessage], Field(default_factory=list)]
    # O teto é o mesmo do `apps/api`: acima disso a memória deixa de ser
    # "o que importa lembrar" e vira um segundo histórico no prompt.
    memories: Annotated[list[ChatMemory], Field(default_factory=list, max_length=50)]
    # O fuso do perfil, que o `apps/api` já conhece — vira a data de hoje no
    # prompt. Não é identidade: o nome de um fuso é grosso demais para apontar
    # para alguém.
    timezone: str | None = None
    # Sem persona é o assistente da Fatia. Quem decide qual comunidade, e se a
    # pessoa ainda é dela, é o `apps/api`, a cada turno.
    persona: ChatPersona | None = None
    # Vivem só neste turno: o checkpoint recebe uma marca no lugar (ver
    # `FotoDoTurno` em `chat/state.py`).
    photos: Annotated[
        list[ChatPhoto], Field(default_factory=list, max_length=MAX_FOTOS_POR_MENSAGEM)
    ]
    # A busca na web (#384): o `apps/api` decide a cada turno pela preferência e pelo aceite
    # da pessoa. Ausente é desligada — quem não diz, não liga.
    web_search: Annotated[Literal["off", "ask", "on"], Field(alias="webSearch")] = "off"
    # O modo por categoria (#385). Ausente é "Perguntar antes" em tudo — o default da ADR 039.
    tool_modes: Annotated[ChatToolModes | None, Field(alias="toolModes")] = None
    # O token do turno aberto no `apps/api` (#385): volta no header da gravação automática, e o
    # `/mcp` só a aceita de um turno ativo desta conversa. Ausente, nada grava sem o OK.
    run_token: Annotated[str | None, Field(alias="runToken", min_length=1, max_length=64)] = None

    @model_validator(mode="after")
    def _um_dos_dois(self) -> "ChatRequest":
        if (self.message is None) == (self.resume is None):
            raise ValueError("envie 'message' (turno novo) ou 'resume' (resposta a uma pausa)")
        if self.photos and self.message is None:
            raise ValueError("foto só acompanha uma mensagem nova, não a resposta a uma pausa")
        return self


# 503: falta configuração nossa. 504: o provedor demorou. 502: o provedor
# respondeu, mas mal. Todos são "tente de novo ou registre manualmente".
_STATUS_BY_ERROR: dict[type[AIProviderError], int] = {
    AIProviderNotConfigured: 503,
    # 401, e não 503: quem chamou **tem** como consertar — mandando a chave
    # combinada. É o `apps/api` provando que é ele (ADR 018).
    AgentKeyRejected: 401,
    # Também 503, e também "configuração nossa": o modelo apontado, ou o host
    # para onde os bytes iriam, não passou por revisão de privacidade. O `code`
    # é que separa os três para quem opera — são três correções diferentes.
    AIModelNotAllowed: 503,
    AIEndpointNotAllowed: 503,
    AIProviderTimeout: 504,
    AIProviderRefused: 502,
}

# Mesmo envelope, outra dependência. 401 quando o problema é o token de quem
# chamou (dele, e resolvível por login); 503 quando é configuração nossa; 504 no
# tempo; 502 quando o nosso próprio `/mcp` respondeu mal.
_STATUS_BY_MCP_ERROR: dict[type[McpError], int] = {
    McpUnauthenticated: 401,
    McpUnauthorized: 401,
    McpNotConfigured: 503,
    McpTimeout: 504,
    McpUnreachable: 502,
    McpRefused: 502,
}


class StaffGroup(BaseModel):
    id: UUID4
    name: str = Field(max_length=120)


class StaffViewer(BaseModel):
    name: str = Field(default="", max_length=120)
    role: Literal["OWNER", "ADMIN", "PROFESSIONAL"]


class StaffHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=20_000)


class StaffChatRequest(BaseModel):
    """O que o `apps/api` manda ao `/staff-chat` (#411)."""

    conversation_id: UUID4 = Field(alias="conversationId")
    group: StaffGroup
    viewer: StaffViewer
    timezone: str = Field(default="America/Sao_Paulo", max_length=64)
    history: list[StaffHistoryItem] = Field(default_factory=list, max_length=40)
    message: str = Field(min_length=1, max_length=2000)


def create_app(settings: AgentSettings | None = None) -> FastAPI:
    resolved = settings if settings is not None else AgentSettings()
    checkpointer = Checkpointer(resolved.agent_checkpoint_database_url)
    # O gateway mantém conexão ociosa por minutos; o Node do `apps/api` fecha a
    # dele em 5 s (`keepAliveTimeout` padrão). Abaixo disso, o socket reusado
    # nunca é um que o outro lado acabou de fechar.
    provider_transport = SharedTransport(keepalive_expiry_s=30.0)
    mcp_transport = SharedTransport(keepalive_expiry_s=4.0)
    staff_transport = SharedTransport(keepalive_expiry_s=4.0)
    grafos: list[GrafoDaConversa] = []

    async def compiled_graph() -> GrafoDaConversa:
        """O grafo do processo, compilado com o checkpointer na primeira conversa."""
        if not grafos:
            grafos.append(montar_grafo(await checkpointer.get()))
        return grafos[0]

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
        install_logging(stream=True)
        await checkpointer.warm_up()
        # Em segundo plano: o primeiro turno já acha os prompts do Langfuse no cache.
        warm_up(resolved)
        yield
        await checkpointer.close()
        await provider_transport.shutdown()
        await mcp_transport.shutdown()
        await staff_transport.shutdown()
        shutdown_langfuse()

    app = FastAPI(title="Fatia Agent", version=__version__, lifespan=lifespan)

    @app.exception_handler(AIProviderError)
    async def _ai_error_handler(_request: Request, exc: AIProviderError) -> JSONResponse:
        status = next(
            (code for kind, code in _STATUS_BY_ERROR.items() if isinstance(exc, kind)), 502
        )
        return JSONResponse(
            status_code=status,
            content={"error": {"code": exc.code, "message": exc.message}},
        )

    @app.exception_handler(McpError)
    async def _mcp_error_handler(_request: Request, exc: McpError) -> JSONResponse:
        """Handler próprio, e não um `except` compartilhado com o do provedor.

        As duas famílias não herdam uma da outra de propósito (ver
        `chat/errors.py`): tratar um 401 do nosso `/mcp` como "o provedor de IA
        está fora do ar" mandaria quem opera olhar o gateway quando o problema é
        o token de quem está conversando.
        """
        status = next(
            (code for kind, code in _STATUS_BY_MCP_ERROR.items() if isinstance(exc, kind)), 502
        )
        return JSONResponse(
            status_code=status,
            content={"error": {"code": exc.code, "message": exc.message}},
        )

    @app.exception_handler(RequestValidationError)
    async def _validacao_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
        """Corpo inválido no mesmo envelope — e **sem o corpo recusado dentro**.

        O default do FastAPI devolve `{"detail": [...]}`, e cada item traz um
        campo `input` com o valor que ele recusou. Num chat, esse valor é a
        conversa: o corpo do 422 devolvia o histórico inteiro, verbatim, para o
        NestJS ler e provavelmente logar. Isso é dado de saúde
        (`docs/DATA_RETENTION.md`) num lugar que nenhum documento descreve — a
        #214 de novo, por outra porta.

        Sai `loc` (qual campo) e `msg` (qual regra), que é o que quem chamou
        precisa para corrigir. Nada de `input` e nada de `ctx`.
        """
        problemas = [
            f"{'.'.join(str(parte) for parte in erro.get('loc', ()))}: {erro.get('msg', '')}"
            for erro in exc.errors()
        ]
        # Um corpo com 40 mensagens erradas geraria 40 linhas; quem conserta lê
        # as primeiras e o resto é a mesma coisa.
        resumo = "; ".join(problemas[:3])
        if len(problemas) > 3:
            resumo += f" (e mais {len(problemas) - 3})"
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "INVALID_REQUEST",
                    "message": f"O corpo da requisição não é válido — {resumo}.",
                }
            },
        )

    @app.get("/health")
    async def health() -> dict[str, object]:
        """Sempre 200 — inclusive sem provedor configurado.

        O agente sem IA é um serviço saudável que não faz inferência, não um
        serviço quebrado: o produto inteiro continua funcionando pelo caminho
        manual. Um /health vermelho aqui faria o orquestrador reiniciar em loop
        um container que está exatamente como deveria.
        """
        reason = ai_unavailable_reason(resolved)
        return {
            "status": "ok",
            "version": __version__,
            "ai": {
                "configured": reason is None,
                "reason": reason,
                # Por que o destino recusa, quando recusa. Separado de
                # `unreviewed_models` porque é um fato só, não um por
                # capacidade: se o host não passou pela revisão, nenhuma
                # capacidade envia nada, por melhor que seja o nome do modelo.
                "unreviewed_host": unreviewed_host_reason(resolved.ai_base_url),
                # Capacidade → por que o modelo dela recusa. Aparece aqui para o
                # operador ver a recusa antes do primeiro 503 de um usuário: a
                # troca de `AI_MODEL_*` no painel é silenciosa por natureza.
                "unreviewed_models": unreviewed_models(resolved),
            },
            # Em memória, uma pausa do chat não sobrevive a um restart (ADR 023).
            # `reachable` é o `SELECT 1` de verdade: o healthcheck do compose lê
            # o status, e o operador lê aqui se é o banco que está fora.
            "checkpointer": {
                "persistent": checkpointer.persistente,
                "reachable": await checkpointer.ping(),
            },
        }

    @app.get("/capabilities")
    async def capabilities() -> dict[str, object]:
        """Quais capacidades estão atendidas e por qual modelo.

        Levanta `AIProviderNotConfigured` quando o provedor não pode ser montado
        — é a degradação explícita da ADR 015, com código e mensagem acionável.
        """
        build_provider(resolved)
        return {
            # Só o host: a rota é anônima e o path de um gateway carrega id de
            # conta e nome do gateway. Ver `settings.endpoint_host`.
            "provider_host": endpoint_host(resolved.ai_base_url),
            # Modelo não revisado sai como ausente, não como configurado: a rota
            # anuncia o que a próxima chamada vai aceitar. Anunciar um modelo que
            # `_require_model` recusaria faria o erro aparecer longe da causa.
            "capabilities": usable_models(resolved),
        }

    @app.post("/recognize-meal")
    async def recognize_meal_route(
        payload: RecognizeMealRequest,
        x_fatia_agent_key: Annotated[str | None, Header()] = None,
        trace_user: TraceUserHeader = None,
    ) -> dict[str, object]:
        """Foto de refeição → alimentos candidatos (#139), e o que a chamada custou.

        **Não grava nada e não devolve refeição.** O que sai daqui é sugestão: a
        gravação continua sendo o caminho manual do `apps/api`, que é o que faz da
        tela de confirmação a única forma de registrar, e não uma disciplina.

        Devolve `usage` como o `/title` e o `/transcribe`: é com ele que o
        `apps/api` precifica a foto. Sem ele, cada foto entrava como custo não
        medido, e a tolerância desses custos é da instância inteira.

        A imagem vive em memória e morre com a requisição — ADR 004.
        """
        _exigir_credencial(resolved, x_fatia_agent_key)

        imagem = _decodificar_imagem(payload.image_base64, payload.media_type, "image_base64")

        provider = build_provider(resolved, transport=provider_transport)
        prompt = resolve_prompt(resolved, "fatia-recognize-meal")
        try:
            medido = await recognize_meal(
                provider, imagem, media_type=payload.media_type, prompt=prompt.text
            )
        except AIProviderError as erro:
            _trace_photo_error(resolved, "recognize-meal", erro, trace_user, prompt)
            raise
        finally:
            await provider.aclose()
        _trace_photo(
            resolved,
            "recognize-meal",
            medido.meal.model_dump(),
            medido.usage,
            trace_user,
            prompt,
            payload.media_type,
        )
        return {**medido.meal.model_dump(), "usage": _usage_body(medido.usage)}

    @app.post("/read-label", response_model=None)
    async def read_label_route(
        payload: RecognizeMealRequest,
        x_fatia_agent_key: Annotated[str | None, Header()] = None,
        trace_user: TraceUserHeader = None,
    ) -> dict[str, object] | JSONResponse:
        """Foto da tabela nutricional → valores para conferir (#375).

        Mesmo corpo, mesma credencial e mesmo silêncio de identidade do
        `/recognize-meal`. Não grava nada e a imagem morre com a requisição.
        """
        _exigir_credencial(resolved, x_fatia_agent_key)

        imagem = _decodificar_imagem(payload.image_base64, payload.media_type, "image_base64")

        provider = build_provider(resolved, transport=provider_transport)
        prompt = resolve_prompt(resolved, "fatia-read-label")
        try:
            medido = await read_label(
                provider, imagem, media_type=payload.media_type, prompt=prompt.text
            )
        except AIResponseUnparseable as erro:
            _trace_photo_error(resolved, "read-label", erro, trace_user, prompt)
            # Mesmo envelope do handler, mais o consumo: a chamada aconteceu e conta
            # na cota da pessoa, com ou sem rótulo legível.
            return JSONResponse(
                status_code=502,
                content={
                    "error": {"code": erro.code, "message": erro.message},
                    "usage": _usage_body(getattr(erro, "usage", None)),
                },
            )
        except AIProviderError as erro:
            _trace_photo_error(resolved, "read-label", erro, trace_user, prompt)
            raise
        finally:
            await provider.aclose()
        _trace_photo(
            resolved,
            "read-label",
            medido.label.model_dump(),
            medido.usage,
            trace_user,
            prompt,
            payload.media_type,
        )
        return {"label": medido.label.model_dump(), "usage": _usage_body(medido.usage)}

    @app.post("/staff-chat", response_model=None)
    async def staff_chat_route(
        payload: StaffChatRequest,
        x_fatia_agent_key: Annotated[str | None, Header()] = None,
        authorization: Annotated[str | None, Header()] = None,
        trace_user: TraceUserHeader = None,
    ) -> dict[str, object] | JSONResponse:
        """Um turno do assistente da equipe (#411). Resposta inteira, sem SSE.

        As mesmas duas credenciais do `/chat`: a chave diz que é o `apps/api`, o
        Bearer diz em nome de quem as tools rodam. A comunidade e a conversa vêm
        do corpo que a API montou; o modelo nunca as escolhe.
        """
        _exigir_credencial(resolved, x_fatia_agent_key)
        bearer = _exigir_bearer(authorization)
        base = staff_api_base(resolved)
        if base is None:
            raise HTTPException(status_code=503, detail="MCP_BASE_URL não está configurada.")
        provider = build_provider(resolved, transport=provider_transport)
        tools = StaffToolClient(
            base_url=base,
            bearer=bearer,
            group_id=str(payload.group.id),
            conversation_id=str(payload.conversation_id),
            timeout_s=resolved.mcp_timeout_s,
            transport=staff_transport,
        )
        run_id = uuid.uuid4().hex
        trace = start_turn_trace(
            resolved,
            run_id=run_id,
            user_id=None,
            user_hash=trace_user,
            conversation_id=str(payload.conversation_id),
            kind="staff",
            message=payload.message,
            model=resolved.ai_model_text,
            conversation_type="staff",
        )
        try:
            try:
                with bound(trace):
                    feito = await run_staff_turn(
                        provider
                        if trace is NOOP_TRACE
                        else TracedProvider(provider, trace, model=resolved.ai_model_text),
                        tools if trace is NOOP_TRACE else TracedTools(tools, trace),
                        StaffTurn(
                            group_name=payload.group.name,
                            viewer_name=payload.viewer.name,
                            viewer_role=payload.viewer.role,
                            timezone=payload.timezone,
                            history=[m.model_dump() for m in payload.history],
                            message=payload.message,
                        ),
                    )
            except StaffTurnInterrupted as erro:
                trace.finish(
                    status="error", error_code=erro.cause.code, error_message=erro.cause.message
                )
                # O erro do provedor, com o custo dos passos que já rodaram: o
                # `apps/api` o lança na cota mesmo sem resposta (revisão do #513).
                status = next(
                    (c for kind, c in _STATUS_BY_ERROR.items() if isinstance(erro.cause, kind)),
                    502,
                )
                return JSONResponse(
                    status_code=status,
                    content={
                        "error": {"code": erro.cause.code, "message": erro.cause.message},
                        "usage": _usage_body(summed_usage(erro.usage)),
                    },
                )
        except Exception as erro:
            trace.finish(
                status="error",
                error_code=str(getattr(erro, "code", type(erro).__name__)),
                error_message=getattr(erro, "message", None),
            )
            raise
        finally:
            await tools.aclose()
            await provider.aclose()
        trace.finish(status="completed", output=feito.text)
        return {
            "text": feito.text,
            "steps": [
                {"tool": p.tool, "label": p.label, "ok": p.ok, "card": p.card} for p in feito.steps
            ],
            "usage": [_usage_body(u) for u in feito.usage],
        }

    @app.post("/title")
    async def title_route(
        payload: TitleRequest,
        x_fatia_agent_key: Annotated[str | None, Header()] = None,
        trace_user: TraceUserHeader = None,
    ) -> dict[str, object]:
        """O nome da conversa. Nunca falha por causa do modelo — ver `chat/titulo.py`.

        Sem Bearer, como o `/recognize-meal`: nomear um texto não alcança dado
        nenhum, e um token de usuário aqui só aumentaria o estrago de um
        comprometimento. A chave do agente continua exigida — é inferência paga.
        """
        _exigir_credencial(resolved, x_fatia_agent_key)
        provider = build_provider(resolved, transport=provider_transport)
        prompt = resolve_prompt(resolved, "fatia-chat-title")
        try:
            gerado = await gerar_titulo(provider, payload.text, system=prompt.text)
        finally:
            await provider.aclose()
        usage = gerado.usage
        record_generation(
            resolved,
            name="titulo",
            model=usage.model if usage else resolved.ai_model_text,
            input=payload.text,
            output=gerado.titulo,
            usage={
                "input": usage.input_units if usage else None,
                "output": usage.output_units if usage else None,
            },
            cost_usd=usage.cost_usd if usage else None,
            user_hash=trace_user,
            tags=["api"],
            prompt=prompt if prompt.client is not None else None,
        )
        return {"title": gerado.titulo, "usage": _usage_body(usage)}

    @app.post("/transcribe", response_model=None)
    async def transcribe_route(
        request: Request,
        content_type: Annotated[str | None, Header()] = None,
        x_fatia_agent_key: Annotated[str | None, Header()] = None,
        trace_user: TraceUserHeader = None,
    ) -> dict[str, object] | JSONResponse:
        """Ditado do chat (#141): o áudio cru no corpo, o texto de volta.

        Não grava nada e não envia nada: o texto volta para o campo de mensagem,
        e é a pessoa quem decide mandar. Sem Bearer, como o `/title` — transcrever
        não alcança dado nenhum. O áudio vive em memória e morre com a requisição
        (ADR 020).
        """
        _exigir_credencial(resolved, x_fatia_agent_key)
        media_type = (content_type or "").split(";")[0].strip().lower()
        if media_type not in AUDIO_ACEITO:
            raise HTTPException(
                status_code=415,
                detail=(
                    f"Content-Type '{media_type or 'ausente'}' não é aceito. "
                    f"Use um de: {', '.join(sorted(AUDIO_ACEITO))}."
                ),
            )
        audio = await _ler_audio(request)
        if not audio:
            raise HTTPException(status_code=400, detail="O corpo veio sem áudio.")
        _exigir_duracao_do_ditado(audio, media_type)

        provider = build_provider(resolved, transport=provider_transport)
        try:
            transcricao = await provider.transcribe(audio, media_type=media_type)
        except AIProviderError as erro:
            record_generation(
                resolved,
                name="transcricao",
                model=resolved.ai_model_transcription or resolved.ai_model_text,
                input={"media_type": media_type, "bytes": len(audio)},
                output=None,
                user_hash=trace_user,
                tags=["api"],
                error_code=erro.code,
                error_message=erro.message,
            )
            if not isinstance(erro, AIResponseUnparseable | AIResponseTruncated):
                raise
            # Mesmo envelope do handler, mais o consumo, como no `/read-label`: a chamada
            # respondeu e foi cobrada, e conta na cota de quem ditou.
            return JSONResponse(
                status_code=502,
                content={
                    "error": {"code": erro.code, "message": erro.message},
                    "usage": _usage_body(getattr(erro, "usage", None)),
                },
            )
        finally:
            await provider.aclose()
        uso = transcricao.usage
        # O áudio não vai; o texto ditado, mascarado, sim — é o que a pessoa ia digitar.
        record_generation(
            resolved,
            name="transcricao",
            model=transcricao.model,
            input={"media_type": media_type, "bytes": len(audio)},
            output=transcricao.text,
            usage={
                "input": uso.input_units if uso else None,
                "output": uso.output_units if uso else None,
            },
            cost_usd=uso.cost_usd if uso else None,
            user_hash=trace_user,
            tags=["api"],
        )
        # Sem `usage`, o modelo vai mesmo assim: o `apps/api` lança a chamada como custo não
        # medido daquele modelo, e não como chamada sem dono.
        return {
            "text": transcricao.text,
            "usage": _usage_body(transcricao.usage) or {"model": transcricao.model},
        }

    @app.post("/feedback")
    async def feedback_route(
        payload: FeedbackRequest,
        x_fatia_agent_key: Annotated[str | None, Header()] = None,
    ) -> dict[str, object]:
        """O 👍/👎 de uma resposta vira score no trace do turno. Nunca falha por isso."""
        _exigir_credencial(resolved, x_fatia_agent_key)
        gravado = await record_feedback(
            resolved, run_id=payload.run_id, review=payload.review, reasons=payload.reasons
        )
        return {"recorded": gravado}

    @app.post("/chat", response_model=None)
    async def chat_route(
        payload: ChatRequest,
        x_fatia_agent_key: Annotated[str | None, Header()] = None,
        authorization: Annotated[str | None, Header()] = None,
        chat_client: ClientHeader = None,
    ) -> StreamingResponse | JSONResponse:
        """Um turno de conversa, ou a retomada de uma pausa, em SSE (#248, ADR 023).

        **Duas credenciais, dois papéis.** `X-Fatia-Agent-Key` responde "esta
        chamada pode gastar inferência paga?" (ADR 018) — é o `apps/api` provando
        que é ele. `Authorization: Bearer` responde "em nome de quem?", é
        repassado ao `/mcp` e decide de quem é a thread. Nenhuma substitui a outra.

        **O que falha antes do primeiro byte falha com status.** Provedor não
        configurado, Bearer recusado pelo `/mcp`, retomada que não corresponde à
        pausa pendente — tudo isso acontece aqui, antes do `StreamingResponse`.
        Depois que o stream abre, o erro só cabe como evento — ver `chat/events.py`.
        """
        _exigir_credencial(resolved, x_fatia_agent_key)
        bearer = _exigir_bearer(authorization)
        fotos = tuple(
            FotoDoTurno(
                media_type=foto.media_type,
                base64=base64.b64encode(
                    _decodificar_imagem(foto.data, foto.media_type, f"photos[{indice}].data")
                ).decode("ascii"),
            )
            for indice, foto in enumerate(payload.photos)
        )
        if fotos and usable_models(resolved)["vision"] is None:
            # Antes do stream, para virar status: com o SSE aberto, a mesma
            # recusa chegaria como evento no meio de uma resposta que não começou.
            raise AIProviderNotConfigured(
                "Foto no chat precisa de um modelo de visão configurado e revisado "
                "(AI_MODEL_VISION), que também aceite tools."
            )

        provider = build_provider(resolved, transport=provider_transport)
        client = build_mcp_client(resolved, bearer=bearer, transport=mcp_transport)

        try:
            # O catálogo antes do stream: é a primeira chamada que exercita o
            # Bearer, e a única chance de um token inválido virar 401 de verdade.
            anunciadas = await client.list_tools()
            modos = payload.tool_modes or ChatToolModes(auto=[], off=[])
            permitidas = sem_desligadas(todas_permitidas(anunciadas), modos.off)
            owner_id = await _owner_id(client)
            thread_id = thread_da_conversa(owner_id, str(payload.conversation_id))
            compilado = await compiled_graph()
            if payload.resume is not None:
                recusa = await _recusa_de_retomada(
                    compilado, thread_id, payload.resume.interrupt_id
                )
                if recusa is not None:
                    await client.aclose()
                    await provider.aclose()
                    return recusa
        except BaseException:
            await client.aclose()
            await provider.aclose()
            raise

        run_id = uuid.uuid4().hex
        modelo = resolved.ai_model_vision if fotos else resolved.ai_model_text
        trace = start_turn_trace(
            resolved,
            run_id=run_id,
            user_id=owner_id,
            conversation_id=str(payload.conversation_id),
            kind="chat" if payload.message is not None else "resume",
            message=payload.message,
            persona_group_id=str(payload.persona.group_id) if payload.persona else None,
            model=modelo,
            client=chat_client if chat_client in ("web", "app") else None,
        )
        if payload.resume is not None:
            trace.resumed(payload.resume.value)
        client.tool_tracer = trace.tool
        # O fixo do prompt de sistema: a versão do Langfuse, ou o código (#546).
        sistema = resolve_prompt(resolved, "fatia-chat-system")
        contexto = ContextoDoTurno(
            provider=provider
            if trace is NOOP_TRACE
            else TracedProvider(provider, trace, model=modelo, prompts=(sistema,)),
            system_prompt=sistema.text if sistema.client is not None else None,
            client=client,
            permitidas=tuple(permitidas),
            run_id=run_id,
            trace=trace,
            timezone=payload.timezone,
            historico=tuple(mensagem.model_dump() for mensagem in payload.history),
            memorias=tuple(memoria.model_dump() for memoria in payload.memories),
            persona=payload.persona.para_o_prompt() if payload.persona is not None else None,
            planejar=resolved.agent_chat_planner,
            fotos=fotos,
            restricted=tuple(camada_restrita(anunciadas)),
            web_search=payload.web_search,
            search_web=provider.web_search if provider.supports_web_search else None,
            # A pergunta da busca, numa chamada à parte que só recebe a fala da pessoa (#384).
            write_search_query=_query_writer(
                provider, resolve_prompt(resolved, "fatia-web-search-query").text
            )
            if provider.supports_web_search
            else None,
            pause_after_tools=resolved.agent_chat_pause_after_tools,
            conversation_id=str(payload.conversation_id),
            # Sem a credencial do agente o `/mcp` recusaria o header (403): nem tenta.
            auto_write=auto_writable(permitidas, modos.auto)
            if resolved.agent_api_key.strip() and payload.run_token
            else frozenset(),
            run_token=payload.run_token,
        )

        async def fluxo() -> AsyncIterator[str]:
            try:
                # Os logs do turno levam o `trace_id`, e os avisos viram evento no trace.
                with bound(trace):
                    async for quadro in stream_chat_events(
                        compilado,
                        contexto,
                        thread_id=thread_id,
                        conversation_id=str(payload.conversation_id),
                        mensagem=payload.message,
                        retomada=payload.resume.value if payload.resume is not None else None,
                    ):
                        yield quadro
            finally:
                # `finally`, e não depois do laço: quando o cliente desconecta, o
                # gerador é fechado com `GeneratorExit` e o laço nunca termina.
                await client.aclose()
                await provider.aclose()

        return StreamingResponse(
            fluxo(),
            media_type="text/event-stream",
            headers={
                # Sem isto, um proxy que bufferize entrega a conversa inteira de
                # uma vez, e o chat parece travado até a última palavra chegar.
                "Cache-Control": "no-cache, no-transform",
                "X-Accel-Buffering": "no",
                "Connection": "keep-alive",
            },
        )

    return app


def _trace_photo(
    settings: AgentSettings,
    name: str,
    output: object,
    usage: Usage | None,
    user_hash: str | None,
    prompt: PromptRef,
    media_type: str,
) -> None:
    """A foto do prato ou do rótulo como geração solta. A imagem não vai: vira `[imagem]`."""
    record_generation(
        settings,
        name=name,
        model=usage.model if usage else settings.ai_model_vision,
        input={"image": "[imagem]", "media_type": media_type},
        output=output,
        usage={
            "input": usage.input_units if usage else None,
            "output": usage.output_units if usage else None,
        },
        cost_usd=usage.cost_usd if usage else None,
        user_hash=user_hash,
        tags=["api"],
        prompt=prompt if prompt.client is not None else None,
    )


def _trace_photo_error(
    settings: AgentSettings,
    name: str,
    erro: AIProviderError,
    user_hash: str | None,
    prompt: PromptRef,
) -> None:
    usage = getattr(erro, "usage", None)
    record_generation(
        settings,
        name=name,
        model=getattr(usage, "model", None) or settings.ai_model_vision,
        input={"image": "[imagem]"},
        output=None,
        user_hash=user_hash,
        tags=["api"],
        prompt=prompt if prompt.client is not None else None,
        error_code=erro.code,
        error_message=erro.message,
    )


def _query_writer(provider: TextCapability, system: str = web.QUERY_SYSTEM) -> web.QueryWriter:
    """A chamada que escreve a pergunta da busca: só a fala da pessoa, com o sistema próprio."""

    async def escrever(fala: str) -> str:
        return await provider.complete(fala, system=system)

    return escrever


def _decodificar_imagem(dados: str, media_type: str, campo: str) -> bytes:
    """A imagem em bytes, ou o 4xx que diz o que corrigir."""
    if media_type not in MEDIA_TYPES_ACEITOS:
        raise HTTPException(
            status_code=415,
            detail=(
                f"media_type '{media_type}' não é aceito. "
                f"Use um de: {', '.join(sorted(MEDIA_TYPES_ACEITOS))}."
            ),
        )
    try:
        # `validate=True`: sem isso o base64 do Python **ignora** caractere
        # inválido em silêncio, e uma foto corrompida no caminho viraria bytes
        # truncados que o provedor recusa com um 400 sem explicação.
        imagem = base64.b64decode(dados, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"{campo} inválido: {exc}") from exc
    if not imagem:
        raise HTTPException(status_code=400, detail=f"{campo} decodificou para zero bytes.")
    if len(imagem) > MAX_IMAGEM_BYTES:
        raise HTTPException(
            status_code=413,
            detail=(
                f"A imagem tem {len(imagem)} bytes e o limite é {MAX_IMAGEM_BYTES}. "
                "Reduza a resolução no aparelho."
            ),
        )
    return imagem


async def _ler_audio(request: Request) -> bytes:
    """O corpo inteiro, recusado **durante** a leitura se passar do teto.

    Ler tudo e só depois medir deixaria qualquer um que tenha a chave do agente
    encher a memória do processo com um corpo de gigabytes.
    """
    lido = bytearray()
    async for pedaco in request.stream():
        lido.extend(pedaco)
        if len(lido) > MAX_AUDIO_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"O áudio passa de {MAX_AUDIO_BYTES} bytes. Grave um trecho mais curto.",
            )
    return bytes(lido)


def _exigir_duracao_do_ditado(audio: bytes, media_type: str) -> None:
    """Recusa com 413, antes do provedor, o áudio que o contêiner declara longo demais.

    Sem duração legível, vale só o teto de bytes: recusar um formato que o leitor não entendeu
    derrubaria o ditado de quem gravou certo. O caso fica no log, sem conteúdo, para aparecer.
    """
    segundos = audio_duration_seconds(audio)
    if segundos is None:
        logger.warning(
            "Duração do ditado ilegível (%s, %d bytes); vale só o teto de bytes.",
            media_type,
            len(audio),
        )
        return
    if segundos > MAX_AUDIO_SECONDS:
        raise HTTPException(
            status_code=413,
            detail=(
                f"O áudio tem {round(segundos)} s; o ditado vai até {MAX_AUDIO_SECONDS} s. "
                "Grave um trecho mais curto."
            ),
        )


def _usage_body(usage: Usage | None) -> dict[str, object] | None:
    """O `usage` das rotas auxiliares, no formato que o `apps/api` lê.

    Unidade ausente fica fora do objeto, e não vira `0`: o `apps/api` trata
    ausência como custo não medido, e zero como medida.
    """
    if usage is None:
        return None
    return {
        "model": usage.model,
        **({"inputUnits": usage.input_units} if usage.input_units is not None else {}),
        **({"outputUnits": usage.output_units} if usage.output_units is not None else {}),
    }


def _exigir_credencial(settings: AgentSettings, oferecida: str | None) -> None:
    """401 quando a rota de inferência exige segredo e ele não veio (ou veio errado)."""
    motivo = agent_auth_unavailable_reason(settings)
    if motivo is not None:
        # 503 e não 401: quem chamou não tem como consertar mandando outra coisa.
        # É configuração nossa faltando, que é o que `AIProviderNotConfigured`
        # significa em todo o resto do serviço.
        raise AIProviderNotConfigured(motivo)

    esperada = settings.agent_api_key.strip()
    if not esperada:
        # Endpoint local: inferência de graça, sem segredo a exigir.
        return

    if not oferecida or not secrets.compare_digest(oferecida.strip(), esperada):
        # Erro nomeado, e não `HTTPException`: o `{"detail": "..."}` que ela
        # produz é um segundo formato de erro, e quem lê o outro lado teria de
        # conhecer os dois. Ver `AgentKeyRejected`.
        raise AgentKeyRejected(
            "A chamada não trouxe o 'X-Fatia-Agent-Key' combinado com o apps/api. "
            "Rota de inferência sem essa prova é um proxy aberto para o gateway pago "
            "(ADR 018)."
        )


async def _owner_id(client: McpClient) -> str:
    """O id de quem está conversando, segundo o próprio `/mcp`.

    Pelo token, e não pelo corpo: é o `/mcp` que valida o Bearer, e ele devolve
    o usuário que o token representa. Um `userId` no corpo seria a thread de
    outra pessoa a um campo adulterado de distância (ADR 023).
    """
    # Com a credencial do agente: sem ela, o `/mcp` não devolve o id da conta (#572).
    resultado = await client.call_tool("get_me", {}, read_only=True, as_agent=True)
    try:
        perfil: object = json.loads(resultado.text)
    except ValueError:
        perfil = None
    identificador = perfil.get("id") if isinstance(perfil, dict) else None
    if resultado.is_error or not isinstance(identificador, str) or not identificador:
        raise McpResponseUnparseable(
            "O /mcp não devolveu o id de quem está conversando em 'get_me' — sem ele não há "
            "como saber de quem é a conversa. O /mcp só o devolve ao agente: confira se a "
            "AGENT_API_KEY é a mesma aqui e no apps/api."
        )
    return identificador


async def _recusa_de_retomada(
    grafo: GrafoDaConversa, thread_id: str, oferecido: str
) -> JSONResponse | None:
    """409 quando a retomada não responde à pausa que a thread está esperando."""
    pendente = await interrupcao_pendente(grafo, thread_id)
    if pendente is None:
        return JSONResponse(
            status_code=409,
            content={
                "error": {
                    "code": "CHAT_NOTHING_TO_RESUME",
                    "message": (
                        "Esta conversa não está esperando resposta. Envie uma mensagem nova."
                    ),
                }
            },
        )
    if not secrets.compare_digest(pendente, oferecido):
        return JSONResponse(
            status_code=409,
            content={
                "error": {
                    "code": "CHAT_RESUME_MISMATCH",
                    "message": "Esta resposta não corresponde à pergunta pendente.",
                }
            },
        )
    return None


def _exigir_bearer(authorization: str | None) -> str:
    """Extrai o token do header, ou recusa com erro nomeado.

    Erro nomeado e não `HTTPException` crua: o NestJS trata o `/chat` pelo mesmo
    envelope `{"error": {"code", "message"}}` que trata todo o resto, e um
    `{"detail": "..."}` no meio obrigaria o outro lado a conhecer dois formatos.

    **A mensagem não cita o valor recebido.** Header malformado costuma ser um
    token quase certo — e ecoá-lo o gravaria no log de quem chamou, que é a
    forma mais boba de reintroduzir a #214.
    """
    if authorization is None:
        raise McpUnauthenticated(
            "A rota de chat exige 'Authorization: Bearer <token do usuário>'. O agente age em "
            "nome de alguém e alcança dado só pelo /mcp, com o token de quem está conversando "
            "(ADR 021) — sem ele não há conversa a ter."
        )

    esquema, _, token = authorization.partition(" ")
    if esquema.lower() != "bearer" or not token.strip():
        raise McpUnauthenticated("O header 'Authorization' não está no formato 'Bearer <token>'.")
    return token.strip()


# `uvicorn fatia_agent.api:app`
app = create_app()

__all__: list[str] = ["app", "create_app"]
