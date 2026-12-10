"""O estado que o checkpointer grava e o contexto que ele **não** grava.

A linha que separa os dois é a ADR 023 inteira:

- `EstadoDaConversa` vai para o Postgres, a cada passo do grafo. Só entra aqui o
  que é da conversa e pode estar num banco descrito pela LGPD deste produto: as
  falas, as chamadas de tool com seus resultados, as decisões da pessoa.
- `ContextoDoTurno` viaja por `astream(context=...)` e morre com a requisição. É
  aqui que mora o que **não** pode ser gravado — o `McpClient`, que carrega o
  Bearer, e o provedor — e o que só serve a este turno.

Um campo novo com credencial no estado seria o token no banco; o
`tests/chat/test_sem_vazamento.py` lê o checkpoint gravado e procura por ele.
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Annotated, Any, TypedDict

from langchain_core.messages import AnyMessage
from langgraph.graph.message import add_messages

from ..providers.base import ToolChatCapability
from ..tracing import NOOP_TRACE, TurnTrace
from .mcp_client import McpClient, McpToolInfo
from .web import QueryWriter, WebSearcher, WebSearchMode


@dataclass(frozen=True)
class FotoDoTurno:
    """Uma foto enviada com a mensagem do turno, já sem EXIF (ADR 020).

    Vive **só** no contexto: o checkpointer grava o estado, e o estado leva no
    lugar dela uma marca de texto (`MARCA_DE_FOTO`). A foto vale para o turno em
    que foi enviada; a retomada de uma pausa e os turnos seguintes não a veem.
    """

    media_type: str
    base64: str

    def data_uri(self) -> str:
        return f"data:{self.media_type};base64,{self.base64}"


@dataclass(frozen=True)
class ContextoDoTurno:
    """Tudo o que um turno precisa e que não sobrevive a ele.

    Por contexto, e não por fecho na montagem do grafo como antes: o grafo agora
    é compilado **uma vez** por processo, com o checkpointer, e a retomada de uma
    pausa pode chegar horas depois, em outra requisição — com outro Bearer.
    """

    provider: ToolChatCapability
    client: McpClient
    permitidas: tuple[McpToolInfo, ...]
    run_id: str
    timezone: str | None = None
    # As falas que o `apps/api` tem gravadas. Só são lidas quando a thread está
    # fria (primeira mensagem depois de uma purga, ou conversa anterior à ADR
    # 023) — numa thread quente o estado já é a verdade. Ver `hidratar`.
    historico: Sequence[dict[str, str]] = field(default=())
    # O que a pessoa pediu para o assistente lembrar (`UserMemory`), como o
    # `apps/api` leu no começo do turno. Por contexto, e não pelo estado: a
    # verdade é o banco da API, e uma cópia no checkpoint envelheceria no
    # primeiro "esquece isso" feito pela tela.
    memorias: Sequence[dict[str, str]] = field(default=())
    # O agente da comunidade desta conversa (Fase 7c, ADR 031): `groupId`, `name`,
    # `community` e `instructions`. Por contexto, como a memória: o `apps/api`
    # confere a cada turno se a pessoa ainda é da comunidade e se o dono não
    # desligou o agente, e uma cópia no checkpoint ficaria velha.
    persona: dict[str, str] | None = None
    # Liga o planejador (`AGENT_CHAT_PLANNER`) — ver `planejador.py`.
    planejar: bool = False
    # Com foto, o turno inteiro vai para `AI_MODEL_VISION` — ver `FotoDoTurno`.
    fotos: Sequence[FotoDoTurno] = field(default=())
    # O trace do turno no Langfuse (ADR 034); o no-op quando ele está desligado.
    trace: TurnTrace = NOOP_TRACE
    # O fixo do prompt de sistema, quando o Langfuse tem uma versão dele (#546). `None` é o
    # texto do código (`prompts/chat_pt_br.SISTEMA`).
    system_prompt: str | None = None
    # As ações restritas do catálogo deste turno: viram o `enum` de `open_in_app` (#384), o
    # botão que abre a tela do app. Nunca executadas — ver `app_only.py`.
    restricted: tuple[McpToolInfo, ...] = ()
    # A busca na web (#384): o modo vem do `apps/api` a cada turno, e a busca em si é injetada
    # (o provedor de produção, um duplo no teste). Sem buscador, a tool não é oferecida.
    web_search: WebSearchMode = "off"
    search_web: WebSearcher | None = None
    # Quem escreve a pergunta da busca: uma chamada à parte que só vê a última fala da pessoa.
    write_search_query: QueryWriter | None = None
    # Quantas consultas no turno antes de perguntar "Continuo?" (`AGENT_CHAT_PAUSE_AFTER_TOOLS`).
    pause_after_tools: int = 14
    # A conversa deste turno: vai no header da gravação automática, para o `apps/api` amarrar a
    # gravação (e o Desfazer) à conversa da pessoa.
    conversation_id: str | None = None
    # As confirmáveis que gravam sem cartão (modo "Automático" da categoria, ADR 039). Já
    # filtradas por `auto_writable` em `tool_policy.py`.
    auto_write: frozenset[str] = frozenset()
    # O token do turno que o `apps/api` abriu (#385). Vai como `runId` no header da gravação
    # automática, e o `/mcp` só aceita se for de um turno ativo desta conversa. Sem ele, pede o OK.
    run_token: str | None = None


class EstadoDaConversa(TypedDict, total=False):
    """O estado de uma conversa, como o checkpointer o grava.

    - `messages`: a conversa, com o reducer do LangGraph (`add_messages`), que
      substitui no lugar quando o `id` bate — é assim que o portão troca o
      resultado sentinela de `ask_user` pela resposta da pessoa.
    - `decisoes`: `tool_call_id` → aprovou? para as CONFIRMABLE da volta atual.
      É do **turno**: `hidratar` zera no começo de cada mensagem nova.
    - `rodadas`: voltas do modelo que pediram tool neste turno.
    - `hidratada`: a thread já recebeu o histórico do `apps/api` uma vez.
    - `concedidas`: voltas a mais que a pessoa autorizou quando o orçamento acabou.
    - `encerrar`: a pessoa disse "pare por aqui" — a próxima volta responde sem tool.
    - `falhas`: falhas seguidas por nome de tool, que alimentam a reflexão.
    - `reflexoes`: o que a reflexão ou a validação concluíram, para a volta seguinte.
    - `revalidacoes`: quantas vezes a resposta foi refeita por reprovar na validação.
    - `refazer`: a validação acabou de reprovar e ainda cabe uma volta.
    - `plano`: os passos do pedido, com status vivo (só com o planejador ligado).
    - `contexto_informado`: o evento `context` já saiu neste turno.
    - `buscas`: `tool_call_id` → a pergunta da busca, escrita uma vez (a do aceite é a buscada).

    🔴 Tudo que é "do turno" é zerado por `hidratar`. O estado vive no checkpoint
    da **conversa**: sem zerar, o orçamento viraria por conversa e um "pare por
    aqui" desligaria as ferramentas até o fim dela.
    """

    messages: Annotated[list[AnyMessage], add_messages]
    decisoes: dict[str, bool]
    rodadas: int
    hidratada: bool
    concedidas: int
    encerrar: bool
    falhas: dict[str, int]
    reflexoes: list[str]
    revalidacoes: int
    refazer: bool
    plano: list[dict[str, Any]]
    contexto_informado: bool
    buscas: dict[str, str]


def estado_vazio() -> dict[str, Any]:
    """O que zera no começo de um turno novo (e não na retomada de uma pausa)."""
    return {
        "decisoes": {},
        "rodadas": 0,
        "concedidas": 0,
        "encerrar": False,
        "falhas": {},
        "reflexoes": [],
        "revalidacoes": 0,
        "refazer": False,
        "plano": [],
        "contexto_informado": False,
        "buscas": {},
    }


__all__ = ["ContextoDoTurno", "EstadoDaConversa", "estado_vazio"]
