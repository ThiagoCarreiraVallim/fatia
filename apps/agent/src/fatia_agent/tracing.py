"""Langfuse: o que cada turno do chat fez, para investigar resposta ruim e erro (ADR 034).

É o **único** módulo que conhece o SDK. O resto do agente recebe um `TurnTrace`
— que, sem `LANGFUSE_PUBLIC_KEY` e `LANGFUSE_SECRET_KEY`, não faz nada.

## O que sai, e o que não sai

O chat da Fatia fala de saúde. O trace precisa mostrar **o que o agente fez**,
não guardar uma cópia da vida da pessoa em outro fornecedor:

- **Sai:** a pergunta e a resposta, passadas por `mask` (e-mail, CPF, CNPJ e
  telefone viram marcadores); o modelo, os tokens, o custo e o tempo de cada
  chamada; o nome, a duração e o desfecho de cada tool **com a entrada e a saída
  dela, mascaradas e cortadas** (#546, ADR 054; `LANGFUSE_CAPTURE_TOOL_IO=false`
  volta ao só-tamanho da ADR 034); as pausas e as retomadas; o `code` e a mensagem
  de cada erro; os avisos de log do turno.
- **Não sai:** as fotos (viram `[imagem]`), o áudio, o id da pessoa (vai um HMAC
  dele), o e-mail, o comentário livre do voto.

## Por que observações explícitas, e não "a observação corrente"

O turno é um gerador assíncrono que a resposta HTTP consome aos pedaços. Um
`start_as_current_observation` ali dentro mexeria no contexto do OpenTelemetry
entre um `yield` e outro, e o contexto seria restaurado fora de ordem. Cada
observação aqui tem pai explícito e é encerrada à mão.

## Trace id determinístico

`trace_id_for(runId)`: o `apps/api` guarda o `runId` de cada resposta, e com ele o
voto 👍/👎 acha o trace sem ninguém guardar id do Langfuse — e o sorteio
(`LANGFUSE_SAMPLE_RATE`), que é pelo trace id, decide igual para os dois.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import re
import threading
import time
from collections.abc import AsyncIterator, Iterator, Mapping, Sequence
from contextlib import AbstractContextManager, contextmanager
from contextvars import ContextVar
from typing import TYPE_CHECKING, Any, Literal, Protocol, cast

from . import __version__
from .providers.base import ChatCapability, ReasoningDelta, TextDelta, ToolChatCapability, TurnEnd
from .settings import AgentSettings

if TYPE_CHECKING:
    from langfuse import Langfuse

    from .prompt_registry import PromptRef

logger = logging.getLogger(__name__)


class _Observation(Protocol):
    """O pedaço de uma observação do Langfuse que este módulo usa."""

    id: str

    def update(self, **kwargs: Any) -> object: ...  # noqa: ANN401
    def end(self) -> object: ...
    def start_observation(self, **kwargs: Any) -> _Observation: ...  # noqa: ANN401
    def create_event(self, **kwargs: Any) -> object: ...  # noqa: ANN401


_client: Langfuse | None = None
_lock = threading.Lock()

FEEDBACK_SCORE = "user_feedback"
# A pessoa recusou ao menos uma escrita da pausa (1) ou aprovou todas (0).
CONFIRMATION_SCORE = "confirmation_refused"
# Uma tool respondeu com erro ou falhou no transporte. Só os erros viram score.
TOOL_ERROR_SCORE = "tool_error"
# Teto do que uma entrada ou saída de tool leva ao trace: o bastante para depurar,
# sem copiar o histórico inteiro de uma consulta longa.
TOOL_IO_MAX_CHARS = 4000

ConversationType = Literal["member", "community", "staff"]


def langfuse_enabled(settings: AgentSettings) -> bool:
    return bool(settings.langfuse_public_key.strip() and settings.langfuse_secret_key.strip())


def get_langfuse(settings: AgentSettings) -> Langfuse | None:
    """O cliente do processo, ou `None` sem as duas chaves."""
    global _client
    if _client is not None or not langfuse_enabled(settings):
        return _client
    with _lock:
        if _client is None:
            _client = _build_client(settings)
    return _client


def reset_langfuse(client: Langfuse | None = None) -> None:
    """Troca o cliente do processo. Para os testes; em produção ele nasce uma vez."""
    global _client
    _client = client


def shutdown_langfuse() -> None:
    """Esvazia a fila. Sem isto os últimos traces de um processo que sai se perdem."""
    if _client is not None:
        try:
            _client.shutdown()
        except Exception:
            logger.warning("Langfuse não esvaziou a fila no desligamento.", exc_info=True)


def _build_client(settings: AgentSettings) -> Langfuse:
    from langfuse import Langfuse
    from opentelemetry.sdk.resources import Resource
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.sampling import TraceIdRatioBased

    # Provider próprio, e não o global: a `api` tem OpenTelemetry próprio
    # (Tempo), e um provider global misturaria os spans dos dois destinos.
    taxa = min(max(settings.langfuse_sample_rate, 0.0), 1.0)
    resource = Resource.create({"service.name": "fatia-agent"})
    provider = (
        TracerProvider(resource=resource, sampler=TraceIdRatioBased(taxa))
        if taxa < 1
        else TracerProvider(resource=resource)
    )
    return Langfuse(
        public_key=settings.langfuse_public_key.strip(),
        secret_key=settings.langfuse_secret_key.strip(),
        base_url=settings.langfuse_host.strip(),
        environment=_environment(settings.langfuse_environment),
        release=__version__,
        sample_rate=taxa,
        mask=mask,
        tracer_provider=provider,
    )


_ENVIRONMENT_CHARS = re.compile(r"[^a-z0-9_-]+")


def _environment(env: str) -> str:
    """O Langfuse recusa ambiente fora de `[a-z0-9_-]` ou começando por `langfuse`."""
    nome = _ENVIRONMENT_CHARS.sub("-", env.lower()).strip("-")[:40]
    return nome if nome and not nome.startswith("langfuse") else "default"


def trace_id_for(run_id: str) -> str:
    """32 hex, sempre o mesmo para o mesmo `runId`."""
    from langfuse import Langfuse

    trace_id: str = Langfuse.create_trace_id(seed=run_id)
    return trace_id


def hashed_user_id(user_id: str, settings: AgentSettings) -> str:
    """O id da pessoa como o Langfuse vê: HMAC com a chave do agente.

    Agrupa os traces de uma mesma pessoa sem entregar ao Langfuse o id que abre
    o cadastro dela no nosso banco. A chave é a `AGENT_API_KEY`, que o Langfuse
    não tem.
    """
    chave = (settings.agent_api_key.strip() or "fatia-agent").encode()
    return hmac.new(chave, user_id.encode(), hashlib.sha256).hexdigest()[:32]


# ── Máscara ──────────────────────────────────────────────────────────────────

# A ordem importa: o e-mail sai antes porque tem dígitos, e o CNPJ antes do CPF
# porque os 14 dígitos dele contêm 11. Os limites `(?<![\w-])`/`(?![\w-])` não
# são enfeite: os ids são UUIDs, e `4000-8000` dentro de um parece telefone.
_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+"), "[email]"),
    (
        re.compile(r"(?<![\w-])(?:\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}|\d{14})(?![\w-])"),
        "[cnpj]",
    ),
    (re.compile(r"(?<![\w-])(?:\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11})(?![\w-])"), "[cpf]"),
    (
        re.compile(
            r"(?<![\w-])(?:"
            r"(?:\+?55[\s-]?)?\(?\d{2}\)?[\s-]?9?\d{4}[\s-]?\d{4}"
            r"|9?\d{4}-\d{4}"
            r")(?![\w-])"
        ),
        "[telefone]",
    ),
)


def mask(*, data: object, **_: object) -> object:
    """Tira e-mail, CPF, CNPJ e telefone de tudo o que vai para o Langfuse."""
    if isinstance(data, str):
        for pattern, replacement in _PATTERNS:
            data = pattern.sub(replacement, data)
        return data
    if isinstance(data, Mapping):
        return {key: mask(data=value) for key, value in data.items()}
    if isinstance(data, list | tuple):
        return [mask(data=item) for item in data]
    return data


def clip(texto: str, teto: int = TOOL_IO_MAX_CHARS) -> str:
    """Corta o texto no teto, dizendo quanto ficou de fora."""
    if len(texto) <= teto:
        return texto
    return f"{texto[:teto]}… [+{len(texto) - teto} caracteres]"


def _clip_json(valor: object) -> object:
    """Entrada de tool: o objeto como veio, ou o JSON dele cortado se for grande."""
    try:
        texto = json.dumps(valor, ensure_ascii=False, default=str)
    except (TypeError, ValueError):
        return clip(str(valor))
    return valor if len(texto) <= TOOL_IO_MAX_CHARS else clip(texto)


def messages_for_trace(
    messages: Sequence[Mapping[str, Any]], *, tool_io: bool = False
) -> list[dict[str, Any]]:
    """As mensagens que foram ao modelo, sem o que não pode sair.

    Imagem vira `[imagem]`, sempre. Sem `tool_io` (o desenho da ADR 034), o
    resultado de tool vira só o tamanho e os argumentos de tool call ficam de
    fora; com ele (ADR 054), os dois vão cortados — e o `mask` do cliente passa
    por cima de tudo.
    """
    saida: list[dict[str, Any]] = []
    for mensagem in messages:
        papel = str(mensagem.get("role", ""))
        conteudo = mensagem.get("content")
        if papel == "tool":
            tamanho = len(conteudo) if isinstance(conteudo, str) else 0
            saida.append(
                {"role": "tool", "content": clip(conteudo)}
                if tool_io and isinstance(conteudo, str)
                else {"role": "tool", "content": f"[resultado de tool, {tamanho} caracteres]"}
            )
            continue
        if isinstance(conteudo, list):
            partes = [
                parte.get("text", "")
                if isinstance(parte, Mapping) and parte.get("type") == "text"
                else "[imagem]"
                for parte in conteudo
            ]
            conteudo = "\n".join(str(p) for p in partes)
        item: dict[str, Any] = {"role": papel, "content": conteudo or ""}
        chamadas = mensagem.get("tool_calls")
        if isinstance(chamadas, list) and chamadas:
            item["tool_calls"] = [
                _tool_call_for_trace(chamada, tool_io=tool_io)
                for chamada in chamadas
                if isinstance(chamada, Mapping)
            ]
        saida.append(item)
    return saida


def _tool_call_for_trace(chamada: Mapping[str, Any], *, tool_io: bool) -> object:
    funcao = chamada.get("function") or {}
    nome = funcao.get("name", "?")
    if not tool_io:
        return nome
    return {"name": nome, "arguments": clip(str(funcao.get("arguments") or ""))}


# ── O trace do turno ─────────────────────────────────────────────────────────


def _score(**kwargs: Any) -> None:  # noqa: ANN401
    """Um score no trace. Nunca levanta: score é diagnóstico, não parte do turno."""
    client = _client
    if client is None:
        return
    try:
        client.create_score(**kwargs)
    except Exception:
        logger.warning("Langfuse recusou o score %s.", kwargs.get("name"), exc_info=True)


class ToolTrace:
    """Uma tool chamada. Sem Langfuse, nada aqui faz coisa alguma."""

    def __init__(
        self,
        observation: _Observation | None = None,
        *,
        name: str = "",
        trace_id: str | None = None,
        capture_io: bool = False,
    ) -> None:
        self._observation = observation
        self._name = name
        self._trace_id = trace_id
        self._capture_io = capture_io
        self._started = time.perf_counter()

    def end(self, *, is_error: bool, result_chars: int, output: str | None = None) -> None:
        if self._observation is None:
            return
        try:
            self._observation.update(
                output=clip(output) if self._capture_io and output is not None else None,
                metadata={
                    "tool": self._name,
                    "is_error": is_error,
                    "result_chars": result_chars,
                    "duration_ms": round((time.perf_counter() - self._started) * 1000),
                },
                level="WARNING" if is_error else None,
            )
            self._observation.end()
        except Exception:
            logger.warning("Langfuse recusou o fim da tool.", exc_info=True)
        if is_error:
            self._error_score(self._name)

    def fail(self, code: str) -> None:
        if self._observation is None:
            return
        try:
            self._observation.update(
                level="ERROR", status_message=code, metadata={"tool": self._name}
            )
            self._observation.end()
        except Exception:
            logger.warning("Langfuse recusou a falha da tool.", exc_info=True)
        self._error_score(f"{self._name}: {code}")

    def _error_score(self, comment: str) -> None:
        _score(
            trace_id=self._trace_id,
            observation_id=getattr(self._observation, "id", None),
            name=TOOL_ERROR_SCORE,
            value=1,
            data_type="BOOLEAN",
            comment=comment,
        )


class TurnTrace:
    """Um turno do chat. A versão base é o no-op de quando o Langfuse está desligado."""

    trace_id: str | None = None

    def generation(
        self,
        *,
        model: str,
        messages: Sequence[Mapping[str, Any]],
        name: str = "modelo",
        prompt: PromptRef | None = None,
    ) -> GenerationTrace:
        return GenerationTrace()

    def tool(self, name: str, arguments: Mapping[str, Any] | None = None) -> ToolTrace:
        return ToolTrace()

    def paused(self, interrupts: Sequence[object]) -> None:
        """A pausa do turno (confirmação, pergunta, consentimento, "continuo?")."""
        return None

    def resumed(self, value: object) -> None:
        """A resposta da pessoa à pausa: aprovou, recusou, respondeu."""
        return None

    def log(self, record: logging.LogRecord) -> None:
        """Um aviso de log emitido durante o turno."""
        return None

    def finish(
        self,
        *,
        status: str,
        output: str | None = None,
        error_code: str | None = None,
        error_message: str | None = None,
    ) -> None:
        return None


NOOP_TRACE = TurnTrace()


class GenerationTrace:
    """Uma chamada ao modelo dentro do turno."""

    def __init__(self, observation: _Observation | None = None) -> None:
        self._observation = observation
        self._first_token_at: float | None = None

    def token(self) -> None:
        if self._first_token_at is None:
            self._first_token_at = time.time()

    def end(self, *, output: str, end: TurnEnd) -> None:
        if self._observation is None:
            return
        from datetime import UTC, datetime

        uso = end.usage
        try:
            self._observation.update(
                output={
                    "text": output,
                    "tool_calls": [chamada.name for chamada in end.tool_calls],
                    "finish_reason": end.finish_reason,
                },
                model=uso.model if uso else None,
                usage_details=_usage_details(uso),
                cost_details={"total": uso.cost_usd} if uso and uso.cost_usd else None,
                completion_start_time=datetime.fromtimestamp(self._first_token_at, UTC)
                if self._first_token_at
                else None,
            )
            self._observation.end()
        except Exception:
            logger.warning("Langfuse recusou o fim da geração.", exc_info=True)

    def fail(self, code: str, message: str | None = None) -> None:
        if self._observation is None:
            return
        try:
            self._observation.update(level="ERROR", status_message=_status(code, message))
            self._observation.end()
        except Exception:
            logger.warning("Langfuse recusou a falha da geração.", exc_info=True)


def _usage_details(uso: Any) -> dict[str, int] | None:  # noqa: ANN401
    if uso is None:
        return None
    detalhes = {
        "input": uso.input_units,
        "output": uso.output_units,
        "input_cached_tokens": uso.cached_input_units,
        "output_reasoning_tokens": uso.reasoning_units,
    }
    return {chave: valor for chave, valor in detalhes.items() if valor} or None


def _status(code: str | None, message: str | None) -> str | None:
    """`code: mensagem`, mascarada: a mensagem pode citar o que a pessoa escreveu."""
    if code is None:
        return None
    texto = f"{code}: {message}" if message else code
    return cast(str, mask(data=clip(texto, 1000)))


def _pause_items(interrupts: Sequence[object], *, tool_io: bool) -> list[dict[str, Any]]:
    """O que a pausa pediu à pessoa — sem os argumentos, se a captura estiver desligada."""
    itens: list[dict[str, Any]] = []
    for interrupcao in interrupts:
        valor = getattr(interrupcao, "value", interrupcao)
        if not isinstance(valor, Mapping):
            continue
        acoes = valor.get("actions") or [valor]
        for acao in acoes:
            if not isinstance(acao, Mapping):
                continue
            item: dict[str, Any] = {
                "kind": acao.get("kind", valor.get("kind")),
                "toolCallId": acao.get("toolCallId"),
                "tool": acao.get("tool"),
                "prompt": acao.get("prompt"),
            }
            if tool_io and "arguments" in acao:
                item["arguments"] = _clip_json(acao["arguments"])
            itens.append({k: v for k, v in item.items() if v is not None})
    return itens


def _refused(value: object) -> bool | None:
    """Recusou alguma escrita? `None` quando a retomada não é de confirmação."""
    if not isinstance(value, Mapping):
        return None
    aprovacoes = value.get("approvals")
    if isinstance(aprovacoes, Mapping) and aprovacoes:
        return any(aprovou is not True for aprovou in aprovacoes.values())
    if "approved" in value:
        return value.get("approved") is not True
    return None


class LangfuseTurnTrace(TurnTrace):
    def __init__(
        self, root: _Observation, attributes: dict[str, Any], *, trace_id: str, tool_io: bool
    ) -> None:
        self._root = root
        self._attributes = attributes
        self.trace_id = trace_id
        self._tool_io = tool_io

    def _scope(self) -> AbstractContextManager[Any]:
        from langfuse import propagate_attributes

        return propagate_attributes(**self._attributes)

    def generation(
        self,
        *,
        model: str,
        messages: Sequence[Mapping[str, Any]],
        name: str = "modelo",
        prompt: PromptRef | None = None,
    ) -> GenerationTrace:
        try:
            with self._scope():
                observation = self._root.start_observation(
                    name=name,
                    as_type="generation",
                    model=model,
                    input=messages_for_trace(messages, tool_io=self._tool_io),
                    prompt=prompt.client if prompt is not None else None,
                    metadata={"prompt_version": str(prompt.version)}
                    if prompt is not None and prompt.version is not None
                    else None,
                )
        except Exception:
            logger.warning("Langfuse recusou a geração; o turno segue.", exc_info=True)
            return GenerationTrace()
        return GenerationTrace(observation)

    def tool(self, name: str, arguments: Mapping[str, Any] | None = None) -> ToolTrace:
        try:
            with self._scope():
                observation = self._root.start_observation(
                    name=name,
                    as_type="tool",
                    input=_clip_json(dict(arguments))
                    if self._tool_io and arguments is not None
                    else None,
                    metadata={"tool": name},
                )
        except Exception:
            logger.warning("Langfuse recusou o span da tool; o turno segue.", exc_info=True)
            return ToolTrace()
        return ToolTrace(observation, name=name, trace_id=self.trace_id, capture_io=self._tool_io)

    def _event(self, **kwargs: Any) -> None:  # noqa: ANN401
        try:
            with self._scope():
                self._root.create_event(**kwargs)
        except Exception:
            logger.warning("Langfuse recusou o evento %s.", kwargs.get("name"), exc_info=True)

    def paused(self, interrupts: Sequence[object]) -> None:
        itens = _pause_items(interrupts, tool_io=self._tool_io)
        if itens:
            self._event(name="pausa", input=itens)

    def resumed(self, value: object) -> None:
        recusou = _refused(value)
        if isinstance(value, Mapping):
            saida: object = {
                chave: valor
                for chave, valor in value.items()
                if chave in ("approvals", "approved", "answers")
            } or {"value": _clip_json(dict(value))}
        else:
            saida = {"value": value}
        self._event(
            name="retomada",
            output=saida,
            metadata={"refused": recusou} if recusou is not None else None,
        )
        if recusou is not None:
            _score(
                trace_id=self.trace_id,
                name=CONFIRMATION_SCORE,
                value=1 if recusou else 0,
                data_type="BOOLEAN",
            )

    def log(self, record: logging.LogRecord) -> None:
        nivel = "ERROR" if record.levelno >= logging.ERROR else "WARNING"
        mensagem = record.getMessage()
        if record.exc_info and record.exc_info[1] is not None:
            mensagem += f" ({type(record.exc_info[1]).__name__})"
        self._event(
            name="log",
            level=nivel,
            status_message=cast(str, mask(data=clip(mensagem, 1000))),
            metadata={"logger": record.name},
        )

    def finish(
        self,
        *,
        status: str,
        output: str | None = None,
        error_code: str | None = None,
        error_message: str | None = None,
    ) -> None:
        try:
            self._root.update(
                output={"status": status, "text": output} if output else {"status": status},
                level="ERROR" if status == "error" else None,
                status_message=_status(error_code, error_message),
            )
            self._root.end()
        except Exception:
            logger.warning("Langfuse recusou o fim do turno.", exc_info=True)


_USER_HASH = re.compile(r"[0-9a-f]{32}")


def _trace_attributes(
    settings: AgentSettings,
    *,
    name: str,
    user_id: str | None,
    session_id: str | None,
    tags: Sequence[str],
    metadata: Mapping[str, str | None],
    user_hash: str | None = None,
) -> dict[str, Any]:
    atributos: dict[str, Any] = {
        "trace_name": name,
        "tags": list(dict.fromkeys(tags)),
        "metadata": {k: v for k, v in metadata.items() if v},
        "version": __version__,
    }
    if user_id:
        atributos["user_id"] = hashed_user_id(user_id, settings)
    elif user_hash and _USER_HASH.fullmatch(user_hash):
        # Já pseudônimo: o `apps/api` calcula o mesmo HMAC (`X-Fatia-Trace-User`).
        atributos["user_id"] = user_hash
    if session_id:
        atributos["session_id"] = session_id
    return atributos


def start_turn_trace(
    settings: AgentSettings,
    *,
    run_id: str,
    user_id: str | None,
    conversation_id: str,
    kind: str,
    message: str | None,
    persona_group_id: str | None = None,
    model: str | None = None,
    client: str | None = None,
    conversation_type: ConversationType | None = None,
    user_hash: str | None = None,
) -> TurnTrace:
    """Abre o trace do turno, ou devolve o no-op. **Nunca levanta**: tracing não derruba chat.

    Tags e metadata são os filtros do painel: o tipo de conversa (a pessoa com a
    Fatia, com o agente da comunidade, a equipe), o cliente (web ou app), o modelo.
    """
    langfuse = get_langfuse(settings)
    if langfuse is None:
        return NOOP_TRACE
    tipo: ConversationType = conversation_type or ("community" if persona_group_id else "member")
    agente = {"member": "fatia", "community": "community", "staff": "staff"}[tipo]
    tags = [
        kind,
        f"agent:{agente}",
        *([f"client:{client}"] if client else []),
        *([f"model:{model}"] if model else []),
        *([f"persona:{persona_group_id}"] if persona_group_id else []),
    ]
    attributes = _trace_attributes(
        settings,
        name=f"chat-{kind}",
        user_id=user_id,
        user_hash=user_hash,
        session_id=conversation_id,
        tags=tags,
        metadata={
            "run_id": run_id,
            "model": model,
            "client": client,
            "conversation_type": tipo,
            "persona_group_id": persona_group_id,
        },
    )
    trace_id = trace_id_for(run_id)
    try:
        from langfuse import propagate_attributes

        with propagate_attributes(**attributes):
            root = langfuse.start_observation(
                trace_context={"trace_id": trace_id},
                name=f"chat-{kind}",
                as_type="agent",
                input={"message": message} if message else None,
            )
    except Exception:
        logger.warning("Langfuse não abriu o trace; o turno segue sem.", exc_info=True)
        return NOOP_TRACE
    return LangfuseTurnTrace(
        cast(_Observation, root),
        attributes,
        trace_id=trace_id,
        tool_io=settings.langfuse_capture_tool_io,
    )


# ── Logs ligados ao trace ────────────────────────────────────────────────────

_current: ContextVar[TurnTrace | None] = ContextVar("fatia_langfuse_trace", default=None)
_logging_installed = False
_in_log_handler = threading.local()


class _TraceLogHandler(logging.Handler):
    """Aviso de log durante um turno vira evento no trace dele (nível WARNING/ERROR)."""

    def emit(self, record: logging.LogRecord) -> None:
        trace = _current.get()
        # Sem reentrância: um aviso do próprio tracing aqui dentro chamaria a si mesmo.
        if trace is None or getattr(_in_log_handler, "active", False):
            return
        if record.name == __name__:
            return
        _in_log_handler.active = True
        try:
            trace.log(record)
        finally:
            _in_log_handler.active = False


def install_logging(*, stream: bool = False) -> None:
    """`trace_id` em todo registro de log e o handler que leva os avisos ao trace.

    `stream=True` (o processo do `uvicorn`) imprime os logs do agente com o
    `trace_id`, que é o que se cola na busca do Langfuse.
    """
    global _logging_installed
    if _logging_installed:
        return
    _logging_installed = True
    fabrica = logging.getLogRecordFactory()

    def _com_trace_id(*args: Any, **kwargs: Any) -> logging.LogRecord:  # noqa: ANN401
        registro = fabrica(*args, **kwargs)
        trace = _current.get()
        registro.trace_id = (trace.trace_id if trace is not None else None) or "-"
        return registro

    logging.setLogRecordFactory(_com_trace_id)
    raiz = logging.getLogger("fatia_agent")
    handler = _TraceLogHandler(level=logging.WARNING)
    raiz.addHandler(handler)
    if stream:
        saida = logging.StreamHandler()
        saida.setFormatter(
            logging.Formatter("%(levelname)s %(name)s trace_id=%(trace_id)s %(message)s")
        )
        raiz.addHandler(saida)


@contextmanager
def bound(trace: TurnTrace) -> Iterator[None]:
    """Durante o bloco, os logs do agente carregam o `trace_id` deste turno."""
    install_logging()
    token = _current.set(trace)
    try:
        yield
    finally:
        try:
            _current.reset(token)
        except ValueError:
            # Gerador fechado em outro contexto (cliente que foi embora): o
            # contexto dele morre junto, e não há o que restaurar.
            _current.set(None)


class TracedProvider:
    """O provedor do turno, com uma `generation` por chamada ao modelo.

    `prompts`: os prompts do Langfuse deste turno (#546). A geração cujo
    prompt de sistema começa pelo texto de um deles leva o nome e a versão dele
    — é o que liga, no painel, uma resposta à versão do prompt que a produziu.
    """

    def __init__(
        self,
        inner: ToolChatCapability,
        trace: TurnTrace,
        *,
        model: str,
        prompts: Sequence[PromptRef] = (),
    ) -> None:
        self._inner = inner
        self._trace = trace
        self._model = model
        self._prompts = tuple(prompts)

    def _prompt_of(self, messages: Sequence[Mapping[str, object]]) -> PromptRef | None:
        if not messages or messages[0].get("role") != "system":
            return None
        sistema = messages[0].get("content")
        if not isinstance(sistema, str):
            return None
        return next((ref for ref in self._prompts if sistema.startswith(ref.text)), None)

    async def stream_chat(
        self,
        messages: Sequence[dict[str, object]],
        *,
        tools: Sequence[dict[str, object]] = (),
        capacidade: ChatCapability = "text",
    ) -> AsyncIterator[TextDelta | ReasoningDelta | TurnEnd]:
        prompt = self._prompt_of(messages)
        geracao = self._trace.generation(
            model=self._model,
            messages=messages,
            name=prompt.name if prompt is not None else "modelo",
            prompt=prompt if prompt is not None and prompt.client is not None else None,
        )
        texto: list[str] = []
        try:
            async for pedaco in self._inner.stream_chat(
                messages, tools=tools, capacidade=capacidade
            ):
                if isinstance(pedaco, TextDelta):
                    geracao.token()
                    texto.append(pedaco.text)
                elif isinstance(pedaco, TurnEnd):
                    geracao.end(output="".join(texto), end=pedaco)
                yield pedaco
        except BaseException as exc:
            geracao.fail(
                str(getattr(exc, "code", type(exc).__name__)), getattr(exc, "message", None)
            )
            raise

    async def aclose(self) -> None:
        aclose = getattr(self._inner, "aclose", None)
        if aclose is not None:
            await aclose()


class _StaffTools(Protocol):
    async def call(self, name: str, arguments: dict[str, Any]) -> tuple[bool, dict[str, Any]]: ...


class TracedTools:
    """As tools do assistente da equipe, com um span por chamada (como o `McpClient`)."""

    def __init__(self, inner: _StaffTools, trace: TurnTrace) -> None:
        self._inner = inner
        self._trace = trace

    async def call(self, name: str, arguments: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
        ferramenta = self._trace.tool(name, arguments)
        try:
            ok, corpo = await self._inner.call(name, arguments)
        except BaseException as exc:
            ferramenta.fail(str(getattr(exc, "code", type(exc).__name__)))
            raise
        texto = json.dumps(corpo, ensure_ascii=False, default=str)
        ferramenta.end(is_error=not ok, result_chars=len(texto), output=texto)
        return ok, corpo


# ── Fora do turno ────────────────────────────────────────────────────────────


def record_generation(
    settings: AgentSettings,
    *,
    name: str,
    model: str,
    input: object,
    output: object,
    usage: Mapping[str, int | None] | None = None,
    cost_usd: float | None = None,
    user_id: str | None = None,
    user_hash: str | None = None,
    session_id: str | None = None,
    tags: Sequence[str] = (),
    prompt: PromptRef | None = None,
    error_code: str | None = None,
    error_message: str | None = None,
) -> None:
    """Foto, rótulo, título, ditado: um trace de uma geração só. Nunca levanta.

    `user_hash` é o que o `apps/api` mandou em `X-Fatia-Trace-User`: o HMAC do
    id da pessoa, igual ao do chat (`hashed_user_id`). O id cru não viaja.
    """
    client = get_langfuse(settings)
    if client is None:
        return
    atributos = _trace_attributes(
        settings,
        name=name,
        user_id=user_id,
        user_hash=user_hash,
        session_id=session_id,
        tags=[name, *tags],
        metadata={"model": model},
    )
    try:
        from langfuse import propagate_attributes

        with propagate_attributes(**atributos):
            observation = client.start_observation(
                name=name,
                as_type="generation",
                model=model,
                input=input,
                output=output,
                usage_details={k: v for k, v in (usage or {}).items() if v} or None,
                cost_details={"total": cost_usd} if cost_usd else None,
                prompt=prompt.client if prompt is not None else None,
                level="ERROR" if error_code else None,
                status_message=_status(error_code, error_message),
            )
        observation.end()
    except Exception:
        logger.warning("Langfuse recusou a geração solta.", exc_info=True)


async def record_feedback(
    settings: AgentSettings, *, run_id: str, review: str | None, reasons: Sequence[str]
) -> bool:
    """O 👍/👎 da pessoa vira score no trace do turno; `review=None` apaga o score.

    Um score por turno (`score_id` fixo): trocar o voto sobrescreve, não soma.
    O comentário livre da pessoa **não** vem para cá — ele pode trazer dado de
    saúde. Nunca levanta: o voto já está gravado no banco da `api`.
    """
    client = get_langfuse(settings)
    if client is None:
        return False
    score_id = f"{run_id}-{FEEDBACK_SCORE}"
    try:
        if review is None:
            await _delete_score(settings, score_id)
            return True
        client.create_score(
            score_id=score_id,
            trace_id=trace_id_for(run_id),
            name=FEEDBACK_SCORE,
            value=1 if review == "like" else 0,
            data_type="BOOLEAN",
            metadata={"reasons": list(reasons)} if reasons else None,
        )
    except Exception:
        logger.warning("Langfuse recusou o voto.", exc_info=True)
        return False
    return True


async def _delete_score(settings: AgentSettings, score_id: str) -> None:
    """`DELETE /api/public/scores/{id}`: o SDK só expõe a exclusão sob `legacy`.

    Tirar um voto que nunca chegou ao Langfuse (404) não é erro.
    """
    import httpx

    async with httpx.AsyncClient(
        base_url=settings.langfuse_host.strip(),
        auth=(settings.langfuse_public_key.strip(), settings.langfuse_secret_key.strip()),
        timeout=5.0,
    ) as http:
        response = await http.delete(f"/api/public/scores/{score_id}")
    if response.status_code != httpx.codes.NOT_FOUND:
        response.raise_for_status()


__all__ = [
    "CONFIRMATION_SCORE",
    "FEEDBACK_SCORE",
    "NOOP_TRACE",
    "TOOL_ERROR_SCORE",
    "GenerationTrace",
    "ToolTrace",
    "TracedProvider",
    "TracedTools",
    "TurnTrace",
    "bound",
    "clip",
    "get_langfuse",
    "hashed_user_id",
    "install_logging",
    "langfuse_enabled",
    "mask",
    "messages_for_trace",
    "record_feedback",
    "record_generation",
    "reset_langfuse",
    "shutdown_langfuse",
    "start_turn_trace",
    "trace_id_for",
]
