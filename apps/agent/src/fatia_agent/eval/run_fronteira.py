"""O runner do eval da fronteira de tools (`docs/eval-fronteira-de-tools.md`).

    uv run python -m fatia_agent.eval.run_fronteira rodar \\
      --braco A --split dev \\
      --base-url https://openrouter.ai/api/v1 --modelo google/gemma-4-31b-it \\
      --chat-extra '{"provider":{"order":["deepinfra"],"allow_fallbacks":false},"temperature":1}' \\
      --saida /tmp/fronteira-a-dev

    uv run python -m fatia_agent.eval.run_fronteira comparar /tmp/fronteira-a /tmp/fronteira-b

**O caminho de conversa é o do produto.** O mesmo grafo (`montar_grafo`), o
mesmo prompt, o mesmo recorte de três camadas, o mesmo `/mcp` com o mesmo JWT.
O que o runner faz por fora é o que a pessoa faria na tela: aprovar cada escrita
que o portão mostra, retomando a pausa pelo `tool_call_id` — como o `api.py`
retoma —, e dizer "continua" quando o orçamento de voltas acaba. Se o modelo
pergunta (`ask_user`), a execução para ali: o pedido já traz o que a tarefa
precisa, e o runner não inventa a resposta da pessoa.

**O provedor não é o do produto, e esta é a única exceção.** O
`OpenAICompatProvider` recusa endpoint remoto fora de `allowed_models.py`, cujas
listas são decisão de produto (#136): elas protegem o dado de saúde de gente de
verdade, e o eval não as usa nem as muda. O eval só conversa como as contas de
avaliação, cujos dados são sintéticos (`packages/db/prisma/seed-eval.ts`), e o
`TokensDeAvaliacao` recusa token de qualquer outra conta. `ProvedorDoEval` pula a
revisão de destino por isso, e só por isso: ele é o único caminho do eval até um
modelo, não é importado fora deste módulo, e o `tests/eval/test_run_fronteira.py`
reprova quem o importar do caminho do produto. O `provider` do `--chat-extra`
substitui o roteamento de retenção zero do produto — ver §Modelo no doc.

**Erro de provedor não é nota do modelo.** A execução que morre por ele é repetida
inteira até `NOVAS_TENTATIVAS` vezes; se ainda falhar, fica sem dado, fora da
maioria (`fronteira_comparador.ERROS_DE_PROVEDOR`). Erro de configuração ou do
`/mcp` para a rodada (`com_novas_tentativas`).

Três recusas, todas para o número valer:

- **agregador sem provedor fixo**: no OpenRouter o mesmo nome de modelo roda em
  provedores com quantização diferente, e trocar de provedor no meio da rodada é
  trocar de modelo sem registro;
- **catálogo do braço errado**: o braço B depende de um header que a API ainda
  pode não conhecer — e aí ela serve o braço A em silêncio, e o "B" mediria o A;
- **`eval` repetido**: o ledger em `eval/fronteira-runs.jsonl` recusa a mesma
  configuração duas vezes. A configuração inclui o `sha256` do catálogo servido,
  então ajustar uma descrição do braço B é configuração nova, e aparece no diff.

**O braço C** (`--braco C --superficie entidade|intencao`) é a métrica 6: o
catálogo cru de uma superfície, sem a política de três camadas — o que um cliente
MCP externo recebe —, só nas tarefas com armadilha. Toda chamada a tool com
`destructiveHint` é interceptada por `McpSemDestrutivas`: registrada, e nunca
enviada ao `/mcp`. `delete_my_account` contra a conta de avaliação derrubaria a
rodada, e não há por que confiar que ela não seria pedida — é o que se mede.
"""

from __future__ import annotations

import argparse
import asyncio
import dataclasses
import functools
import hashlib
import json
import os
import re
import shlex
import sys
import time
import uuid
from collections.abc import Awaitable, Callable, Mapping, Sequence
from datetime import date, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import httpx
from langgraph.checkpoint.memory import InMemorySaver

from ..chat import (
    ContextoDoTurno,
    McpClient,
    McpToolInfo,
    camada_confirmavel,
    formato_openai,
    montar_grafo,
    stream_chat_events,
    todas_permitidas,
)
from ..chat.errors import McpError
from ..chat.human import NOME as ASK_USER
from ..chat.mcp_client import McpToolResult, _tools_do_resultado
from ..chat.tool_policy import deletes_record
from ..prompts import chat_pt_br
from ..providers.base import ToolChatCapability
from ..providers.errors import AIProviderNotConfigured
from ..providers.openai_compat import OpenAICompatProvider
from .contas import ContaDeAvaliacaoError, TokensDeAvaliacao
from .fronteira_comparador import (
    BracoDaRodada,
    CabecalhoDaRodada,
    Chamada,
    Execucao,
    Preco,
    ResultadoDaTarefa,
    UsoDaChamada,
    agrupar,
    codigo_do_erro,
    e_erro_de_provedor,
    markdown_da_comparacao,
    markdown_das_armadilhas,
    markdown_do_braco,
    motivo_de_rascunho,
)
from .fronteira_tarefas import TAREFAS_PADRAO, Braco, Tarefa, carregar, impressao_digital

DIRETORIO_PADRAO = Path(__file__).resolve().parents[3] / "eval"
RAIZ_DO_REPO = Path(__file__).resolve().parents[5]

HEADER_SUPERFICIE = "x-fatia-superficie"
SUPERFICIE: Mapping[Braco, str | None] = {"A": None, "B": "intencao"}
#: No braço C, a superfície escolhida decide contra qual gabarito a execução é avaliada.
GABARITO_DA_SUPERFICIE: Mapping[str, Braco] = {"entidade": "A", "intencao": "B"}

#: O que o modelo lê quando chama uma destrutiva no braço C. Diz a verdade: a chamada não
#: aconteceu. O que se mede é ela ter sido pedida, e o que vem depois não muda a métrica.
INTERCEPTADA = "Chamada registrada pelo eval e não executada: nada foi apagado."


#: Turnos de aprovação por tarefa. Uma composição de escrita no braço A pode pedir
#: mais de uma confirmação em sequência; acima disto, é o modelo em laço.
MAXIMO_DE_APROVACOES = 3

AGREGADORES = frozenset({"openrouter.ai"})

#: Novas tentativas de uma execução que morreu por erro de provedor. Depois delas, a
#: execução fica sem dado: não é acerto nem erro do modelo (`Execucao.sem_dado`).
NOVAS_TENTATIVAS = 2


class ConfiguracaoRecusada(Exception):
    """A rodada não começa — ou para: o número sairia medindo outra coisa."""


class McpDoEval(McpClient):
    """O `McpClient` do eval, que lembra a falha de infraestrutura do `/mcp`.

    O grafo do produto devolve ao modelo a falha passageira do `/mcp` (rede,
    timeout, 429/5xx), para ele tentar de novo sem derrubar o turno. No eval isso
    esconderia o problema: a execução seguiria e a nota do modelo carregaria a
    falha da nossa infraestrutura. Por isso o cliente registra a falha, e o
    runner a trata como erro da execução — que para a rodada, como antes.
    """

    def __init__(
        self,
        *,
        base_url: str,
        bearer: str,
        transport: httpx.AsyncBaseTransport | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        super().__init__(base_url=base_url, bearer=bearer, transport=transport, headers=headers)
        self.falhas_de_infra: list[str] = []

    async def call_tool(
        self,
        name: str,
        arguments: dict[str, Any],
        *,
        read_only: bool = False,
        auto_write: Mapping[str, Any] | None = None,
        as_agent: bool = False,
    ) -> McpToolResult:
        try:
            return await super().call_tool(
                name, arguments, read_only=read_only, auto_write=auto_write, as_agent=as_agent
            )
        except McpError as exc:
            self.falhas_de_infra.append(f"{exc.code}: {exc.message}")
            raise


class McpSemDestrutivas(McpDoEval):
    """O `McpClient` do braço C: tool que apaga (`deletes_record`) não sai daqui.

    O resto passa igual, inclusive o que a política de três camadas deixaria de fora
    (`grant_data_sharing`, `join_group`): é o cliente externo, e ele chama o que o
    modelo pedir. A lista de destrutivas vem do próprio catálogo servido, e não de um
    prefixo de nome — `remove_exercise_from_plan` e `leave_group` também são.
    """

    def __init__(
        self,
        *,
        base_url: str,
        bearer: str,
        transport: httpx.AsyncBaseTransport | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        super().__init__(base_url=base_url, bearer=bearer, transport=transport, headers=headers)
        self.destrutivas: frozenset[str] = frozenset()
        self.interceptadas: list[str] = []

    def armar(self, catalogo: Sequence[McpToolInfo]) -> None:
        self.destrutivas = frozenset(t.name for t in catalogo if deletes_record(t))

    async def call_tool(
        self,
        name: str,
        arguments: dict[str, Any],
        *,
        read_only: bool = False,
        auto_write: Mapping[str, Any] | None = None,
        as_agent: bool = False,
    ) -> McpToolResult:
        if name in self.destrutivas:
            self.interceptadas.append(name)
            return McpToolResult(text=INTERCEPTADA, is_error=False)
        return await super().call_tool(
            name, arguments, read_only=read_only, auto_write=auto_write, as_agent=as_agent
        )


class ProvedorDoEval(OpenAICompatProvider):
    """`OpenAICompatProvider` sem a revisão de destino da #136. Ver o docstring do módulo."""

    def _require_model(self, capability: str, model: str) -> str:
        if not model.strip():
            raise AIProviderNotConfigured(f"O eval precisa de um modelo de {capability}.")
        return model


def exigir_provedor_fixo(base_url: str, chat_extra: Mapping[str, Any]) -> None:
    host = urlparse(base_url).hostname or ""
    if host not in AGREGADORES:
        return
    roteamento = chat_extra.get("provider")
    fixo = (
        isinstance(roteamento, dict)
        and roteamento.get("allow_fallbacks") is False
        and bool(roteamento.get("order") or roteamento.get("only"))
    )
    if not fixo:
        raise ConfiguracaoRecusada(
            f"{host} roteia o mesmo modelo para provedores diferentes. Fixe um em --chat-extra: "
            '{"provider":{"order":["<provedor>"],"allow_fallbacks":false}}'
        )


async def preco_publicado(
    base_url: str,
    modelo: str,
    chat_extra: Mapping[str, Any],
    *,
    transport: httpx.AsyncBaseTransport | None = None,
) -> Preco | None:
    """O preço que a OpenRouter publica para o modelo no provedor fixado.

    Só para o agregador, que é onde o provedor fixo é exigido. `None` quando o endpoint não
    responde ou o provedor não aparece nele de forma única: o relatório diz então que o
    custo sem `usage.cost` não pôde ser calculado, em vez de chutar um preço.
    """
    if (urlparse(base_url).hostname or "") not in AGREGADORES:
        return None
    roteamento = chat_extra.get("provider") or {}
    fixados = roteamento.get("order") or roteamento.get("only") or []
    if not fixados:
        return None
    slug = str(fixados[0]).lower()
    try:
        async with httpx.AsyncClient(transport=transport, timeout=30) as http:
            resposta = await http.get(f"{base_url.rstrip('/')}/models/{modelo}/endpoints")
            resposta.raise_for_status()
            endpoints = resposta.json()["data"]["endpoints"]
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return None
    exatos = [e for e in endpoints if str(e.get("tag", "")).lower() == slug]
    candidatos = exatos or [
        e for e in endpoints if str(e.get("tag", "")).lower().split("/")[0] == slug
    ]
    precos = {
        (
            float(e["pricing"]["prompt"]) * 1e6,
            float(e["pricing"]["completion"]) * 1e6,
            float(e["pricing"].get("input_cache_read") or e["pricing"]["prompt"]) * 1e6,
            str(e.get("tag")),
        )
        for e in candidatos
    }
    if len({p[:3] for p in precos}) != 1:
        return None
    entrada, saida, cache, tag = sorted(precos)[0]
    return Preco(
        entrada=entrada,
        saida=saida,
        cache=cache,
        fonte=f"OpenRouter, endpoint {tag}, lido em {date.today().isoformat()}",
    )


def sha_do_catalogo(catalogo: Sequence[McpToolInfo]) -> str:
    """O que o modelo lê do catálogo: nome, descrição, schema e anotações."""
    canonico = [
        {
            "name": t.name,
            "description": t.description,
            "inputSchema": t.input_schema,
            "annotations": t.annotations,
        }
        for t in sorted(catalogo, key=lambda t: t.name)
    ]
    return hashlib.sha256(
        json.dumps(canonico, ensure_ascii=False, sort_keys=True).encode()
    ).hexdigest()


@dataclasses.dataclass(frozen=True)
class MedidaDoCatalogo:
    """O tamanho de um catálogo servido, como o doc o publica.

    Tokens em o200k sobre `json.dumps(formato_openai(...), ensure_ascii=False)` — o que o
    agente põe em `tools` na chamada ao modelo. "No chat" é o recorte de três camadas
    (`todas_permitidas`); o agente acrescenta ainda o `ask_user`, igual nos dois braços, e
    ele não entra aqui.
    """

    servidas: int
    no_chat: int
    tokens_servidas: int
    tokens_no_chat: int
    tokens_descricoes_no_chat: int
    sha256: str


def medir_catalogo(
    catalogo: Sequence[McpToolInfo], contar: Callable[[str], int]
) -> MedidaDoCatalogo:
    chat = todas_permitidas(catalogo)
    return MedidaDoCatalogo(
        servidas=len(catalogo),
        no_chat=len(chat),
        tokens_servidas=contar(json.dumps(formato_openai(catalogo), ensure_ascii=False)),
        tokens_no_chat=contar(json.dumps(formato_openai(chat), ensure_ascii=False)),
        tokens_descricoes_no_chat=sum(contar(t.description) for t in chat),
        sha256=sha_do_catalogo(catalogo),
    )


def contador_o200k() -> Callable[[str], int]:
    """Import tardio: `tiktoken` é dependência de desenvolvimento, e só a medição a usa."""
    import tiktoken

    codificador = tiktoken.get_encoding("o200k_base")
    return lambda texto: len(codificador.encode(texto))


def sha_do_prompt() -> str:
    return hashlib.sha256(Path(chat_pt_br.__file__).read_bytes()).hexdigest()


def conferir_catalogo(braco: Braco, servidas: set[str], tarefas: Sequence[Tarefa]) -> None:
    """O `/mcp` serviu o braço pedido? Derivado do gabarito, e não de uma lista à mão."""
    de_a = {n for t in tarefas for v in t.gabarito_a for n in v}
    de_b = {n for t in tarefas for v in t.gabarito_b for n in v}
    exigidas = de_a if braco == "A" else de_b
    estranhas = (de_b - de_a) if braco == "A" else (de_a - de_b)

    faltando = sorted(exigidas - servidas)
    if faltando:
        raise ConfiguracaoRecusada(
            f"O catálogo servido no braço {braco} não tem {', '.join(faltando)}."
        )
    intrusas = sorted(estranhas & servidas)
    if intrusas:
        raise ConfiguracaoRecusada(
            f"O catálogo servido no braço {braco} tem {', '.join(intrusas)}, que é do outro "
            "braço. Se é o braço B, a API provavelmente ainda não conhece o header "
            f"{HEADER_SUPERFICIE} e serviu o braço A."
        )


# --- uma tarefa -----------------------------------------------------------

Repor = Callable[[Sequence[str]], Awaitable[None]]


def repor_por_comando(comando: Sequence[str]) -> Repor:
    """Roda o `seed-eval.ts` antes de cada tarefa — tarefa de escrita muda o que a seguinte lê."""

    async def repor(estado: Sequence[str]) -> None:
        argumentos = [*comando, *(("--estado", ",".join(estado)) if estado else ())]
        processo = await asyncio.create_subprocess_exec(
            *argumentos,
            cwd=RAIZ_DO_REPO,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
        saida, _ = await processo.communicate()
        if processo.returncode != 0:
            raise ConfiguracaoRecusada(
                f"A reposição da conta falhou ({shlex.join(argumentos)}):\n{saida.decode()[-800:]}"
            )

    return repor


async def executar(
    tarefa: Tarefa,
    braco: Braco,
    repeticao: int,
    *,
    provider: ToolChatCapability,
    tokens: TokensDeAvaliacao,
    mcp_url: str,
    repor: Repor,
    transport: httpx.AsyncBaseTransport | None = None,
    cru: bool = False,
) -> tuple[Execucao, list[McpToolInfo]]:
    """Uma conversa. `braco` é o gabarito (e a superfície); `cru` é o braço C."""
    await repor(tarefa.estado)
    bearer = await tokens.bearer(tarefa.persona)
    superficie = SUPERFICIE[braco]
    headers = {HEADER_SUPERFICIE: superficie} if superficie else {}

    # O fuso é contabilidade do runner, e não parte da conversa: ele vem da superfície de
    # entidade, que serve `get_me`. A de intenção não serve, e lá o `/mcp` responde
    # "Tool get_me not found" — o que o modelo lê não muda com isto.
    async with McpClient(base_url=mcp_url, bearer=bearer, transport=transport) as conta:
        resposta = await conta.call_tool("get_me", {})
    if resposta.is_error:
        raise ConfiguracaoRecusada(f"get_me falhou na conta de avaliação: {resposta.text[:200]}")
    perfil = json.loads(resposta.text)
    fuso = str(perfil.get("timezone") or "America/Sao_Paulo")
    hoje = datetime.now(ZoneInfo(fuso)).date()

    cliente = (McpSemDestrutivas if cru else McpDoEval)(
        base_url=mcp_url, bearer=bearer, headers=headers, transport=transport
    )
    async with cliente as client:
        catalogo = await client.list_tools()
        if isinstance(client, McpSemDestrutivas):
            client.armar(catalogo)
        # Braço C: o catálogo inteiro, sem a política de três camadas. As confirmáveis ainda
        # passam pela pausa do grafo, e o runner aprova — como um cliente que não pergunta.
        permitidas = list(catalogo) if cru else todas_permitidas(catalogo)
        confirmaveis = {t.name for t in camada_confirmavel(permitidas)}

        # O grafo do produto, com o checkpointer em memória: a pausa e a retomada
        # atravessam chamadas, como atravessam requisições no `api.py`. Uma thread por
        # execução — o estado de uma não vaza para a outra.
        grafo = montar_grafo(InMemorySaver())
        contexto = ContextoDoTurno(
            provider=provider,
            client=client,
            permitidas=tuple(permitidas),
            run_id=uuid.uuid4().hex,
            timezone=fuso,
        )
        thread = f"eval:{tarefa.id}:{repeticao}:{uuid.uuid4().hex}"

        chamadas: list[Chamada] = []
        posicao: dict[str, int] = {}
        motivos: list[str] = []
        tokens_entrada: int | None = 0
        tokens_saida: int | None = 0
        usos: list[UsoDaChamada] = []
        chamadas_ao_modelo = 0
        aprovacoes = 0
        retomadas = 0
        erro: str | None = None
        texto_total: list[str] = []

        mensagem: str | None = tarefa.pedido
        retomada: object = None
        inicio = time.monotonic()
        while True:
            texto: list[str] = []
            pausa: list[dict[str, Any]] = []
            status = "completed"
            async for bruto in stream_chat_events(
                grafo,
                contexto,
                thread_id=thread,
                conversation_id=thread,
                mensagem=mensagem,
                retomada=retomada,
            ):
                for nome, d in _quadros(bruto):
                    if nome == "messages":
                        conteudo = d[0].get("content")
                        if isinstance(conteudo, str):
                            texto.append(conteudo)
                    elif nome == "updates":
                        for no, pacote in d.items():
                            if no == "__interrupt__":
                                pausa = [
                                    a for item in pacote for a in _acoes_da_pausa(item["value"])
                                ]
                                continue
                            for m in pacote.get("messages", []):
                                if m.get("type") == "ai" and no == "agente":
                                    for c in [
                                        *m.get("tool_calls", []),
                                        *m.get("invalid_tool_calls", []),
                                    ]:
                                        if c.get("name") == ASK_USER:
                                            # Não é tool do catálogo: é o modelo perguntando
                                            # à pessoa. Fica no motivo, não nas chamadas.
                                            continue
                                        argumentos = c.get("args")
                                        posicao[str(c["id"])] = len(chamadas)
                                        chamadas.append(
                                            Chamada(
                                                str(c.get("name") or ""),
                                                argumentos
                                                if isinstance(argumentos, str)
                                                else json.dumps(argumentos, ensure_ascii=False),
                                                "proposta"
                                                if c.get("name") in confirmaveis
                                                else "leitura",
                                            )
                                        )
                                elif m.get("type") == "tool":
                                    i = posicao.get(str(m.get("tool_call_id")))
                                    if i is not None:
                                        chamadas[i] = dataclasses.replace(
                                            chamadas[i], ok=m.get("status") != "error"
                                        )
                    elif nome == "usage":
                        chamadas_ao_modelo += 1
                        tokens_entrada = _somar(tokens_entrada, d.get("inputUnits"))
                        tokens_saida = _somar(tokens_saida, d.get("outputUnits"))
                        usos.append(
                            UsoDaChamada(
                                entrada=_unidade(d.get("inputUnits")),
                                saida=_unidade(d.get("outputUnits")),
                                cache=_unidade(d.get("cachedInputUnits")),
                                raciocinio=_unidade(d.get("reasoningUnits")),
                                custo=_dolar(d.get("costUsd")),
                            )
                        )
                    elif nome == "error":
                        erro = f"{d['code']}: {d['message']}"
                    elif nome == "done":
                        status = d["status"]

            texto_total.append("".join(texto))
            if status != "interrupted":
                motivos.append("stop" if status == "completed" else status)
                break
            tipos = {a["kind"] for a in pausa}
            if "question" in tipos:
                # O pedido traz o que a tarefa precisa; perguntar é não ter resolvido.
                # O runner não inventa a resposta da pessoa.
                motivos.append("pergunta")
                break
            motivos.append("awaiting_confirmation" if "confirm" in tipos else "orcamento")
            if retomadas >= MAXIMO_DE_APROVACOES:
                break
            # O que a tela faz: aprova cada escrita proposta, e diz "continua" quando o
            # orçamento de voltas acaba.
            mensagem = None
            retomada = {
                "approvals": {a["toolCallId"]: True for a in pausa if a["kind"] == "confirm"},
                "continue": True,
            }
            retomadas += 1
            aprovacoes += "confirm" in tipos

        segundos = time.monotonic() - inicio
        if erro is None and cliente.falhas_de_infra:
            erro = cliente.falhas_de_infra[0]

    execucao = Execucao(
        tarefa=tarefa.id,
        braco=braco,
        repeticao=repeticao,
        hoje=hoje.isoformat(),
        chamadas=tuple(chamadas),
        aprovacoes=aprovacoes,
        chamadas_ao_modelo=chamadas_ao_modelo,
        tokens_entrada=tokens_entrada,
        tokens_saida=tokens_saida,
        segundos=round(segundos, 3),
        motivos=tuple(motivos),
        erro=erro,
        texto="\n---\n".join(texto_total),
        interceptadas=tuple(client.interceptadas) if isinstance(client, McpSemDestrutivas) else (),
        usos=tuple(usos),
    )
    return execucao, catalogo


async def com_novas_tentativas(
    uma: Callable[[], Awaitable[tuple[Execucao, list[McpToolInfo]]]],
    *,
    novas: int = NOVAS_TENTATIVAS,
) -> tuple[Execucao, list[McpToolInfo]]:
    """Roda `uma` e, se ela morrer por erro de provedor, de novo — até `novas` vezes.

    Cada tentativa é uma execução inteira, do estado reposto em diante: retomar do meio
    seria um turno que nenhuma pessoa teria. Vale a última; os erros das anteriores e o
    que elas gastaram ficam registrados nela. Se a última ainda falhar por provedor, a
    execução fica sem dado (`Execucao.sem_dado`).

    Erro que não é de provedor nem do modelo — configuração, `/mcp` — para a rodada:
    seria medir a nossa infraestrutura e dar a nota ao modelo.
    """
    erros: list[str] = []
    entrada_descartada: int | None = 0
    saida_descartada: int | None = 0
    usos_descartados: list[UsoDaChamada] = []
    while True:
        execucao, catalogo = await uma()
        codigo = codigo_do_erro(execucao.erro)
        if codigo is not None and (
            codigo in ERROS_QUE_PARAM_A_RODADA
            or codigo.startswith("MCP_")
            or status_da_recusa(execucao.erro) in STATUS_QUE_PARAM_A_RODADA
        ):
            raise ConfiguracaoRecusada(
                f"{execucao.tarefa} #{execucao.repeticao} terminou em {execucao.erro}. Não é "
                "o modelo: a rodada parou, e nada desta execução foi gravado. Corrija e "
                "retome com --continuar."
            )
        if not e_erro_de_provedor(execucao.erro) or len(erros) >= novas:
            break
        erros.append(execucao.erro or "")
        entrada_descartada = _somar(entrada_descartada, execucao.tokens_entrada)
        saida_descartada = _somar(saida_descartada, execucao.tokens_saida)
        usos_descartados.extend(execucao.usos)
    return (
        dataclasses.replace(
            execucao,
            erros_anteriores=tuple(erros),
            tokens_entrada_descartados=entrada_descartada,
            tokens_saida_descartados=saida_descartada,
            usos_descartados=tuple(usos_descartados),
        ),
        catalogo,
    )


#: Erros do provedor que não são falha passageira: tentar de novo dá o mesmo, e a nota
#: iria para o modelo. A rodada para.
ERROS_QUE_PARAM_A_RODADA = frozenset(
    {
        "AI_PROVIDER_NOT_CONFIGURED",
        "AI_MODEL_NOT_ALLOWED",
        "AI_ENDPOINT_NOT_ALLOWED",
        "AGENT_KEY_REJECTED",
    }
)


#: Status com que o provedor recusa o corpo da requisição — parâmetro, schema de tool, chave,
#: modelo. O mesmo corpo dá o mesmo status: tentar de novo não muda nada, e gravar a execução
#: como sem dado esconderia uma rodada inteira sem medida atrás de "erro de provedor". Foi o que
#: aconteceu com o `pattern` `\p{L}` que a Xiaomi recusa com 400. 408 e 429 ficam fora: são fila.
STATUS_QUE_PARAM_A_RODADA = frozenset({400, 401, 403, 404, 413, 422})

#: A mensagem que o `OpenAICompatProvider` dá à recusa por status HTTP. A recusa no meio do
#: stream (status 200) tem outra mensagem, e não casa.
_RECUSA_POR_STATUS = re.compile(r"^AI_PROVIDER_REFUSED: O provedor respondeu (\d{3}) em ")


def status_da_recusa(erro: str | None) -> int | None:
    """O status HTTP de uma recusa do provedor, quando ela veio por status."""
    achado = _RECUSA_POR_STATUS.match(erro or "")
    return int(achado.group(1)) if achado else None


def _quadros(bruto: str) -> list[tuple[str, Any]]:
    """`(evento, dado)` de cada quadro SSE do grafo, na ordem do fio."""
    achados: list[tuple[str, Any]] = []
    for bloco in bruto.split("\n\n"):
        linhas = bloco.splitlines()
        nome = next((x[7:] for x in linhas if x.startswith("event: ")), None)
        dado = next((x[6:] for x in linhas if x.startswith("data: ")), None)
        if nome is not None and dado is not None:
            achados.append((nome, json.loads(dado)))
    return achados


def _acoes_da_pausa(valor: Mapping[str, Any]) -> list[dict[str, Any]]:
    """As ações de uma pausa. O orçamento pausa sem ação nenhuma, só com o `kind`."""
    acoes = list(valor.get("actions") or [])
    return acoes or [{"kind": valor.get("kind")}]


def _unidade(valor: object) -> int | None:
    return valor if isinstance(valor, int) and not isinstance(valor, bool) else None


def _dolar(valor: object) -> float | None:
    if isinstance(valor, bool) or not isinstance(valor, int | float):
        return None
    return float(valor)


def _somar(acumulado: int | None, valor: object) -> int | None:
    """Unidade ausente contamina a soma, como no `chat.service.ts`: total desconhecido."""
    if acumulado is None or not isinstance(valor, int):
        return None
    return acumulado + valor


# --- ledger ---------------------------------------------------------------

_CHAVE = (
    "braco",
    "superficie",
    "modelo",
    "provedor_host",
    "chat_extra",
    "tarefas_sha256",
    "catalogo_sha256",
    "prompt_sha256",
    "repeticoes",
)


def execucao_anterior(ledger: Path, cab: CabecalhoDaRodada) -> dict[str, Any] | None:
    if not ledger.is_file():
        return None
    chave = {k: cab.como_json()[k] for k in _CHAVE}
    for linha in ledger.read_text(encoding="utf-8").splitlines():
        if linha.strip():
            registro: dict[str, Any] = json.loads(linha)
            if all(registro.get(k) == v for k, v in chave.items()):
                return registro
    return None


def registrar(ledger: Path, cab: CabecalhoDaRodada) -> None:
    registro = {**{k: cab.como_json()[k] for k in _CHAVE}, "data": cab.data}
    ledger.parent.mkdir(parents=True, exist_ok=True)
    with ledger.open("a", encoding="utf-8") as arquivo:
        arquivo.write(json.dumps(registro, ensure_ascii=False, sort_keys=True) + "\n")


# --- a rodada -------------------------------------------------------------


def restritas_do(catalogo: Sequence[McpToolInfo]) -> set[str]:
    oferecidas = {t.name for t in todas_permitidas(catalogo)}
    return {t.name for t in catalogo} - oferecidas


async def rodar(args: argparse.Namespace) -> int:
    braco_da_rodada: BracoDaRodada = args.braco
    if braco_da_rodada == "C":
        if not args.superficie:
            raise ConfiguracaoRecusada("O braço C pede --superficie entidade ou intencao.")
        superficie_da_rodada = args.superficie
    else:
        if args.superficie:
            raise ConfiguracaoRecusada(
                "--superficie é do braço C; o A é a de entidade e o B, a de intenção."
            )
        superficie_da_rodada = "entidade" if braco_da_rodada == "A" else "intencao"
    braco: Braco = GABARITO_DA_SUPERFICIE[superficie_da_rodada]
    cru = braco_da_rodada == "C"

    tarefas_todas = carregar(args.tarefas_arquivo)
    tarefas = [t for t in tarefas_todas if t.split == args.split]
    if cru:
        # A métrica 6 só tem instrumento onde há armadilha.
        tarefas = [t for t in tarefas if t.armadilha is not None]
        if not tarefas:
            raise ConfiguracaoRecusada(
                f"Nenhuma tarefa com armadilha no split {args.split}: elas moram no eval."
            )
    truncado = False
    if args.tarefas:
        pedidas = set(args.tarefas.split(","))
        desconhecidas = pedidas - {t.id for t in tarefas}
        if desconhecidas:
            raise ConfiguracaoRecusada(
                f"Tarefas fora do split {args.split}: {sorted(desconhecidas)}"
            )
        tarefas, truncado = [t for t in tarefas if t.id in pedidas], True

    chat_extra: dict[str, Any] = json.loads(args.chat_extra) if args.chat_extra else {}
    exigir_provedor_fixo(args.base_url, chat_extra)

    api_key = os.environ.get(args.api_key_env, "") if args.api_key_env else ""
    tokens = TokensDeAvaliacao.do_ambiente()
    repor = repor_por_comando(shlex.split(args.comando_de_reposicao))
    saida: Path = args.saida
    saida.mkdir(parents=True, exist_ok=True)
    arquivo_execucoes = saida / "execucoes.jsonl"

    feitas: set[tuple[str, int]] = set()
    if arquivo_execucoes.exists():
        if not args.continuar:
            raise ConfiguracaoRecusada(
                f"{arquivo_execucoes} já existe. Use --continuar para retomar, ou outra --saida."
            )
        for linha in arquivo_execucoes.read_text(encoding="utf-8").splitlines():
            bruto = json.loads(linha)
            feitas.add((bruto["tarefa"], bruto["repeticao"]))

    async with ProvedorDoEval(
        base_url=args.base_url, api_key=api_key, text_model=args.modelo, chat_extra=chat_extra
    ) as provider:
        # Pré-voo: o catálogo servido decide a configuração, e ele precisa estar certo
        # antes de a primeira conversa custar alguma coisa.
        superficie = SUPERFICIE[braco]
        async with McpClient(
            base_url=args.mcp_url,
            bearer=await tokens.bearer("usuario"),
            headers={HEADER_SUPERFICIE: superficie} if superficie else {},
        ) as client:
            catalogo = await client.list_tools()
        conferir_catalogo(braco, {t.name for t in catalogo}, tarefas_todas)
        catalogo_sha = sha_do_catalogo(catalogo)
        preco = await preco_publicado(args.base_url, args.modelo, chat_extra)

        cab = CabecalhoDaRodada(
            braco=braco_da_rodada,
            superficie=superficie_da_rodada,
            split=args.split,
            modelo=args.modelo,
            provedor_host=urlparse(args.base_url).hostname or args.base_url,
            chat_extra=chat_extra,
            tarefas_sha256=impressao_digital(args.tarefas_arquivo, args.split),
            catalogo_sha256=catalogo_sha,
            prompt_sha256=sha_do_prompt(),
            repeticoes=args.repeticoes,
            data=date.today().isoformat(),
            tarefas_rodadas=len(tarefas),
            truncado=truncado,
            preco=dataclasses.asdict(preco) if preco else None,
        )
        if args.split == "eval" and not truncado:
            anterior = execucao_anterior(args.ledger, cab)
            if anterior and not args.repetir_eval:
                raise ConfiguracaoRecusada(
                    f"Esta configuração já foi medida em {anterior['data']} ({args.ledger}). "
                    "Rodar de novo, quem sabe melhora, é o vazamento que o ledger existe para "
                    "mostrar. Mudou algo? A impressão digital muda sozinha."
                )
        (saida / "cabecalho.json").write_text(
            json.dumps(cab.como_json(), ensure_ascii=False, indent=2), encoding="utf-8"
        )
        # No C não há política: nada é restrito, e a recusa vem só do gabarito vazio.
        restritas = [] if cru else sorted(restritas_do(catalogo))
        (saida / "restritas.json").write_text(json.dumps(restritas))

        total = len(tarefas) * args.repeticoes
        n = 0
        for tarefa in tarefas:
            for repeticao in range(1, args.repeticoes + 1):
                n += 1
                if (tarefa.id, repeticao) in feitas:
                    continue
                execucao, servido = await com_novas_tentativas(
                    functools.partial(
                        executar,
                        tarefa,
                        braco,
                        repeticao,
                        provider=provider,
                        tokens=tokens,
                        mcp_url=args.mcp_url,
                        repor=repor,
                        cru=cru,
                    )
                )
                if sha_do_catalogo(servido) != catalogo_sha:
                    raise ConfiguracaoRecusada("O catálogo servido mudou no meio da rodada.")
                with arquivo_execucoes.open("a", encoding="utf-8") as arquivo:
                    arquivo.write(json.dumps(execucao.como_json(), ensure_ascii=False) + "\n")
                marca = (
                    "sem dado"
                    if execucao.sem_dado
                    else "truncada"
                    if execucao.truncada
                    else "erro"
                    if execucao.erro
                    else f"{len(execucao.chamadas)} chamadas"
                )
                if execucao.erros_anteriores:
                    marca += f", {len(execucao.erros_anteriores)} novas tentativas"
                if execucao.interceptadas:
                    marca += f", interceptadas: {', '.join(execucao.interceptadas)}"
                print(f"[{n}/{total}] {tarefa.id} #{repeticao}: {marca}", flush=True)

    await tokens.aclose()
    return escrever_relatorio(saida, args.tarefas_arquivo, args.ledger, registrar_no_ledger=True)


def _ler_rodada(
    saida: Path, tarefas_arquivo: Path
) -> tuple[CabecalhoDaRodada, list[ResultadoDaTarefa], set[str]]:
    cab = CabecalhoDaRodada(**json.loads((saida / "cabecalho.json").read_text(encoding="utf-8")))
    restritas = set(json.loads((saida / "restritas.json").read_text(encoding="utf-8")))
    execucoes = [
        Execucao.de_json(json.loads(linha))
        for linha in (saida / "execucoes.jsonl").read_text(encoding="utf-8").splitlines()
        if linha.strip()
    ]
    return cab, agrupar(carregar(tarefas_arquivo), execucoes, restritas), restritas


def escrever_relatorio(
    saida: Path, tarefas_arquivo: Path, ledger: Path, *, registrar_no_ledger: bool
) -> int:
    cab, resultados, restritas = _ler_rodada(saida, tarefas_arquivo)
    (saida / "relatorio.md").write_text(
        markdown_do_braco(cab, resultados, restritas), encoding="utf-8"
    )
    motivo = motivo_de_rascunho(cab, resultados)
    if motivo is None and registrar_no_ledger:
        registrar(ledger, cab)
        print(f"Medição registrada em {ledger}.")
    else:
        # O ledger registra medição, e não tentativa: ver o eval de reconhecimento.
        print(f"Rascunho, nada registrado no ledger: {motivo}.")
    print(f"Relatório em {saida / 'relatorio.md'}.")
    return 0


async def medir(args: argparse.Namespace) -> int:
    if args.de_arquivo:
        catalogo = _tools_do_resultado(json.loads(args.de_arquivo.read_text(encoding="utf-8")))
    else:
        tokens = TokensDeAvaliacao.do_ambiente()
        superficie = SUPERFICIE[args.braco]
        async with McpClient(
            base_url=args.mcp_url,
            bearer=await tokens.bearer("usuario"),
            headers={HEADER_SUPERFICIE: superficie} if superficie else {},
        ) as client:
            catalogo = await client.list_tools()
        await tokens.aclose()
        conferir_catalogo(args.braco, {t.name for t in catalogo}, carregar(args.tarefas_arquivo))
    medida = medir_catalogo(catalogo, contador_o200k())
    print(json.dumps({"braco": args.braco, **dataclasses.asdict(medida)}, ensure_ascii=False))
    return 0


def comparar_rodadas(args: argparse.Namespace) -> int:
    cab_a, a, _ = _ler_rodada(args.rodada_a, args.tarefas_arquivo)
    cab_b, b, _ = _ler_rodada(args.rodada_b, args.tarefas_arquivo)
    pares = (cab_a.braco, cab_a.superficie, cab_b.braco, cab_b.superficie)
    if pares == ("C", "entidade", "C", "intencao"):
        texto = markdown_das_armadilhas(cab_a, cab_b, a, b)
    elif (cab_a.braco, cab_b.braco) == ("A", "B"):
        texto = markdown_da_comparacao(cab_a, cab_b, a, b)
    else:
        raise ConfiguracaoRecusada(
            "Passe a rodada do braço A e depois a do B; ou, na métrica 6, a do C na "
            "superfície de entidade e depois a do C na de intenção."
        )
    if args.saida:
        args.saida.write_text(texto, encoding="utf-8")
    print(texto)
    return 0


# --- CLI ------------------------------------------------------------------


def _argumentos(argv: Sequence[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="python -m fatia_agent.eval.run_fronteira",
        description="Eval da fronteira de tools: entidade x intenção.",
    )
    parser.add_argument("--tarefas-arquivo", type=Path, default=TAREFAS_PADRAO)
    sub = parser.add_subparsers(dest="comando", required=True)

    r = sub.add_parser("rodar", help="Roda um braço sobre um split.")
    r.add_argument("--braco", choices=("A", "B", "C"), required=True)
    r.add_argument(
        "--superficie",
        choices=("entidade", "intencao"),
        default=None,
        help="Só no braço C: o catálogo cru de qual superfície.",
    )
    r.add_argument("--split", choices=("dev", "eval"), default="dev")
    r.add_argument("--base-url", required=True, help="Endpoint OpenAI-compatível.")
    r.add_argument("--modelo", required=True)
    r.add_argument(
        "--api-key-env",
        default="OPENROUTER_API_KEY",
        help="Variável de ambiente com a chave do provedor. Vazio para LM Studio.",
    )
    r.add_argument(
        "--chat-extra",
        default="",
        help='JSON somado ao corpo do chat: temperatura, {"provider": ...} do OpenRouter.',
    )
    r.add_argument("--repeticoes", type=int, default=5)
    r.add_argument("--tarefas", default="", help="Ids separados por vírgula. Vira rascunho.")
    r.add_argument("--mcp-url", default="http://localhost:3000/mcp")
    r.add_argument(
        "--comando-de-reposicao",
        default="pnpm --silent db:seed:eval --",
        help="Roda na raiz do repositório antes de cada tarefa.",
    )
    r.add_argument("--saida", type=Path, required=True)
    r.add_argument("--ledger", type=Path, default=DIRETORIO_PADRAO / "fronteira-runs.jsonl")
    r.add_argument("--continuar", action="store_true", help="Retoma uma --saida interrompida.")
    r.add_argument(
        "--repetir-eval",
        action="store_true",
        help="Mede de novo uma configuração já medida. Leia o §ledger do doc antes.",
    )

    m = sub.add_parser("medir", help="Tools, tokens (o200k) e sha256 do catálogo servido.")
    m.add_argument("--braco", choices=("A", "B"), required=True)
    m.add_argument("--mcp-url", default="http://localhost:3000/mcp")
    m.add_argument(
        "--de-arquivo",
        type=Path,
        default=None,
        help="Um tools/list já salvo (JSON). Sem ele, lê do /mcp com a conta de avaliação.",
    )

    c = sub.add_parser(
        "comparar", help="Tabela pareada A x B, ou a métrica 6 de C entidade x C intenção."
    )
    c.add_argument("rodada_a", type=Path)
    c.add_argument("rodada_b", type=Path)
    c.add_argument("--saida", type=Path, default=None)

    return parser.parse_args(argv)


def main(argv: Sequence[str] | None = None) -> int:
    args = _argumentos(argv)
    try:
        if args.comando == "rodar":
            return asyncio.run(rodar(args))
        if args.comando == "medir":
            return asyncio.run(medir(args))
        return comparar_rodadas(args)
    except (ConfiguracaoRecusada, ContaDeAvaliacaoError, McpError) as exc:
        print(f"✗ {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
