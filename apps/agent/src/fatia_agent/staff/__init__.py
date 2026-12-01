"""O assistente da equipe no painel (#411, Pn-36).

Fica fora do grafo do chat do aluno de propósito: a conversa é outra, as tools
são outras (`/api/groups/:groupId/assistant/tools/:name`, nunca o `/mcp` do
aluno) e a escrita não pausa o grafo — a tool de agir só monta um cartão, e
quem executa é o "Confirmar" na tela, direto na API.
"""

from .loop import StaffTurn, StaffTurnResult, run_staff_turn
from .tools import STAFF_TOOLS, StaffToolClient, staff_api_base

__all__ = [
    "STAFF_TOOLS",
    "StaffToolClient",
    "StaffTurn",
    "StaffTurnResult",
    "run_staff_turn",
    "staff_api_base",
]
