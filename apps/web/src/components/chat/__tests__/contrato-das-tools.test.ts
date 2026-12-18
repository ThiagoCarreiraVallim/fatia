import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AGENT_LOCAL_TOOLS, TOOL_NOT_RUN_PREFIX, TOOL_REFUSED_PREFIX } from '@fatia/api-client';
import { NEVER_RAN } from '../historico';
import { NOT_RUN_PREFIX, REFUSED_PREFIX, stepLabel, stepState } from '../partes';

/**
 * Os dois desfechos que o agente escreve em texto e a tela reconhece pelo texto.
 *
 * Mudar a frase lá sem mudar aqui faria a recusa da pessoa aparecer como "não deu
 * certo" — uma falha que não aconteceu. O teste lê o arquivo do agente, porque o
 * PWA não importa Python.
 */
const GRAFO = resolve(__dirname, '../../../../../agent/src/fatia_agent/chat/graph.py');

/** A constante de texto do agente, numa linha só ou em pedaços entre parênteses. */
function constante(nome: string): string {
  const fonte = readFileSync(GRAFO, 'utf8');
  const achada = new RegExp(`^${nome} = (?:"([^"]+)"|\\(((?:\\s*"[^"]*")+)\\s*\\))`, 'm').exec(
    fonte,
  );
  if (!achada) throw new Error(`${nome} não encontrada em graph.py`);
  if (achada[1] !== undefined) return achada[1];
  return [...achada[2]!.matchAll(/"([^"]*)"/g)].map((pedaco) => pedaco[1]).join('');
}

describe('contrato dos desfechos de tool com o agente', () => {
  it('a recusa começa com o que a tela procura', () => {
    expect(constante('RECUSADA').startsWith(REFUSED_PREFIX)).toBe(true);
  });

  it('o Ajustar (#545) e a recusa gravada antes dele viram a mesma linha', () => {
    const falhou = { type: 'incomplete', reason: 'error' };
    for (const texto of [
      constante('RECUSADA'),
      'A pessoa recusou esta alteração na tela. Nada foi gravado.',
    ]) {
      expect(stepState(falhou, true, texto)).toBe('recusada');
    }
    expect(stepLabel('Registrar refeição', 'recusada')).toBe(
      'Registrar refeição · você pediu ajuste',
    );
  });

  it('a não executada começa com o que a tela procura', () => {
    expect(constante('NAO_EXECUTADA').startsWith(NOT_RUN_PREFIX)).toBe(true);
  });

  it('o app (chat-thread do api-client) procura os mesmos começos', () => {
    expect(constante('RECUSADA').startsWith(TOOL_REFUSED_PREFIX)).toBe(true);
    expect(constante('NAO_EXECUTADA').startsWith(TOOL_NOT_RUN_PREFIX)).toBe(true);
  });

  it('o "não executada" que a tela escreve é o mesmo do agente', () => {
    expect(NEVER_RAN).toBe(constante('NAO_EXECUTADA'));
  });
});

describe('ferramentas locais do agente (#384)', () => {
  it('toda ferramenta local do agente tem cartão no api-client', () => {
    const chat = resolve(__dirname, '../../../../../agent/src/fatia_agent/chat');
    const nomes = ['human.py', 'web.py', 'app_only.py'].map(
      (arquivo) =>
        /^(?:NOME|NAME) = "([a-z_]+)"/m.exec(readFileSync(resolve(chat, arquivo), 'utf8'))?.[1],
    );
    expect(nomes.sort()).toEqual(Object.keys(AGENT_LOCAL_TOOLS).sort());
  });
});
