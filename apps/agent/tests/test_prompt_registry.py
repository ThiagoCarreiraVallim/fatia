"""Prompts no Langfuse (#546): editáveis lá, sem o chat depender dele.

- Sem chaves, sem cache ou com o Langfuse fora do ar: o texto do código, na hora.
- A busca é em segundo plano: o turno nunca espera a rede.
- Versão do Langfuse só vale se foi feita sobre o texto do código atual
  (`config.code_sha`): uma correção de prompt no código não é desfeita por uma
  versão velha guardada lá.
"""

import threading
from collections.abc import Iterator

import pytest

from fatia_agent import prompt_registry, tracing
from fatia_agent.prompt_registry import PROMPTS, code_sha, resolve_prompt, sync_prompts
from fatia_agent.settings import AgentSettings

NOME = "fatia-chat-system"


class PromptFalso:
    def __init__(self, texto: str, config: dict[str, object], version: int = 7) -> None:
        self.prompt = texto
        self.config = config
        self.version = version
        self.name = NOME
        self.is_fallback = False


class LangfuseFalso:
    """Só o que o registro usa: `get_prompt` e `create_prompt`."""

    def __init__(self, respostas: dict[str, object] | None = None) -> None:
        self.respostas = respostas or {}
        self.pedidos: list[tuple[str, str | None]] = []
        self.criados: list[dict[str, object]] = []
        self.chegou = threading.Event()

    def get_prompt(self, name: str, *, label: str | None = None, **_: object) -> object:
        self.pedidos.append((name, label))
        try:
            resposta = self.respostas.get(name)
            if isinstance(resposta, Exception):
                raise resposta
            if resposta is None:
                raise LookupError("404")
            return resposta
        finally:
            self.chegou.set()

    def create_prompt(self, **kwargs: object) -> object:
        self.criados.append(kwargs)
        return None


@pytest.fixture(autouse=True)
def _limpo() -> Iterator[None]:
    prompt_registry.clear_cache()
    yield
    prompt_registry.clear_cache()
    tracing.reset_langfuse(None)


def _settings(settings_factory, **extra: object) -> AgentSettings:
    return settings_factory(
        langfuse_public_key="pk-lf-teste", langfuse_secret_key="sk-lf-teste", **extra
    )


def _esperar_busca(falso: LangfuseFalso) -> None:
    assert falso.chegou.wait(2)
    prompt_registry.wait_for_refresh(2)


def test_sem_chaves_e_o_texto_do_codigo(settings_factory):
    ref = resolve_prompt(settings_factory(), NOME)
    assert ref.text == PROMPTS[NOME]()
    assert ref.version is None and ref.client is None


def test_primeira_vez_devolve_o_codigo_na_hora_e_busca_em_segundo_plano(settings_factory):
    codigo = PROMPTS[NOME]()
    falso = LangfuseFalso({NOME: PromptFalso("versão do langfuse", {"code_sha": code_sha(codigo)})})
    tracing.reset_langfuse(falso)  # type: ignore[arg-type]
    settings = _settings(settings_factory)

    primeira = resolve_prompt(settings, NOME)
    assert primeira.text == codigo
    _esperar_busca(falso)

    segunda = resolve_prompt(settings, NOME)
    assert segunda.text == "versão do langfuse"
    assert segunda.version == 7
    assert falso.pedidos[0] == (NOME, "production")


def test_versao_feita_sobre_outro_codigo_e_ignorada(settings_factory):
    falso = LangfuseFalso({NOME: PromptFalso("velha", {"code_sha": "outro"})})
    tracing.reset_langfuse(falso)  # type: ignore[arg-type]
    settings = _settings(settings_factory)
    resolve_prompt(settings, NOME)
    _esperar_busca(falso)
    assert resolve_prompt(settings, NOME).text == PROMPTS[NOME]()


def test_langfuse_fora_do_ar_fica_no_codigo(settings_factory):
    falso = LangfuseFalso({NOME: ConnectionError("fora do ar")})
    tracing.reset_langfuse(falso)  # type: ignore[arg-type]
    settings = _settings(settings_factory)
    resolve_prompt(settings, NOME)
    _esperar_busca(falso)
    ref = resolve_prompt(settings, NOME)
    assert ref.text == PROMPTS[NOME]() and ref.client is None


def test_rotulo_configuravel(settings_factory):
    falso = LangfuseFalso()
    tracing.reset_langfuse(falso)  # type: ignore[arg-type]
    resolve_prompt(_settings(settings_factory, langfuse_prompt_label="staging"), NOME)
    _esperar_busca(falso)
    assert falso.pedidos[0] == (NOME, "staging")


def test_prompts_desligados_nem_buscam(settings_factory):
    falso = LangfuseFalso()
    tracing.reset_langfuse(falso)  # type: ignore[arg-type]
    resolve_prompt(_settings(settings_factory, langfuse_prompts_enabled=False), NOME)
    prompt_registry.wait_for_refresh(0.2)
    assert falso.pedidos == []


def test_sync_cria_so_o_que_mudou(settings_factory):
    atual = {
        nome: PromptFalso(gerar(), {"code_sha": code_sha(gerar())})
        for nome, gerar in PROMPTS.items()
    }
    atual.pop(NOME)
    falso = LangfuseFalso(atual)

    criados = sync_prompts(falso, label="production")  # type: ignore[arg-type]

    assert criados == [NOME]
    (criado,) = falso.criados
    assert criado["name"] == NOME
    assert criado["prompt"] == PROMPTS[NOME]()
    assert criado["labels"] == ["production"]
    assert criado["config"] == {"code_sha": code_sha(PROMPTS[NOME]())}


def test_todos_os_prompts_tem_texto():
    assert {
        "fatia-chat-system",
        "fatia-chat-title",
        "fatia-recognize-meal",
        "fatia-read-label",
    } <= set(PROMPTS)
    assert all(gerar().strip() for gerar in PROMPTS.values())


async def test_o_turno_usa_o_prompt_resolvido_e_a_geracao_aponta_a_versao(settings_factory):
    from langfuse import Langfuse
    from langfuse._client.resource_manager import LangfuseResourceManager
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

    from fatia_agent.prompt_registry import PromptRef

    from .chat.support import fragmento_de_texto
    from .chat.turno import turno

    LangfuseResourceManager.reset()
    spans = InMemorySpanExporter()
    provider = TracerProvider()
    cliente = Langfuse(
        public_key="pk-lf-teste",
        secret_key="sk-lf-teste",
        base_url="http://127.0.0.1:9",
        tracer_provider=provider,
        span_exporter=spans,
    )
    tracing.reset_langfuse(cliente)
    settings = _settings(settings_factory)
    trace = tracing.start_turn_trace(
        settings, run_id="r", user_id="u", conversation_id="c", kind="chat", message="oi"
    )
    ref = PromptRef(
        name=NOME,
        text="PROMPT DO LANGFUSE",
        version=3,
        client=PromptFalso("PROMPT DO LANGFUSE", {}, 3),
    )

    r = await turno(settings_factory, [[fragmento_de_texto("Oi!")]], trace=trace, system_prompt=ref)
    trace.finish(status="completed")

    assert r.provider.corpos[0]["messages"][0]["content"].startswith("PROMPT DO LANGFUSE")
    cliente.flush()
    (geracao,) = [
        dict(s.attributes or {})
        for s in spans.get_finished_spans()
        if (s.attributes or {}).get("langfuse.observation.type") == "generation"
    ]
    assert geracao["langfuse.observation.prompt.name"] == NOME
    assert geracao["langfuse.observation.prompt.version"] == 3
    provider.shutdown()
    LangfuseResourceManager.reset()
