"""Chamadas de IA fora do turno (#546): foto, rótulo, título e ditado viram trace.

O `apps/api` manda quem pediu em `X-Fatia-Trace-User`, já como o HMAC que o
chat usa: o id cru não viaja, e o agente só confere o formato.
"""

import base64
import json

import pytest
from fastapi.testclient import TestClient
from langfuse import Langfuse
from langfuse._client.resource_manager import LangfuseResourceManager
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from fatia_agent import tracing
from fatia_agent.api import create_app
from fatia_agent.providers.base import Usage
from fatia_agent.tracing import hashed_user_id, mask

from .recognition.test_recognize_meal import JPEG_MINIMO, RESPOSTA_BOA, VisaoFalsa

USUARIO = "6a1f0f8e-3d0e-4d8f-9a55-0c1d2e3f4a5b"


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
    tracing.reset_langfuse(cliente)
    yield spans
    tracing.reset_langfuse(None)
    provider.shutdown()
    LangfuseResourceManager.reset()


def test_foto_de_refeicao_vira_geracao_com_a_pessoa_em_hmac(
    settings_factory, monkeypatch, exportador
):
    import fatia_agent.api as modulo

    uso = Usage(model="google/gemma-4-12b-qat", input_units=1200, output_units=90)
    monkeypatch.setattr(
        modulo, "build_provider", lambda _settings, **_kw: VisaoFalsa(RESPOSTA_BOA, uso)
    )
    settings = settings_factory(
        langfuse_public_key="pk-lf-teste",
        langfuse_secret_key="sk-lf-teste",
        agent_api_key="chave-do-agente",
    )
    resposta = TestClient(create_app(settings)).post(
        "/recognize-meal",
        json={
            "image_base64": base64.b64encode(JPEG_MINIMO).decode("ascii"),
            "media_type": "image/jpeg",
        },
        # O `apps/api` manda o HMAC, nunca o id cru.
        headers={
            "X-Fatia-Agent-Key": "chave-do-agente",
            "X-Fatia-Trace-User": hashed_user_id(USUARIO, settings),
        },
    )
    assert resposta.status_code == 200

    tracing.get_langfuse(settings).flush()  # type: ignore[union-attr]
    atributos = [dict(s.attributes or {}) for s in exportador.get_finished_spans()]
    (geracao,) = [a for a in atributos if a.get("langfuse.observation.type") == "generation"]
    assert geracao["user.id"] == hashed_user_id(USUARIO, settings)
    assert "recognize-meal" in geracao["langfuse.trace.tags"]  # type: ignore[operator]
    assert geracao["langfuse.observation.model.name"] == "google/gemma-4-12b-qat"
    tudo = json.dumps(atributos, default=str)
    assert USUARIO not in tudo
    assert base64.b64encode(JPEG_MINIMO).decode("ascii") not in tudo
    assert "arroz branco cozido" in tudo


def test_cabecalho_fora_do_formato_e_ignorado(settings_factory, monkeypatch, exportador):
    import fatia_agent.api as modulo

    monkeypatch.setattr(
        modulo, "build_provider", lambda _settings, **_kw: VisaoFalsa(RESPOSTA_BOA, None)
    )
    settings = settings_factory(
        langfuse_public_key="pk-lf-teste",
        langfuse_secret_key="sk-lf-teste",
        agent_api_key="chave-do-agente",
    )
    resposta = TestClient(create_app(settings)).post(
        "/recognize-meal",
        json={
            "image_base64": base64.b64encode(JPEG_MINIMO).decode("ascii"),
            "media_type": "image/jpeg",
        },
        headers={"X-Fatia-Agent-Key": "chave-do-agente", "X-Fatia-Trace-User": USUARIO},
    )
    assert resposta.status_code == 200
    tracing.get_langfuse(settings).flush()  # type: ignore[union-attr]
    tudo = json.dumps([dict(s.attributes or {}) for s in exportador.get_finished_spans()])
    assert USUARIO not in tudo


def test_turno_pela_rota_leva_cliente_e_a_recusa_vira_score(
    settings_factory, monkeypatch, exportador
):
    from .chat.support import fim, fragmento_de_texto, fragmento_de_tool
    from .chat.test_chat_route import BEARER, app_com, corpo
    from .chat.turno import quadros

    scores: list[dict[str, object]] = []
    monkeypatch.setattr(
        tracing.get_langfuse(None),  # type: ignore[arg-type]
        "create_score",
        lambda **kw: scores.append(kw),
    )
    client, _, _ = app_com(
        settings_factory,
        turnos=[
            [fragmento_de_tool(0, id="c1", name="log_meal", arguments="{}"), fim("tool_calls")],
            [fragmento_de_texto("Tudo bem, não registrei.")],
        ],
        monkeypatch=monkeypatch,
        langfuse_public_key="pk-lf-teste",
        langfuse_secret_key="sk-lf-teste",
    )
    cabecalhos = {**BEARER, "X-Fatia-Client": "app"}
    pausa = quadros([client.post("/chat", json=corpo(message="almocei"), headers=cabecalhos).text])
    interrupcao = next(
        d["__interrupt__"][0] for n, d in pausa if n == "updates" and "__interrupt__" in d
    )
    client.post(
        "/chat",
        json=corpo(
            resume={"interruptId": interrupcao["id"], "value": {"approvals": {"c1": False}}}
        ),
        headers=cabecalhos,
    )

    tracing.get_langfuse(None).flush()  # type: ignore[union-attr, arg-type]
    atributos = [{**(s.attributes or {}), "name": s.name} for s in exportador.get_finished_spans()]
    raizes = [a for a in atributos if a.get("langfuse.observation.type") == "agent"]
    assert [r["name"] for r in raizes] == ["chat-chat", "chat-resume"]
    assert all("client:app" in r["langfuse.trace.tags"] for r in raizes)  # type: ignore[operator]
    assert {a["name"] for a in atributos if a.get("langfuse.observation.type") == "event"} >= {
        "pausa",
        "retomada",
    }
    assert [(s["name"], s["value"]) for s in scores] == [("confirmation_refused", 1)]


def test_cabecalho_longo_demais_e_ignorado_e_nao_derruba_a_foto(
    settings_factory, monkeypatch, exportador
):
    """O header é só agrupamento do painel: fora do formato, some — nunca um 422 na foto."""
    import fatia_agent.api as modulo

    monkeypatch.setattr(
        modulo, "build_provider", lambda _settings, **_kw: VisaoFalsa(RESPOSTA_BOA, None)
    )
    settings = settings_factory(
        langfuse_public_key="pk-lf-teste",
        langfuse_secret_key="sk-lf-teste",
        agent_api_key="chave-do-agente",
    )
    longo = "a" * 65
    resposta = TestClient(create_app(settings)).post(
        "/recognize-meal",
        json={
            "image_base64": base64.b64encode(JPEG_MINIMO).decode("ascii"),
            "media_type": "image/jpeg",
        },
        headers={"X-Fatia-Agent-Key": "chave-do-agente", "X-Fatia-Trace-User": longo},
    )
    assert resposta.status_code == 200
    tracing.get_langfuse(settings).flush()  # type: ignore[union-attr]
    tudo = json.dumps([dict(s.attributes or {}) for s in exportador.get_finished_spans()])
    assert longo not in tudo
