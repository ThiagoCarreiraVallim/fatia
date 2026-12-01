"""As tools do assistente da equipe (Pn-36d) e o cliente que as executa na API.

As definições moram aqui porque é aqui que o modelo as lê. A validação e a
autorização moram na API (`staff-tools.service.ts`): nenhum argumento carrega
usuário, comunidade ou conversa — a comunidade vai na URL, a conversa no corpo,
e os dois vêm do pedido que a API mandou, nunca do modelo.
"""

from typing import Any
from urllib.parse import quote, urlparse

import httpx

from ..settings import AgentSettings, mcp_unavailable_reason

STAFF_TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "list_at_risk",
            "description": (
                "Quem está em risco: sem registro (ou sem treino) há o limite da comunidade ou "
                "mais. Só volta quem compartilha com quem pergunta."
            ),
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "find_members",
            "description": (
                "Acha pessoas que quem pergunta acompanha, pelo nome, e devolve o membershipId de "
                "cada uma. Use antes de propor um envio."
            ),
            "parameters": {
                "type": "object",
                "properties": {"query": {"type": "string", "description": "Parte do nome."}},
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_library_plans",
            "description": "Os planos publicados da biblioteca da comunidade, com o templateId.",
            "parameters": {
                "type": "object",
                "properties": {"query": {"type": "string", "description": "Parte do título."}},
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "list_pending_invites",
            "description": "Convites por e-mail sem aceite há 2 dias ou mais.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "propose_send_plan",
            "description": (
                "Monta o cartão 'Enviar plano' para uma ou várias pessoas. NÃO envia nada: quem "
                "envia é a pessoa, no botão Confirmar. O plano entra como flexível, junto ao "
                "atual, e começa quando cada um aceitar."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "templateId": {"type": "string"},
                    "membershipIds": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["templateId", "membershipIds"],
            },
        },
    },
]

NOMES = frozenset(t["function"]["name"] for t in STAFF_TOOLS)

# Campos que nunca seguem do modelo para a API, mesmo que a API já os ignore:
# duas camadas para a regra que mais importa.
CAMPOS_PROIBIDOS = frozenset(
    {"userId", "user_id", "groupId", "group_id", "conversationId", "conversation_id"}
)


def staff_api_base(settings: AgentSettings) -> str | None:
    """A origem da API, tirada da `MCP_BASE_URL`: mesmo host e mesma regra de TLS.

    Sem env nova: o Bearer do usuário vai para o mesmo lugar a que o `/mcp` já
    vai, e o que `mcp_unavailable_reason` recusa vale aqui também.
    """
    if mcp_unavailable_reason(settings) is not None:
        return None
    url = urlparse(settings.mcp_base_url.strip())
    return f"{url.scheme}://{url.netloc}/api"


class StaffToolClient:
    """Chama uma tool na API com o Bearer de quem pergunta."""

    def __init__(
        self,
        *,
        base_url: str,
        bearer: str,
        group_id: str,
        conversation_id: str,
        timeout_s: float,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._base = base_url.rstrip("/")
        self._group = quote(group_id, safe="")
        self._conversation = conversation_id
        self._http = httpx.AsyncClient(
            timeout=timeout_s,
            transport=transport,
            headers={"Authorization": f"Bearer {bearer}"},
        )

    async def aclose(self) -> None:
        await self._http.aclose()

    async def call(self, name: str, arguments: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
        """`(ok, corpo)`. Erro da API volta como texto para o modelo, sem derrubar o turno."""
        if name not in NOMES:
            return False, {"error": f"Ferramenta desconhecida: {name}"}
        limpos = {k: v for k, v in arguments.items() if k not in CAMPOS_PROIBIDOS}
        resposta = await self._http.post(
            f"{self._base}/groups/{self._group}/assistant/tools/{quote(name, safe='')}",
            json={"conversationId": self._conversation, "arguments": limpos},
        )
        try:
            corpo = resposta.json()
        except ValueError:
            corpo = {}
        if resposta.status_code >= 400:
            mensagem = corpo.get("message") if isinstance(corpo, dict) else None
            if isinstance(mensagem, list):
                mensagem = "; ".join(str(m) for m in mensagem)
            return False, {"error": str(mensagem or f"HTTP {resposta.status_code}")}
        return True, corpo if isinstance(corpo, dict) else {}
