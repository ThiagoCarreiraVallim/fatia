"""O que pode e o que não pode ir ao Langfuse (#546, ADR 055, revisão do PR #551).

Regressões da revisão adversarial: cada teste aqui foi vermelho no head 2862a573. Nada sai
para a rede: cliente Langfuse real com exportador em memória (o mesmo de
`test_tracing_full.py`) e o `LangfuseFalso` de `test_prompt_registry.py`.
"""

import json
import threading

import pytest

from fatia_agent import prompt_registry, tracing
from fatia_agent.prompt_registry import PROMPTS, code_sha, resolve_prompt

from .chat.support import duplo_do_mcp, fim, fragmento_de_texto, fragmento_de_tool
from .chat.turno import CATALOGO, tool_do_catalogo, turno
from .test_prompt_registry import (  # noqa: F401
    NOME,
    LangfuseFalso,
    PromptFalso,
    _esperar_busca,
    _limpo,
)
from .test_tracing_full import (  # noqa: F401
    USUARIO,
    _abrir,
    _atributos,
    _do_tipo,
    _settings,
    exportador,
)

# O texto que o `/mcp` devolve no `get_me`: `JSON.stringify(data, null, 2)` do `MeView`
# (`USER_SELECT` + `ProfileService.view`) com o `pro`. O id cru, o nome, a data de
# nascimento, o WhatsApp e a foto como URL assinada.
GET_ME = {
    "id": USUARIO,
    "email": "ana@exemplo.com",
    "name": "Ana Beatriz Souza",
    "role": "USER",
    "timezone": "America/Sao_Paulo",
    "heightCm": 162,
    "sex": "FEMALE",
    "birthDate": "1991-03-14T00:00:00.000Z",
    "activityLevel": "MODERATE",
    "objective": "LOSE",
    "onboardedAt": "2026-01-02T10:00:00.000Z",
    "onboardingStep": None,
    "nickname": "Bia Fit",
    "bio": "Correndo atrás dos 10 km",
    "avatarVisibility": "MEMBERS",
    "keepMealPhotos": True,
    "shareShowBody": False,
    "whatsapp": "11 9 8765 4321",
    "whatsappOptIn": True,
    "loadUnit": "KG",
    "distanceUnit": "KM",
    "avatarUrl": "https://bucket.s3.amazonaws.com/u/avatar.jpg?X-Amz-Credential=AKIA%2F"
    "&X-Amz-Signature=deadbeefcafe",
    "mediaUploadEnabled": True,
    "emailChangeEnabled": True,
    "nameIsProvisional": False,
    "pro": {"tier": "PRO", "origin": "COMMUNITY", "community": "Academia Força", "until": None},
}
DADOS_DE_PERFIL = (
    ("id cru", USUARIO),
    ("nome", "Ana Beatriz Souza"),
    ("apelido", "Bia Fit"),
    ("nascimento", "1991-03-14"),
    ("whatsapp", "8765 4321"),
    ("url assinada", "X-Amz-Signature"),
    ("bio", "Correndo atrás"),
)


def _vazou(tudo: str, dados: tuple[tuple[str, str], ...]) -> list[str]:
    return [nome for nome, valor in dados if valor in tudo]


def _mcp_texto(dado: object) -> dict[str, object]:
    return {"content": [{"type": "text", "text": json.dumps(dado, ensure_ascii=False, indent=2)}]}


async def test_get_me_vai_ao_langfuse_so_como_tamanho(settings_factory, exportador):  # noqa: F811
    """Perfil fica fora da lista fechada: o span e a geração seguinte levam só o tamanho."""
    settings = _settings(settings_factory)
    trace = _abrir(settings)
    catalogo = [*CATALOGO, tool_do_catalogo("get_me", read_only=True)]
    await turno(
        settings_factory,
        [
            [fragmento_de_tool(0, id="c1", name="get_me", arguments="{}"), fim("tool_calls")],
            [fragmento_de_texto("Você tem 1,62 m.")],
        ],
        catalogo=catalogo,
        mcp_transport=duplo_do_mcp(catalogo=catalogo, resultados={"get_me": _mcp_texto(GET_ME)}),
        trace=trace,
    )
    atributos = _atributos(exportador)
    assert _vazou(json.dumps(atributos, ensure_ascii=False, default=str), DADOS_DE_PERFIL) == []
    (span,) = [s for s in _do_tipo(atributos, "tool") if s["name"] == "get_me"]
    assert span["langfuse.observation.metadata.result_chars"] == len(
        json.dumps(GET_ME, ensure_ascii=False, indent=2)
    )
    assert "langfuse.observation.output" not in span
    geracoes = _do_tipo(atributos, "generation")
    entrada = str(geracoes[-1]["langfuse.observation.input"])
    assert "[resultado de tool" in entrada


async def test_update_me_nao_leva_os_argumentos_ao_langfuse(settings_factory, exportador):  # noqa: F811
    """Os argumentos de uma tool de perfil também ficam fora: no span e na tool call reenviada."""
    settings = _settings(settings_factory)
    trace = _abrir(settings)
    catalogo = [*CATALOGO, tool_do_catalogo("update_me", read_only=True)]
    argumentos = json.dumps({"name": "Ana Nova", "birthDate": "1991-03-14"})
    await turno(
        settings_factory,
        [
            [
                fragmento_de_tool(0, id="c1", name="update_me", arguments=argumentos),
                fim("tool_calls"),
            ],
            [fragmento_de_texto("Pronto.")],
        ],
        catalogo=catalogo,
        mcp_transport=duplo_do_mcp(
            catalogo=catalogo, resultados={"update_me": _mcp_texto({"ok": True})}
        ),
        trace=trace,
    )
    tudo = json.dumps(_atributos(exportador), ensure_ascii=False, default=str)
    assert "Ana Nova" not in tudo
    assert "1991-03-14" not in tudo


async def test_tool_de_dominio_leva_entrada_e_saida_sem_dado_de_pessoa(
    settings_factory,
    exportador,  # noqa: F811
):
    """Refeição está na lista fechada, mas id cru, `*Id` de pessoa, quem criou e URL assinada
    saem do JSON antes — no span e na mensagem de tool da geração seguinte."""
    settings = _settings(settings_factory)
    trace = _abrir(settings)
    refeicao = {
        "id": "f2a3b4c5-0000-4000-8000-000000000001",
        "userId": USUARIO,
        "type": "LUNCH",
        "items": [{"name": "arroz branco cozido", "grams": 150, "kcal": 192}],
        "photoUrl": "https://bucket.s3.amazonaws.com/m/1.jpg?X-Amz-Signature=cafe",
        "createdBy": {"id": "p-1", "name": "Prof. João Pedro", "email": "joao@exemplo.com"},
        "assignedByUserId": "u-trainer-1",
    }
    await turno(
        settings_factory,
        [
            [
                fragmento_de_tool(
                    0, id="c1", name="list_meals", arguments='{"date": "2026-12-09"}'
                ),
                fim("tool_calls"),
            ],
            [fragmento_de_texto("Você almoçou arroz.")],
        ],
        mcp_transport=duplo_do_mcp(
            catalogo=CATALOGO, resultados={"list_meals": _mcp_texto({"meals": [refeicao]})}
        ),
        trace=trace,
    )
    atributos = _atributos(exportador)
    tudo = json.dumps(atributos, ensure_ascii=False, default=str)
    assert (
        _vazou(
            tudo,
            (
                ("id cru", USUARIO),
                ("quem criou", "Prof. João Pedro"),
                ("url assinada", "X-Amz-Signature"),
                ("id de pessoa", "u-trainer-1"),
            ),
        )
        == []
    )
    (span,) = _do_tipo(atributos, "tool")
    assert "arroz branco cozido" in str(span["langfuse.observation.output"])
    assert "2026-12-09" in str(span["langfuse.observation.input"])
    geracoes = _do_tipo(atributos, "generation")
    assert "arroz branco cozido" in str(geracoes[-1]["langfuse.observation.input"])


def test_filtro_de_chaves_e_recursivo():
    filtrado = tracing.redact_personal(
        {
            "id": "x",
            "userId": "u",
            "memberIds": ["a", "b"],
            "nickname": "Bia",
            "whatsapp": "11",
            "phoneNumber": "11",
            "email": "a@b.c",
            "avatar": {"url": "https://s"},
            "url": "https://assinada",
            "imageUrl": "https://assinada",
            "items": [{"name": "aveia", "grams": 40, "foodId": "f-1"}],
            "student": {"name": "Carlos", "progress": 3},
            "rows": [{"name": "Carlos", "birthDate": "1990-01-01"}],
            "exerciseId": "e-1",
        }
    )
    assert filtrado == {
        "id": "[removido]",
        "userId": "[removido]",
        "memberIds": "[removido]",
        "nickname": "[removido]",
        "whatsapp": "[removido]",
        "phoneNumber": "[removido]",
        "email": "[removido]",
        "avatar": "[removido]",
        "url": "[removido]",
        "imageUrl": "[removido]",
        # Nome de alimento e id de coisa (não de gente) ficam: é o que se depura.
        "items": [{"name": "aveia", "grams": 40, "foodId": "f-1"}],
        "student": "[removido]",
        # Objeto com cara de pessoa (nascimento, e-mail…) perde o nome junto.
        "rows": [{"name": "[removido]", "birthDate": "[removido]"}],
        "exerciseId": "e-1",
    }


@pytest.mark.parametrize(
    "dado",
    [
        "123.456.789-09",
        "123456789-09",  # CPF só com o traço
        "123 456 789 09",  # CPF com espaços
        "12345678909",
        "CPF12345678909",  # colado na palavra
        "12.345.678/0001-90",
        "12345678000190",
        "(11) 98765-4321",
        "+55 11 98765-4321",
        "11987654321",
        "987654321",  # celular sem DDD e sem traço
        "98765-4321",
        "11 9 8765 4321",  # celular com o 9 separado
        "3456-7890",  # fixo sem DDD
        "(11) 3456-7890",
    ],
)
def test_mask_cobre_formatos_comuns(dado: str):
    mascarado = str(tracing.mask(data=f"meu dado: {dado}."))
    assert dado not in mascarado, mascarado
    assert "[" in mascarado


@pytest.mark.parametrize(
    "texto",
    [
        "250 g de frango",
        "1200 kcal",
        "almoço às 12:30, jantar às 19:45",
        "2026-12-09",
        "09/12/2026",
        "2026-12-09T14:30:00.000Z",
        USUARIO,
        "12345678-1234-4123-8123-123456789012",  # UUID só de dígitos nos grupos
        "123e4567-e89b-12d3-a456-426614174000",
        "0123456789abcdef0123456789abcdef",  # o HMAC da pessoa
        "3 séries de 12 com 40 kg",
        "R$ 19,90",
        "100.5 g, 2,5 L de água",
        "10 000 passos",
        "1733750000000",  # timestamp em ms
        "peso 82,4 kg; cintura 90 cm",
    ],
)
def test_mask_nao_mexe_em_numero_comum(texto: str):
    assert tracing.mask(data=texto) == texto


def test_mask_vem_antes_do_corte(settings_factory, exportador):  # noqa: F811
    """O corte de 4.000 caracteres partia um CPF no meio, e o pedaço já não casava com o `mask`."""
    settings = _settings(settings_factory)
    trace = _abrir(settings)
    saida = "x" * (tracing.TOOL_IO_MAX_CHARS - 6) + " 123.456.789-09 fim"
    trace.tool("list_meals", {}).end(is_error=False, result_chars=len(saida), output=saida)
    trace.finish(status="completed")
    (span,) = _do_tipo(_atributos(exportador), "tool")
    assert "123.4" not in str(span["langfuse.observation.output"])


def test_prompt_gigante_do_langfuse_volta_ao_codigo(settings_factory):
    """O `code_sha` é público (sha256 do texto do repositório): não segura um prompt de 2 MB."""
    code = PROMPTS[NOME]()
    gigante = "x" * 2_000_000
    falso = LangfuseFalso({NOME: PromptFalso(gigante, {"code_sha": code_sha(code)})})
    tracing.reset_langfuse(falso)  # type: ignore[arg-type]
    settings = _settings(settings_factory)
    resolve_prompt(settings, NOME)
    _esperar_busca(falso)
    ref = resolve_prompt(settings, NOME)
    assert ref.text == code
    assert ref.version is None


def test_prompt_do_langfuse_um_pouco_maior_vale(settings_factory):
    code = PROMPTS[NOME]()
    editado = code + "\nSeja breve."
    falso = LangfuseFalso({NOME: PromptFalso(editado, {"code_sha": code_sha(code)})})
    tracing.reset_langfuse(falso)  # type: ignore[arg-type]
    settings = _settings(settings_factory)
    resolve_prompt(settings, NOME)
    _esperar_busca(falso)
    assert resolve_prompt(settings, NOME).text == editado


def test_resolve_prompt_nao_levanta_quando_a_thread_nao_sobe(settings_factory, monkeypatch):
    """Sem thread (`RuntimeError: can't start new thread`) o chat segue com o texto do código,
    e a chave não fica presa em `_in_flight`."""
    falso = LangfuseFalso({})
    tracing.reset_langfuse(falso)  # type: ignore[arg-type]
    settings = _settings(settings_factory)

    def sem_thread(self: threading.Thread) -> None:
        raise RuntimeError("can't start new thread")

    monkeypatch.setattr(threading.Thread, "start", sem_thread)
    try:
        ref = resolve_prompt(settings, NOME)
    except RuntimeError as exc:
        pytest.fail(f"resolve_prompt levantou: {exc}")
    finally:
        monkeypatch.undo()
        presa = (NOME, "production") in prompt_registry._in_flight
        prompt_registry._in_flight.clear()
    assert ref.text == PROMPTS[NOME]()
    assert not presa, "a chave ficou presa em _in_flight"


class _StaffFalso:
    async def call(self, name: str, arguments: dict) -> tuple[bool, dict]:
        return True, {
            "members": [
                {
                    "membershipId": "m-1",
                    "name": "Carlos Alberto Lima",
                    "lastLogDaysAgo": 12,
                    "weightTrend": "+3,1 kg em 30 dias",
                }
            ]
        }


async def test_assistente_da_equipe_nao_leva_dado_de_aluno_ao_langfuse(
    settings_factory,
    exportador,  # noqa: F811
):
    """Os alunos não consentiram: das tools da equipe vai só o tamanho, nem a entrada."""
    settings = _settings(settings_factory)
    trace = _abrir(settings, kind="staff", user_id=None, conversation_type="staff")
    await tracing.TracedTools(_StaffFalso(), trace).call("find_members", {"q": "Carlos"})
    trace.finish(status="completed", output="ok")
    atributos = _atributos(exportador)
    tudo = json.dumps(atributos, ensure_ascii=False, default=str)
    assert "Carlos" not in tudo
    assert "+3,1 kg" not in tudo
    (span,) = _do_tipo(atributos, "tool")
    assert span["langfuse.observation.metadata.result_chars"] > 0


def test_assistente_da_equipe_nao_leva_resultado_de_tool_na_geracao(
    settings_factory,
    exportador,  # noqa: F811
):
    settings = _settings(settings_factory)
    trace = _abrir(settings, kind="staff", user_id=None, conversation_type="staff")
    trace.generation(
        model="m",
        messages=[
            {"role": "user", "content": "quem sumiu?"},
            {
                "role": "assistant",
                "content": "",
                "tool_calls": [
                    {"id": "t1", "function": {"name": "list_meals", "arguments": '{"q": "x"}'}}
                ],
            },
            {"role": "tool", "tool_call_id": "t1", "content": "Carlos Alberto Lima"},
        ],
    ).fail("X")
    trace.finish(status="completed")
    assert "Carlos" not in json.dumps(_atributos(exportador), ensure_ascii=False, default=str)


def test_pseudonimo_usa_a_chave_propria_e_sem_chave_nao_ha_pessoa(settings_factory):
    propria = settings_factory(langfuse_user_hmac_key="chave-propria", agent_api_key="agente")
    so_agente = settings_factory(agent_api_key="agente")
    nenhuma = settings_factory(agent_api_key="")
    assert tracing.hashed_user_id(USUARIO, propria) != tracing.hashed_user_id(USUARIO, so_agente)
    assert tracing.hashed_user_id(USUARIO, so_agente) is not None
    assert tracing.hashed_user_id(USUARIO, nenhuma) is None


def test_sem_chave_alguma_o_trace_vai_sem_pessoa(settings_factory, exportador):  # noqa: F811
    settings = settings_factory(
        langfuse_public_key="pk-lf-teste", langfuse_secret_key="sk-lf-teste", agent_api_key=""
    )
    trace = _abrir(settings)
    trace.finish(status="completed")
    (raiz,) = _do_tipo(_atributos(exportador), "agent")
    assert "user.id" not in raiz


def test_texto_que_nao_e_json_inteiro_tambem_perde_as_chaves_de_pessoa():
    cercado = '<<<RESULTADO DE list_meals>>>\n{"userId": "u-1", "kcal": 300}\n<<<FIM>>>'
    assert tracing._text_for_trace(cercado) == (
        '<<<RESULTADO DE list_meals>>>\n{\n "userId": "[removido]",\n "kcal": 300\n}\n<<<FIM>>>'
    )
    quebrado = 'falhou: {"userId": "u-1", "avatarUrl": "https://x", "kcal": 300'
    saida = tracing._text_for_trace(quebrado)
    assert "u-1" not in saida and "https://x" not in saida and '"kcal": 300' in saida


def test_resultado_de_tool_sem_tool_call_id_vai_so_como_tamanho():
    saida = tracing.messages_for_trace([{"role": "tool", "content": '{"kcal": 300}'}], tool_io=True)
    assert saida == [{"role": "tool", "content": "[resultado de tool, 13 caracteres]"}]
