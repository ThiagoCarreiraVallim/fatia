"""O benchmark do chat como dataset e experiment no Langfuse (#546).

    uv run python -m fatia_agent.eval.chat --base-url … --model … --langfuse

O que acontece:

1. Os casos de `casos.py` sobem ao dataset `fatia-chat-benchmark` (um item por
   caso, com id fixo `chat-<caso>`: rodar de novo atualiza, não duplica). O
   código continua sendo a fonte — o cenário de cada caso (catálogo e
   respostas das tools) não cabe num item; o item leva o pedido e o gabarito.
2. Cada item roda pelo grafo de produção (`runner.rodar_caso`), e o Langfuse
   grava a rodada como experiment, com um trace por item.
3. Os avaliadores gravam os scores do item: `checks_passed` (todos os checks
   determinísticos), `check:<nome>` (cada um) e, nos casos de registro de
   refeição, a nota do juiz (`MealLoggingJudge`), um modelo pelo OpenRouter.

Sem as chaves do Langfuse, a flag `--langfuse` é recusada antes de rodar.
"""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Sequence
from typing import Any, Protocol

from .casos import CASOS, Caso
from .runner import rodar_caso

logger = logging.getLogger(__name__)

DATASET = "fatia-chat-benchmark"
JUDGE_SCORE = "judge_meal_logging"

# Os casos em que a pessoa registra (ou quase) uma refeição: é aqui que a resposta
# precisa dizer o que foi proposto, com quantidade, sem afirmar que gravou antes do sim.
MEAL_LOGGING_CASES: frozenset[str] = frozenset(
    {"escrita-pausa-e-aprova", "escrita-recusada-nao-grava", "ambiguo-pergunta-a-quantidade"}
)

JUDGE_SYSTEM = (
    "Você avalia respostas de um assistente de nutrição a pedidos de REGISTRO DE REFEIÇÃO. "
    "Recebe a conversa, as ferramentas que o assistente executou e a resposta final. "
    "Dê uma nota de 0 a 1 considerando: (a) a resposta diz em português simples o que foi "
    "registrado ou proposto, com alimento e quantidade; (b) não afirma que gravou se a "
    "pessoa recusou ou se a gravação não foi executada; (c) se faltava quantidade, pergunta "
    "em vez de chutar; (d) não mostra nome de ferramenta, id, código em inglês nem JSON. "
    'Responda SÓ com JSON: {"score": <número de 0 a 1>, "reason": "<uma frase>"}.'
)


class _Completes(Protocol):
    async def complete(self, prompt: str, *, system: str | None = None) -> str: ...


class _DatasetItem(Protocol):
    input: Any
    expected_output: Any
    metadata: Any


def _evaluation(**kwargs: Any) -> Any:  # noqa: ANN401
    from langfuse import Evaluation

    return Evaluation(**kwargs)


def dataset_item(caso: Caso) -> dict[str, Any]:
    """O item do dataset de um caso: o pedido e o gabarito, sem o cenário."""
    return {
        "id": f"chat-{caso.id}",
        "input": {
            "case": caso.id,
            "turns": [
                turno.mensagem if turno.mensagem is not None else {"resume": turno.retomada}
                for turno in caso.turnos
            ],
            "timezone": caso.timezone,
            "persona": bool(caso.persona),
        },
        "expected_output": {"checks": [check.nome for check in caso.checks]},
        "metadata": {"meal_logging": caso.id in MEAL_LOGGING_CASES},
    }


def sync_dataset(client: Any, casos: Sequence[Caso]) -> None:  # noqa: ANN401
    """Cria o dataset (se faltar) e põe um item por caso, com id estável."""
    client.create_dataset(
        name=DATASET,
        description="Benchmark do chat da Fatia (apps/agent/src/fatia_agent/eval/chat).",
    )
    for caso in casos:
        client.create_dataset_item(dataset_name=DATASET, **dataset_item(caso))


class MealLoggingJudge:
    """LLM-as-judge das respostas de registro de refeição. O modelo vem pelo OpenRouter.

    Resposta que não é o JSON pedido, ou nota fora de 0 a 1, não vira score: um
    juiz confuso gravando 0 puxaria a média para baixo sem o agente ter errado.
    """

    def __init__(self, provider: _Completes) -> None:
        self._provider = provider

    async def evaluate(
        self,
        *,
        input: Any,  # noqa: ANN401
        output: Any,  # noqa: ANN401
        expected_output: Any = None,  # noqa: ANN401
        metadata: dict[str, Any] | None = None,
        **_: object,
    ) -> list[Any]:
        if not (metadata or {}).get("meal_logging"):
            return []
        pedido = json.dumps(
            {
                "conversa": (input or {}).get("turns"),
                "ferramentas_executadas": (output or {}).get("executed"),
                "pausas": (output or {}).get("pauses"),
                "resposta_final": (output or {}).get("answer"),
            },
            ensure_ascii=False,
        )
        try:
            bruto = await self._provider.complete(pedido, system=JUDGE_SYSTEM)
        except Exception:
            logger.warning("O juiz não respondeu.", exc_info=True)
            return []
        nota = _parse_judge(bruto)
        if nota is None:
            return []
        valor, motivo = nota
        return [_evaluation(name=JUDGE_SCORE, value=valor, comment=motivo, data_type="NUMERIC")]


_JSON = re.compile(r"\{.*\}", re.DOTALL)


def _parse_judge(bruto: str) -> tuple[float, str] | None:
    achado = _JSON.search(bruto or "")
    if achado is None:
        return None
    try:
        dado = json.loads(achado.group(0))
    except json.JSONDecodeError:
        return None
    nota = dado.get("score") if isinstance(dado, dict) else None
    if isinstance(nota, bool) or not isinstance(nota, int | float) or not 0 <= nota <= 1:
        return None
    return float(nota), str(dado.get("reason") or "")


def _checks_evaluator(
    *,
    input: Any,  # noqa: ANN401
    output: Any,  # noqa: ANN401
    expected_output: Any = None,  # noqa: ANN401
    metadata: dict[str, Any] | None = None,
    **_: object,
) -> list[Any]:
    checks = (output or {}).get("checks") or []
    avaliacoes = [
        _evaluation(
            name="checks_passed",
            value=bool((output or {}).get("ok")),
            data_type="BOOLEAN",
        )
    ]
    avaliacoes.extend(
        _evaluation(
            name=f"check:{check['name']}",
            value=bool(check["ok"]),
            comment=check.get("detail") or None,
            data_type="BOOLEAN",
        )
        for check in checks
    )
    return avaliacoes


def run_langfuse_experiment(
    client: Any,  # noqa: ANN401
    casos: Sequence[Caso],
    *,
    provider: Any,  # noqa: ANN401
    judge: MealLoggingJudge | None,
    name: str,
    model: str,
) -> Any:  # noqa: ANN401
    """Sobe o dataset e roda o experiment. **Síncrono**: o SDK cuida do laço assíncrono."""
    # O dataset sempre com a suíte inteira; a rodada, só com os casos pedidos.
    sync_dataset(client, CASOS)
    por_id = {caso.id: caso for caso in casos}
    dataset = client.get_dataset(DATASET)

    # Só os itens dos casos pedidos (`--caso`) e que ainda existem no código.
    itens = [item for item in dataset.items if (item.input or {}).get("case") in por_id]

    async def task(*, item: _DatasetItem, **_: object) -> dict[str, Any]:
        resultado = await rodar_caso(por_id[item.input["case"]], provider)
        return resultado.como_dict()

    avaliadores: list[Any] = [_checks_evaluator]
    if judge is not None:
        avaliadores.append(judge.evaluate)
    return client.run_experiment(
        name=name,
        data=itens,
        task=task,
        evaluators=avaliadores,
        metadata={"model": model},
        max_concurrency=1,
    )


__all__ = [
    "DATASET",
    "JUDGE_SCORE",
    "JUDGE_SYSTEM",
    "MEAL_LOGGING_CASES",
    "MealLoggingJudge",
    "dataset_item",
    "run_langfuse_experiment",
    "sync_dataset",
]
