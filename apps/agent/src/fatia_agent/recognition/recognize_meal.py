"""Foto de refeição → alimentos candidatos (#139).

**Sem LangGraph, e isto é decisão.** A ADR 015 escolheu LangGraph para o agente,
e o plano da #139 previa um grafo de três passos: visão → `search_food` pelo MCP
→ casamento com a TACO. Os dois últimos passos saíram daqui: quem casa com o
catálogo é o `apps/api`, que já tem o Postgres, o `FoodService` e o mesmo
ranqueamento (`common/search-text.ts`) que a busca digitada usa — ver o corpo da
PR. O que sobra é uma chamada e uma validação, em linha reta. Um grafo de um nó
só seria a dependência e a cerimônia sem o benefício, e o LangGraph entra quando
houver ramificação de verdade (#141).

**A imagem não é escrita em lugar nenhum.** Ela chega em memória, vira data URI
dentro do provedor e some com o fim da requisição. Sem arquivo temporário, sem
log do conteúdo, sem cache — ADR 004.
"""

from dataclasses import dataclass

from ..prompts.recognize_meal_pt_br import INSTRUCAO, SISTEMA
from ..providers.base import Usage, VisionCapability
from ..schemas.recognized_meal import RecognizedMeal, parse_recognized_meal

# Formatos que um aparelho produz e que os provedores de visão aceitam. HEIC
# fica de fora: o iPhone tira em HEIC por padrão, mas os endpoints
# OpenAI-compatíveis não o aceitam, então a conversão é do lado do app — falhar
# aqui com a lista explícita é melhor que mandar bytes que o provedor recusa com
# um 400 sem explicação.
MEDIA_TYPES_ACEITOS = frozenset({"image/jpeg", "image/png", "image/webp"})

# O prompt exatamente como ele sai daqui — em uma constante porque o benchmark
# (#138) grava o `sha256` dele no relatório. Um número medido com o prompt de
# ontem, publicado como se fosse o de hoje, é a forma mais silenciosa de um
# benchmark mentir; se a impressão digital fosse remontada lá, ela deixaria de
# corresponder ao que o modelo recebeu no primeiro ajuste feito aqui.
PROMPT = f"{SISTEMA}\n\n{INSTRUCAO}"


@dataclass(frozen=True)
class MeasuredMeal:
    """O que a foto rendeu e o que a chamada custou.

    O `usage` sai mesmo quando `meal.items` vem vazio: a foto de um gato custa
    a mesma inferência que a de um prato.
    """

    meal: RecognizedMeal
    usage: Usage | None


async def recognize_meal(
    provider: VisionCapability,
    image: bytes,
    *,
    media_type: str = "image/jpeg",
    prompt: str | None = None,
) -> MeasuredMeal:
    """Descreve a foto pela capacidade de visão e valida a saída.

    O prompt de sistema e a instrução são passados como um bloco de texto só:
    parte dos endpoints OpenAI-compatíveis ignora `system` quando a mensagem do
    usuário é multimodal, e um prompt de sistema silenciosamente descartado é
    como se perde o "responda apenas JSON" sem nenhum sintoma.
    """
    resposta = await provider.describe(
        image,
        prompt=prompt or PROMPT,
        media_type=media_type,
    )
    return MeasuredMeal(meal=parse_recognized_meal(resposta.text), usage=resposta.usage)
