"""Superfície HTTP: saúde e contrato de erro."""

from fastapi.testclient import TestClient

from fatia_agent.api import create_app


def test_health_responde_200_mesmo_sem_provedor(settings_factory):
    """Agente sem IA é um serviço saudável que não faz inferência.

    Se /health ficasse vermelho aqui, o orquestrador reiniciaria em loop um
    container que está exatamente como deveria.
    """
    client = TestClient(create_app(settings_factory(ai_base_url="")))

    resposta = client.get("/health")

    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["status"] == "ok"
    assert corpo["ai"]["configured"] is False
    assert "AI_BASE_URL" in corpo["ai"]["reason"]


def test_health_diz_se_o_estado_do_chat_sobrevive_a_um_restart(settings_factory):
    """Em memória, uma pausa do chat morre no restart (ADR 023). O operador vê aqui."""
    em_memoria = TestClient(create_app(settings_factory())).get("/health").json()
    persistente = (
        TestClient(
            create_app(
                settings_factory(agent_checkpoint_database_url="postgresql://x@localhost/fatia")
            )
        )
        .get("/health")
        .json()
    )

    assert em_memoria["checkpointer"] == {"persistent": False, "reachable": None}
    # O DSN aponta para um banco que não aceita a conexão: persistente, e fora.
    assert persistente["checkpointer"] == {"persistent": True, "reachable": False}


def test_health_com_provedor_configurado_nao_traz_motivo(settings_factory):
    client = TestClient(create_app(settings_factory()))

    corpo = client.get("/health").json()

    # Igualdade exata de propósito: campo novo em `ai` tem de passar por aqui.
    # `unreviewed_models` vazio e `unreviewed_host` nulo afirmam, junto, que
    # provedor local não exige revisão nenhuma (#136) — ver
    # `test_allowed_models.py`.
    assert corpo["ai"] == {
        "configured": True,
        "reason": None,
        "unreviewed_host": None,
        "unreviewed_models": {},
    }


def test_capabilities_sem_provedor_responde_erro_nomeado(settings_factory):
    """A degradação atravessa o HTTP com um `code` estável.

    É esse código que o NestJS traduz para o cliente cair no caminho manual —
    uma mensagem em prosa não serviria, porque mudar o texto quebraria o outro
    lado sem aviso.
    """
    client = TestClient(create_app(settings_factory(ai_base_url="")))

    resposta = client.get("/capabilities")

    assert resposta.status_code == 503
    erro = resposta.json()["error"]
    assert erro["code"] == "AI_PROVIDER_NOT_CONFIGURED"
    assert "AI_BASE_URL" in erro["message"]


def test_capabilities_lista_o_modelo_de_cada_capacidade(settings_factory):
    client = TestClient(create_app(settings_factory()))

    corpo = client.get("/capabilities").json()

    assert corpo["capabilities"] == {
        "text": "ornith-1.0-9b",
        "vision": "google/gemma-4-12b-qat",
        "embedding": "text-embedding-nomic-embed-text-v1.5",
        # Local (LM Studio) não tem padrão de voz (#488) — declarada como ausente, não omitida.
        "transcription": None,
    }


def test_capacidade_sem_modelo_aparece_como_ausente(settings_factory):
    client = TestClient(create_app(settings_factory(ai_model_embedding="")))

    corpo = client.get("/capabilities").json()

    assert corpo["capabilities"]["embedding"] is None
    assert corpo["capabilities"]["text"] == "ornith-1.0-9b"


def test_visao_sem_modelo_proprio_anuncia_o_de_texto(settings_factory):
    """#482: no gateway revisado, a foto do chat aparece sempre que a IA funciona, pelo mesmo
    provedor — o modelo de texto também está na lista de visão."""
    client = TestClient(
        create_app(
            settings_factory(
                ai_base_url="https://openrouter.ai/api/v1",
                ai_api_key="or-token",
                ai_model_text="z-ai/glm-5.3-flash",
                ai_model_vision="",
            )
        )
    )

    corpo = client.get("/capabilities").json()

    assert corpo["capabilities"]["vision"] == "z-ai/glm-5.3-flash"


def test_visao_vazia_no_destino_local_continua_sem_foto(settings_factory):
    """No local não há lista que diga se o modelo de texto lê imagem: sem câmera (#482)."""
    client = TestClient(create_app(settings_factory(ai_model_vision="")))

    corpo = client.get("/capabilities").json()

    assert corpo["capabilities"]["vision"] is None


def test_capabilities_nao_ecoa_o_caminho_da_base_url(settings_factory):
    """A rota é anônima e o compose publica a porta em `0.0.0.0`.

    O path de um gateway carrega id de conta e nome do gateway; devolver a
    `AI_BASE_URL` inteira entregava os dois a um `curl` sem credencial.
    """
    client = TestClient(
        create_app(
            settings_factory(
                ai_base_url="https://gateway.ai.cloudflare.com/v1/f7a3c0de-conta/fatia-gw/openai",
                ai_api_key="cf-token",
            )
        )
    )

    corpo = client.get("/capabilities").json()

    assert corpo["provider_host"] == "gateway.ai.cloudflare.com"
    # Nem a conta nem o nome do gateway aparecem em lugar nenhum da resposta.
    bruto = client.get("/capabilities").text
    assert "f7a3c0de-conta" not in bruto
    assert "fatia-gw" not in bruto


def test_a_superficie_e_so_diagnostico_mais_as_rotas_de_inferencia(settings_factory):
    """Guarda de escopo, e de custo.

    A #134 não expunha rota de inferência nenhuma; a #139 expôs uma e a #248
    expõe a segunda (`/chat`); o `/title` nomeia a conversa (ADR 023) e o
    `/transcribe` é o ditado do chat (#141); o `/feedback` leva o voto ao trace
    do Langfuse (ADR 034) e não infere nada, mas também exige a chave; o
    `/read-label` lê o rótulo (#375), com a mesma chave do `/recognize-meal`. Todas são
    autenticadas por segredo compartilhado (ver `test_recognize_meal.py`,
    `chat/test_chat_route.py` e `chat/test_titulo.py`). Rota de inferência
    **anônima** seria um proxy aberto para o gateway pago — a fronteira de custo
    da ADR 018. Este teste existe para que a próxima tenha de passar por aqui
    antes de nascer.
    """
    app = create_app(settings_factory())

    caminhos = {rota.path for rota in app.routes}  # type: ignore[attr-defined]

    nossas = {
        caminho for caminho in caminhos if not caminho.startswith(("/openapi", "/docs", "/redoc"))
    }
    assert nossas == {
        "/health",
        "/capabilities",
        "/recognize-meal",
        "/read-label",
        "/chat",
        # O assistente da equipe (#411): mesmas duas credenciais do /chat.
        "/staff-chat",
        "/title",
        "/transcribe",
        "/feedback",
    }
