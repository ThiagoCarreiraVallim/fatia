# ADR 052 — Visita à academia é registro da academia

**Status:** Accepted
**Data:** 2026-11-30
**Complementa:** [ADR 014](./014-compartilhamento-b2b-copia-e-vinculo.md) e
[ADR 026](./026-consentimento-ao-entrar-na-comunidade.md) — a regra "a equipe só vê o que o membro liberou"
continua valendo para todo dado de saúde.

## Contexto

O check-in por QR (#390, pranchas Al-S5 e Pn-20) registra que a pessoa esteve na academia: a
recepção mostra um QR que renova a cada 30 s, o membro lê no app e a visita fica gravada
(`GymVisit`: comunidade, pessoa, instante, dia no fuso da comunidade, QR ou à mão).

A nota da Pn-20 diz que a visita aparece na ficha sem depender do compartilhamento. Isso conflita
com a regra de que a equipe só vê o que o membro liberou (ADR 014/026), porque nenhuma das
categorias de `ShareScope` cobre "esteve aqui".

A visita, porém, não é dado de saúde nem um registro que a pessoa faz no próprio diário: é um
fato que acontece dentro da academia, diante da recepção, como a catraca registraria. A academia
precisa dele para a recepção (quem entrou), para o relatório de frequência (#400) e para os
desafios de visitas (`GYM_VISITS`).

## Decisão

1. **A visita é registro da academia, e não dado do membro compartilhado com a equipe.** A
   recepção (`checkin.manage`: dono, admin e recepção) e a equipe veem dia e hora das visitas
   **daquela** comunidade sem depender de `ShareScope`. É uma exceção explícita e só esta.
2. **O que a recepção vê é só nome, foto (se a pessoa mostra a foto à comunidade) e hora.**
   Nunca treino, corpo ou alimentação. "Agora na academia" é uma estimativa agregada (visitas das
   últimas 2 h), sem lista por pessoa.
3. **O membro é avisado na leitura** (Al-S5): "A visita é registro da academia: a equipe vê o dia e
   a hora, mesmo sem você compartilhar dados."
4. **Isolamento continua por comunidade:** a visita de uma academia não aparece em outra; o token
   do QR é assinado com um segredo por comunidade (`GroupCheckinKey`) e leva o id dela.
5. **A visita é da pessoa também:** sai no `export_my_data`, aparece em `list_gym_visits` e morre
   com a conta. Sair da comunidade não apaga as visitas antigas, mas a equipe deixa de ler a
   pessoa (a ficha já some para quem saiu).

## Consequências

### Positivas

- A academia tem o dado de presença sem integrar catraca, e o membro sabe disso no momento.
- A regra de consentimento dos dados de saúde não ganha furo: a exceção é uma categoria nova,
  fechada, com o que a recepção já via ao vivo no balcão.

### Negativas

- Quem não quer que a academia saiba quando foi tem uma só saída: não ler o QR.

### Neutras

- A constância de hábitos (#390), que é dado do membro, segue a regra normal: só com Hábitos
  liberado, com linha em `ProfessionalAccessLog`.

## Alternativas consideradas

- **Pôr a visita sob uma categoria de `ShareScope`:** a recepção não veria quem entrou no balcão,
  e a função do QR (registrar presença) sumiria para quem não liberou. Rejeitada.
- **Não gravar a visita, só validar o QR:** sem histórico não há "9ª no mês", relatório nem
  desafio de visitas. Rejeitada.
