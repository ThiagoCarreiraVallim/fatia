"""Prompts editáveis no Langfuse Prompt Management, com o código como reserva (#546, ADR 055).

## O chat nunca espera o Langfuse

`resolve_prompt` não faz rede. Devolve o que está no cache deste processo; sem
cache (o processo acabou de subir) ou com ele vencido, devolve o que tem — o
texto do código, na primeira vez — e dispara a busca numa thread. Langfuse fora
do ar, prompt inexistente, rótulo inexistente: o texto do código, sem erro.

## O código vence uma versão velha

Uma correção de prompt feita no código (um defeito de confirmação, por exemplo)
não pode ser desfeita em produção por uma versão guardada no Langfuse antes
dela. Por isso cada versão leva no `config` o `code_sha` do texto do código sobre
o qual foi feita, e **só vale se ele for o do código atual**. Mudou o código: as
versões antigas deixam de valer até alguém rodar o `sync` (que sobe o texto novo)
e, se quiser, editar por cima dele lá.

    uv run python -m fatia_agent.prompt_registry sync

## O `code_sha` não é assinatura

Ele impede versão **velha**, não versão **adulterada**: é o sha256 do texto
público do repositório, e a `LANGFUSE_SECRET_KEY` que mora no env do agente basta
para criar uma versão `production` com ele. Por isso há teto: versão maior que
`MAX_GROWTH` vezes o texto do código (ou que `MAX_PROMPT_CHARS`) não vale — um
prompt gigante estouraria o contexto de todo turno. O resto da mitigação está na
ADR 055 (rotação da chave, conferência no painel).

## Quais prompts

Os fixos: o sistema do chat (sem a data, a persona e a memória, que são do
turno), o título, a pergunta da busca na web, a foto do prato e a foto do
rótulo. O que é montado por turno continua no código.
"""

from __future__ import annotations

import hashlib
import logging
import sys
import threading
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from .settings import AgentSettings
from .tracing import get_langfuse

if TYPE_CHECKING:
    from langfuse import Langfuse

logger = logging.getLogger(__name__)


def _chat_system() -> str:
    from .prompts.chat_pt_br import SISTEMA

    return SISTEMA


def _chat_title() -> str:
    from .chat.titulo import SISTEMA

    return SISTEMA


def _web_search_query() -> str:
    from .chat.web import QUERY_SYSTEM

    return QUERY_SYSTEM


def _recognize_meal() -> str:
    from .recognition.recognize_meal import PROMPT

    return PROMPT


def _read_label() -> str:
    from .recognition.read_label import PROMPT

    return PROMPT


# Nome no Langfuse → o texto do código. Função, e não o texto: o import é tardio
# (evita ciclo) e o texto é sempre o do código que está rodando.
PROMPTS: dict[str, Callable[[], str]] = {
    "fatia-chat-system": _chat_system,
    "fatia-chat-title": _chat_title,
    "fatia-web-search-query": _web_search_query,
    "fatia-recognize-meal": _recognize_meal,
    "fatia-read-label": _read_label,
}


@dataclass(frozen=True)
class PromptRef:
    """O prompt que vale agora: o texto e, quando veio do Langfuse, a versão dele."""

    name: str
    text: str
    version: int | None = None
    # O `PromptClient` do SDK, para a geração apontar a versão. `None` = texto do código.
    client: Any = None


@dataclass
class _Entry:
    prompt: Any
    fetched_at: float


_cache: dict[tuple[str, str], _Entry] = {}
_in_flight: dict[tuple[str, str], threading.Thread] = {}
_lock = threading.Lock()


def code_sha(text: str) -> str:
    """O hash que amarra uma versão do Langfuse ao texto do código sobre o qual foi feita."""
    return hashlib.sha256(text.encode()).hexdigest()[:16]


# Teto da versão do Langfuse: até o dobro do texto do código, e nunca mais que isto.
MAX_GROWTH = 2
MAX_PROMPT_CHARS = 120_000


def _matches(prompt: Any, code: str) -> bool:  # noqa: ANN401
    texto = getattr(prompt, "prompt", None)
    config = getattr(prompt, "config", None) or {}
    if not isinstance(texto, str) or not texto.strip():
        return False
    if len(texto) > min(MAX_GROWTH * len(code), MAX_PROMPT_CHARS):
        logger.warning(
            "Prompt do Langfuse com %d caracteres (código: %d) passa do teto; fica o código.",
            len(texto),
            len(code),
        )
        return False
    return isinstance(config, dict) and config.get("code_sha") == code_sha(code)


def resolve_prompt(settings: AgentSettings, name: str) -> PromptRef:
    """O prompt `name` para esta chamada. **Nunca faz rede e nunca levanta.**"""
    code = PROMPTS[name]()
    client = get_langfuse(settings) if settings.langfuse_prompts_enabled else None
    if client is None:
        return PromptRef(name=name, text=code)
    label = settings.langfuse_prompt_label.strip() or "production"
    chave = (name, label)
    with _lock:
        entrada = _cache.get(chave)
    vencida = (
        entrada is None
        or time.monotonic() - entrada.fetched_at > settings.langfuse_prompt_cache_ttl_s
    )
    if vencida:
        _refresh_in_background(client, name, label)
    if entrada is not None and entrada.prompt is not None and _matches(entrada.prompt, code):
        prompt = entrada.prompt
        return PromptRef(
            name=name, text=prompt.prompt, version=getattr(prompt, "version", None), client=prompt
        )
    return PromptRef(name=name, text=code)


def warm_up(settings: AgentSettings) -> None:
    """Dispara a busca de todos os prompts. No `lifespan`: o primeiro turno já acha cache."""
    for nome in PROMPTS:
        try:
            resolve_prompt(settings, nome)
        except Exception:
            logger.warning("Prompt %s não aqueceu.", nome, exc_info=True)


def _refresh_in_background(client: Langfuse, name: str, label: str) -> None:
    """Dispara a busca. Sem thread (processo sem memória), desiste: fica o código."""
    chave = (name, label)
    with _lock:
        if chave in _in_flight:
            return
        thread = threading.Thread(
            target=_fetch, args=(client, name, label), name=f"langfuse-prompt-{name}", daemon=True
        )
        _in_flight[chave] = thread
    try:
        thread.start()
    except Exception:
        # Sem liberar a chave, este prompt nunca mais seria buscado.
        with _lock:
            _in_flight.pop(chave, None)
        logger.warning("Busca do prompt %s não começou; fica o código.", name, exc_info=True)


def _fetch(client: Langfuse, name: str, label: str) -> None:
    chave = (name, label)
    prompt: Any = None
    try:
        prompt = client.get_prompt(
            name,
            label=label,
            type="text",
            cache_ttl_seconds=0,
            max_retries=1,
            fetch_timeout_seconds=5,
        )
    except Exception as exc:
        # Prompt que ainda não existe lá é o caso comum antes do primeiro `sync`.
        logger.info("Prompt %s (%s) fica no código: %s", name, label, type(exc).__name__)
    finally:
        with _lock:
            _cache[chave] = _Entry(prompt=prompt, fetched_at=time.monotonic())
            _in_flight.pop(chave, None)


def wait_for_refresh(timeout: float) -> None:
    """Espera as buscas em andamento. Para os testes e para o `sync`."""
    limite = time.monotonic() + timeout
    while True:
        with _lock:
            threads = list(_in_flight.values())
        if not threads:
            return
        restante = limite - time.monotonic()
        if restante <= 0:
            return
        threads[0].join(restante)


def clear_cache() -> None:
    wait_for_refresh(2)
    with _lock:
        _cache.clear()


def sync_prompts(
    client: Langfuse, *, label: str = "production", names: Sequence[str] | None = None
) -> list[str]:
    """Sobe ao Langfuse o texto do código dos prompts cujo `code_sha` mudou.

    O que tem o `code_sha` do código atual fica: é uma edição feita lá em cima
    deste código, e o `sync` não a apaga. Devolve os nomes que ganharam versão.
    """
    criados: list[str] = []
    for nome in names or list(PROMPTS):
        code = PROMPTS[nome]()
        try:
            atual: Any = client.get_prompt(
                nome,
                label=label,
                type="text",
                cache_ttl_seconds=0,
                max_retries=1,
                fetch_timeout_seconds=10,
            )
        except Exception:
            atual = None
        config = getattr(atual, "config", None) or {}
        if (
            atual is not None
            and isinstance(config, dict)
            and config.get("code_sha") == code_sha(code)
        ):
            continue
        client.create_prompt(
            name=nome,
            prompt=code,
            labels=[label],
            type="text",
            config={"code_sha": code_sha(code)},
            commit_message="Texto do código (fatia_agent.prompt_registry sync)",
        )
        criados.append(nome)
    return criados


def main(argv: Sequence[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)
    if args[:1] != ["sync"]:
        print("uso: python -m fatia_agent.prompt_registry sync [--label production]")
        return 2
    settings = AgentSettings()
    label = args[args.index("--label") + 1] if "--label" in args else settings.langfuse_prompt_label
    client = get_langfuse(settings)
    if client is None:
        print("erro: sem LANGFUSE_PUBLIC_KEY e LANGFUSE_SECRET_KEY, não há para onde subir.")
        return 2
    criados = sync_prompts(client, label=label)
    client.flush()
    print(f"{len(criados)} prompt(s) com versão nova: {', '.join(criados) or '—'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())


__all__ = [
    "MAX_GROWTH",
    "MAX_PROMPT_CHARS",
    "PROMPTS",
    "PromptRef",
    "clear_cache",
    "code_sha",
    "resolve_prompt",
    "sync_prompts",
    "wait_for_refresh",
    "warm_up",
]
