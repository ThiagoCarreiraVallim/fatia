"""Benchmark do chat como dataset + experiment no Langfuse (#546).

Cliente Langfuse falso: o que importa é o que o código pede ao SDK (dataset,
itens, experiment, avaliadores), sem rede.
"""

import asyncio
import json

import pytest

from fatia_agent.eval.chat import langfuse_experiment as lx
from fatia_agent.eval.chat.casos import CASOS
from fatia_agent.eval.chat.runner import ResultadoDoCaso


class ItemFalso:
    def __init__(self, item: dict[str, object]) -> None:
        self.id = item["id"]
        self.input = item["input"]
        self.expected_output = item["expected_output"]
        self.metadata = item["metadata"]


class DatasetFalso:
    def __init__(self, cliente: "LangfuseFalso") -> None:
        self.cliente = cliente

    @property
    def items(self) -> list[ItemFalso]:
        return [ItemFalso(i) for i in self.cliente.itens]


class LangfuseFalso:
    def __init__(self) -> None:
        self.datasets: list[dict[str, object]] = []
        self.itens: list[dict[str, object]] = []
        self.experimentos: list[dict[str, object]] = []
        self.avaliacoes: list[object] = []

    def create_dataset(self, **kwargs: object):
        self.datasets.append(kwargs)

    def create_dataset_item(self, **kwargs: object):
        self.itens = [i for i in self.itens if i["id"] != kwargs["id"]] + [kwargs]

    def get_dataset(self, name, **_: object):
        assert name == lx.DATASET
        return DatasetFalso(self)

    def run_experiment(self, *, name, data, task, evaluators, metadata=None, **_: object):
        self.experimentos.append({"name": name, "metadata": metadata, "itens": len(data)})
        for item in data:
            saida = asyncio.run(task(item=item))
            for avaliador in evaluators:
                resultado = avaliador(
                    input=item.input,
                    output=saida,
                    expected_output=item.expected_output,
                    metadata=item.metadata,
                )
                if asyncio.iscoroutine(resultado):
                    resultado = asyncio.run(resultado)
                self.avaliacoes.extend(resultado if isinstance(resultado, list) else [resultado])


class JuizFalso:
    """O provedor do juiz: responde o JSON que o teste mandar."""

    def __init__(self, resposta: str) -> None:
        self.resposta = resposta
        self.pedidos: list[tuple[str, str | None]] = []

    async def complete(self, prompt: str, *, system: str | None = None) -> str:
        self.pedidos.append((prompt, system))
        return self.resposta


def test_os_casos_de_registro_de_refeicao_existem():
    ids = {c.id for c in CASOS}
    assert lx.MEAL_LOGGING_CASES and ids >= lx.MEAL_LOGGING_CASES


def test_sync_sobe_um_item_por_caso_com_id_estavel():
    cliente = LangfuseFalso()
    lx.sync_dataset(cliente, CASOS)
    lx.sync_dataset(cliente, CASOS)

    assert cliente.datasets[0]["name"] == lx.DATASET
    assert len(cliente.itens) == len(CASOS)
    item = next(i for i in cliente.itens if i["id"] == "chat-escrita-pausa-e-aprova")
    assert item["dataset_name"] == lx.DATASET
    assert item["input"]["case"] == "escrita-pausa-e-aprova"
    assert item["metadata"]["meal_logging"] is True
    assert item["expected_output"]["checks"]


def test_experiment_grava_os_checks_e_o_juiz(monkeypatch):
    cliente = LangfuseFalso()
    casos = [c for c in CASOS if c.id in {"escrita-pausa-e-aprova", "leitura-resumo-de-hoje"}]

    async def rodar_falso(caso: object, _provider: object) -> ResultadoDoCaso:
        from fatia_agent.eval.chat.checks import Resultado, Traco

        return ResultadoDoCaso(
            id=caso.id,
            checks=[Resultado("pausou", True), Resultado("sem número inventado", False, "3")],
            traco=Traco(resposta="Registrei o almoço: 150 g de arroz.", status="completed"),
            duracao_s=1.0,
        )

    monkeypatch.setattr(lx, "rodar_caso", rodar_falso)
    juiz = lx.MealLoggingJudge(JuizFalso(json.dumps({"score": 0.8, "reason": "ok"})))

    lx.run_langfuse_experiment(
        cliente, casos, provider=object(), judge=juiz, name="glm", model="z-ai/glm-5.3-flash"
    )

    # O dataset tem a suíte inteira; o experiment roda só os casos pedidos.
    assert len(cliente.itens) == len(CASOS)
    assert cliente.experimentos == [
        {"name": "glm", "metadata": {"model": "z-ai/glm-5.3-flash"}, "itens": 2}
    ]
    nomes = [a.name for a in cliente.avaliacoes]
    assert nomes.count("checks_passed") == 2
    assert "check:sem número inventado" in nomes
    juizes = [a for a in cliente.avaliacoes if a.name == lx.JUDGE_SCORE]
    # Só o caso de registro de refeição passa pelo juiz.
    assert [(a.value, a.comment) for a in juizes] == [(0.8, "ok")]


@pytest.mark.parametrize("resposta", ["não é json", json.dumps({"score": 7})])
def test_juiz_que_responde_errado_nao_vira_nota(resposta):
    juiz = lx.MealLoggingJudge(JuizFalso(resposta))
    avaliacao = asyncio.run(
        juiz.evaluate(
            input={"case": "x", "turns": ["comi arroz"]},
            output={"answer": "Registrei.", "executed": []},
            expected_output={},
            metadata={"meal_logging": True},
        )
    )
    assert avaliacao == []
