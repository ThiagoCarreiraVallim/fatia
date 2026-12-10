"""Langfuse completo (#546): tools com entrada e saída, pausas, erros, logs e tags.

O cliente é o de verdade, com um exportador em memória no lugar da rede (como em
`test_tracing.py`): os spans lidos aqui são os que iriam para a Langfuse Cloud.
Score e prompt, que o SDK manda por HTTP, são trocados por duplos — nada sai.
"""

import json
import logging

import pytest
from langfuse import Langfuse
from langfuse._client.resource_manager import LangfuseResourceManager
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from fatia_agent import tracing
from fatia_agent.settings import AgentSettings
from fatia_agent.tracing import mask, start_turn_trace, trace_id_for

from .chat.support import duplo_do_mcp, fim, fragmento_de_texto, fragmento_de_tool
from .chat.turno import CATALOGO, turno

USUARIO = "6a1f0f8e-3d0e-4d8f-9a55-0c1d2e3f4a5b"
RESULTADO = "almoço: 250 g de frango; contato ana@exemplo.com"


@pytest.fixture
def exportador():
    # O SDK guarda um cliente por chave pública no processo: sem o reset, o
    # segundo teste exportaria para o exportador do primeiro.
    LangfuseResourceManager.reset()
    spans = InMemorySpanExporter()
    provider = TracerProvider()
    cliente = Langfuse(
        public_key="pk-lf-teste",
        secret_key="sk-lf-teste",
        base_url="http://127.0.0.1:9",
        tracer_provider=provider,
        span_exporter=spans,
        mask=mask,
    )
    scores: list[dict[str, object]] = []
    cliente.create_score = lambda **kw: scores.append(kw)  # type: ignore[method-assign]
    tracing.reset_langfuse(cliente)
    spans.scores = scores  # type: ignore[attr-defined]
    yield spans
    tracing.reset_langfuse(None)
    provider.shutdown()
    LangfuseResourceManager.reset()


def _settings(settings_factory, **extra: object) -> AgentSettings:
    return settings_factory(
        langfuse_public_key="pk-lf-teste",
        langfuse_secret_key="sk-lf-teste",
        agent_api_key="chave-do-agente",
        **extra,
    )


def _atributos(spans) -> list[dict[str, object]]:
    tracing.get_langfuse(None).flush()  # type: ignore[arg-type]
    return [{**(span.attributes or {}), "name": span.name} for span in spans.get_finished_spans()]


def _do_tipo(atributos, tipo: str) -> list[dict[str, object]]:
    return [a for a in atributos if a.get("langfuse.observation.type") == tipo]


def _abrir(settings: AgentSettings, **extra: object) -> tracing.TurnTrace:
    base = {
        "run_id": "run-1",
        "user_id": USUARIO,
        "conversation_id": "conversa-1",
        "kind": "chat",
        "message": "oi",
    }
    base.update(extra)
    return start_turn_trace(settings, **base)  # type: ignore[arg-type]


async def test_tool_vira_span_com_entrada_e_saida_mascaradas(settings_factory, exportador):
    settings = _settings(settings_factory)
    trace = _abrir(settings)
    mcp = duplo_do_mcp(
        catalogo=CATALOGO,
        resultados={"list_meals": {"content": [{"type": "text", "text": RESULTADO}]}},
    )
    await turno(
        settings_factory,
        [
            [
                fragmento_de_tool(
                    0, id="c1", name="list_meals", arguments='{"date": "2026-12-08"}'
                ),
                fim("tool_calls"),
            ],
            [fragmento_de_texto("Frango.")],
        ],
        mcp_transport=mcp,
        trace=trace,
    )

    atributos = _atributos(exportador)
    (ferramenta,) = _do_tipo(atributos, "tool")
    assert ferramenta["langfuse.observation.metadata.tool"] == "list_meals"
    assert "2026-12-08" in str(ferramenta["langfuse.observation.input"])
    saida = str(ferramenta["langfuse.observation.output"])
    assert "250 g de frango" in saida
    # A máscara vale para o que a tool devolve, como para a fala da pessoa.
    assert "ana@exemplo.com" not in saida and "[email]" in saida
    assert "ana@exemplo.com" not in json.dumps(atributos, ensure_ascii=False, default=str)


async def test_sem_captura_de_tool_a_saida_nao_vai(settings_factory, exportador):
    settings = _settings(settings_factory, langfuse_capture_tool_io=False)
    trace = _abrir(settings)
    mcp = duplo_do_mcp(
        catalogo=CATALOGO,
        resultados={"list_meals": {"content": [{"type": "text", "text": RESULTADO}]}},
    )
    await turno(
        settings_factory,
        [
            [fragmento_de_tool(0, id="c1", name="list_meals", arguments="{}"), fim("tool_calls")],
            [fragmento_de_texto("Frango.")],
        ],
        mcp_transport=mcp,
        trace=trace,
    )

    tudo = json.dumps(_atributos(exportador), ensure_ascii=False, default=str)
    assert "250 g de frango" not in tudo


def test_saida_de_tool_longa_e_cortada(settings_factory, exportador):
    settings = _settings(settings_factory)
    trace = _abrir(settings)
    ferramenta = trace.tool("list_meals", {"q": "x"})
    ferramenta.end(is_error=False, result_chars=50_000, output="a" * 50_000)
    trace.finish(status="completed")

    (span,) = _do_tipo(_atributos(exportador), "tool")
    assert len(str(span["langfuse.observation.output"])) < 5_000


def test_erro_de_tool_vira_score_e_nivel(settings_factory, exportador):
    settings = _settings(settings_factory)
    trace = _abrir(settings)
    trace.tool("log_meal", {}).end(is_error=True, result_chars=3, output="não")
    trace.tool("list_meals", {}).fail("MCP_UNAVAILABLE")
    trace.finish(status="completed")

    spans = _do_tipo(_atributos(exportador), "tool")
    assert {s["langfuse.observation.level"] for s in spans} == {"WARNING", "ERROR"}
    nomes = [s["name"] for s in exportador.scores]
    assert nomes == ["tool_error", "tool_error"]
    assert all(s["trace_id"] == trace_id_for("run-1") for s in exportador.scores)
    assert {s["comment"] for s in exportador.scores} == {"log_meal", "list_meals: MCP_UNAVAILABLE"}


async def test_pausa_vira_evento_no_trace(settings_factory, exportador):
    settings = _settings(settings_factory)
    trace = _abrir(settings)
    await turno(
        settings_factory,
        [
            [
                fragmento_de_tool(0, id="c1", name="log_meal", arguments='{"kcal": 500}'),
                fim("tool_calls"),
            ]
        ],
        trace=trace,
    )

    eventos = _do_tipo(_atributos(exportador), "event")
    (pausa,) = [e for e in eventos if e["name"] == "pausa"]
    assert "confirm" in str(pausa["langfuse.observation.input"])
    assert "log_meal" in str(pausa["langfuse.observation.input"])


def test_retomada_recusada_vira_evento_e_score(settings_factory, exportador):
    settings = _settings(settings_factory)
    trace = _abrir(settings, kind="resume", message=None)
    trace.resumed({"approvals": {"c1": False, "c2": True}})
    trace.finish(status="completed")

    (evento,) = [e for e in _do_tipo(_atributos(exportador), "event") if e["name"] == "retomada"]
    assert "c1" in str(evento["langfuse.observation.output"])
    (score,) = exportador.scores
    assert score["name"] == "confirmation_refused"
    assert score["value"] == 1
    assert score["data_type"] == "BOOLEAN"
    assert score["trace_id"] == trace_id_for("run-1")


def test_retomada_aprovada_registra_score_zero(settings_factory, exportador):
    trace = _abrir(_settings(settings_factory), kind="resume", message=None)
    trace.resumed({"approvals": {"c1": True}})
    trace.finish(status="completed")
    (score,) = exportador.scores
    assert (score["name"], score["value"]) == ("confirmation_refused", 0)


def test_resposta_do_ask_user_vai_mascarada(settings_factory, exportador):
    trace = _abrir(_settings(settings_factory), kind="resume", message=None)
    trace.resumed({"answers": {"q1": "meu cpf é 123.456.789-09, 150 g"}})
    trace.finish(status="completed")

    (evento,) = [e for e in _do_tipo(_atributos(exportador), "event") if e["name"] == "retomada"]
    saida = str(evento["langfuse.observation.output"])
    assert "150 g" in saida and "123.456.789-09" not in saida
    assert exportador.scores == []


def test_erro_do_turno_tem_nivel_error_e_mensagem(settings_factory, exportador):
    trace = _abrir(_settings(settings_factory))
    trace.finish(
        status="error",
        error_code="AI_PROVIDER_UNAVAILABLE",
        error_message="O provedor caiu ao falar com ana@exemplo.com",
    )
    (raiz,) = _do_tipo(_atributos(exportador), "agent")
    assert raiz["langfuse.observation.level"] == "ERROR"
    mensagem = str(raiz["langfuse.observation.status_message"])
    assert mensagem.startswith("AI_PROVIDER_UNAVAILABLE: O provedor caiu")
    assert "ana@exemplo.com" not in mensagem


def test_tags_e_metadata_do_turno(settings_factory, exportador):
    settings = _settings(settings_factory, langfuse_environment="production")
    trace = _abrir(settings, client="app", model="z-ai/glm-5.3-flash", persona_group_id="g-1")
    trace.finish(status="completed")

    (raiz,) = _do_tipo(_atributos(exportador), "agent")
    tags = set(raiz["langfuse.trace.tags"])  # type: ignore[arg-type]
    assert {"chat", "client:app", "model:z-ai/glm-5.3-flash", "agent:community"} <= tags
    assert raiz["langfuse.trace.metadata.client"] == "app"
    assert raiz["langfuse.trace.metadata.conversation_type"] == "community"


def test_log_de_aviso_no_turno_vira_evento_e_leva_o_trace_id(settings_factory, exportador, caplog):
    trace = _abrir(_settings(settings_factory))
    logger = logging.getLogger("fatia_agent.chat.qualquer")
    with caplog.at_level(logging.WARNING), tracing.bound(trace):
        logger.warning("Falhou ao ler %s de ana@exemplo.com", "list_meals")
    logger.warning("fora do turno")
    trace.finish(status="completed")

    (registro, fora) = [r for r in caplog.records if r.name == "fatia_agent.chat.qualquer"]
    assert registro.trace_id == trace_id_for("run-1")  # type: ignore[attr-defined]
    assert getattr(fora, "trace_id", "-") == "-"
    (evento,) = [e for e in _do_tipo(_atributos(exportador), "event") if e["name"] == "log"]
    assert evento["langfuse.observation.level"] == "WARNING"
    assert "list_meals" in str(evento["langfuse.observation.status_message"])
    assert "ana@exemplo.com" not in str(evento["langfuse.observation.status_message"])


def test_trace_fora_do_turno_tem_pessoa_em_hmac_e_geracao(settings_factory, exportador):
    settings = _settings(settings_factory)
    tracing.record_generation(
        settings,
        name="reconhecer-refeicao",
        model="google/gemma-4-12b-qat",
        input={"imagem": "[imagem]"},
        output={"items": 2},
        user_id=USUARIO,
        tags=["api", "recognize-meal"],
    )
    atributos = _atributos(exportador)
    (geracao,) = _do_tipo(atributos, "generation")
    assert geracao["user.id"] == tracing.hashed_user_id(USUARIO, settings)
    assert "recognize-meal" in geracao["langfuse.trace.tags"]  # type: ignore[operator]
    assert USUARIO not in json.dumps(atributos, default=str)


def test_sem_chaves_os_ganchos_novos_nao_fazem_nada(settings_factory):
    tracing.reset_langfuse(None)
    trace = start_turn_trace(
        settings_factory(),
        run_id="r",
        user_id=USUARIO,
        conversation_id="c",
        kind="chat",
        message="oi",
        client="web",
    )
    trace.resumed({"approvals": {"c1": False}})
    trace.paused(())
    trace.tool("x", {"a": 1}).end(is_error=True, result_chars=1, output="y")
    with tracing.bound(trace):
        logging.getLogger("fatia_agent.x").warning("nada")
    trace.finish(status="error", error_code="X", error_message="y")


async def test_tools_da_equipe_viram_span_so_com_o_tamanho(settings_factory, exportador):
    """Os alunos não consentiram com a IA: da tool da equipe vai o desfecho, nunca o conteúdo."""

    class ToolsDaEquipe:
        async def call(
            self, name: str, arguments: dict[str, object]
        ) -> tuple[bool, dict[str, object]]:
            return False, {"erro": "sem acesso", "contato": "ana@exemplo.com"}

    trace = _abrir(_settings(settings_factory), kind="staff", conversation_type="staff")
    ok, _ = await tracing.TracedTools(ToolsDaEquipe(), trace).call("list_members", {"q": "ana"})
    trace.finish(status="completed")

    assert ok is False
    atributos = _atributos(exportador)
    (span,) = _do_tipo(atributos, "tool")
    assert span["langfuse.observation.level"] == "WARNING"
    assert "langfuse.observation.output" not in span
    assert "langfuse.observation.input" not in span
    assert span["langfuse.observation.metadata.result_chars"] > 0
    (raiz,) = _do_tipo(atributos, "agent")
    assert "agent:staff" in raiz["langfuse.trace.tags"]  # type: ignore[operator]
    assert [s["name"] for s in exportador.scores] == ["tool_error"]
