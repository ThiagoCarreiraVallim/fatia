import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import PrivacyPage from '../page';

/**
 * A política para o diretório do ChatGPT (#571, checklist A5).
 *
 * A revisão da OpenAI (guidelines §4.1) pede categorias, finalidades, destinatários, prazos de
 * retenção e controles, e rejeita o plugin cuja tool devolve um tipo de dado que a política não
 * cita. Antes, o caminho do conector só falava do Claude, e o prazo era "enquanto a conta existir"
 * mais um link para o GitHub. Os prazos daqui têm de bater com `docs/DATA_RETENTION.md`.
 */

function secao(titulo: string): string {
  const cabecalho = screen.getByRole('heading', { name: titulo, level: 2 });
  const bloco = cabecalho.closest('section');
  if (!bloco) throw new Error(`Seção "${titulo}" não encontrada`);
  return bloco.textContent ?? '';
}

function linksDaSecao(titulo: string): string[] {
  const bloco = screen.getByRole('heading', { name: titulo, level: 2 }).closest('section')!;
  return Array.from(bloco.querySelectorAll('a')).map((a) => a.getAttribute('href') ?? '');
}

describe('/privacy — o conector vale para qualquer app de IA (#571)', () => {
  it('cita o Claude e o ChatGPT, cada um com a política do seu fornecedor', () => {
    render(<PrivacyPage />);
    const ia = secao('Inteligência artificial');

    expect(ia).toMatch(/Claude/);
    expect(ia).toMatch(/ChatGPT/);
    expect(ia).toMatch(/Anthropic/);
    expect(ia).toMatch(/OpenAI/);
    // Vale para qualquer app que fale o protocolo, e não só para os dois nomeados.
    expect(ia).toMatch(/MCP/);

    const links = linksDaSecao('Inteligência artificial');
    expect(links.some((h) => h.startsWith('https://www.anthropic.com/'))).toBe(true);
    expect(links.some((h) => h.startsWith('https://openai.com/'))).toBe(true);
  });

  it('lista o app de IA conectado entre quem recebe dados', () => {
    render(<PrivacyPage />);
    const terceiros = secao('Com quem compartilhamos');

    expect(terceiros).toMatch(/app de IA que você conecta/i);
    expect(terceiros).toMatch(/Anthropic/);
    expect(terceiros).toMatch(/OpenAI/);
  });

  it('não fala mais só do Claude onde vale para qualquer IA', () => {
    render(<PrivacyPage />);

    const direitos = secao('Seus direitos');
    // "Pedindo ao Claude" deixava de fora quem usa o ChatGPT.
    expect(direitos).not.toMatch(/ao Claude|o Claude editam/);
    expect(direitos).toMatch(/pedindo à sua IA/);
    expect(direitos).toMatch(/Desconectar a sua IA[^.]*Claude[^.]*ChatGPT/);
  });
});

describe('/privacy — categorias que as tools do MCP devolvem (#571)', () => {
  // Uma linha por grupo de tools do catálogo (`docs/CHATGPT_TOOL_HINTS.md`).
  const categorias: Array<[string, RegExp]> = [
    ['perfil (get_me)', /data de nascimento[\s\S]*sexo[\s\S]*apelido/i],
    ['alimentação', /refeições, alimentos/i],
    ['treino', /planos, sessões, exercícios/i],
    ['peso e medidas (avaliações)', /avaliações físicas/i],
    ['hábitos', /hábitos que você cria/i],
    ['metas', /metas pessoais/i],
    ['memórias da IA', /memórias/i],
    ['lembretes e avisos', /lembretes/i],
    ['comunidades', /posts, comentários/i],
    ['compartilhamento com profissionais', /trilha de quem leu/i],
    ['apps de IA conectados', /qual app de IA você conectou/i],
  ];

  it.each(categorias)('cobre %s', (_, padrao) => {
    render(<PrivacyPage />);
    expect(secao('Quais dados coletamos')).toMatch(padrao);
  });

  it('diz para que usa os dados, numa seção própria', () => {
    render(<PrivacyPage />);
    const usos = secao('Para que usamos');

    expect(usos).toMatch(/sua IA/);
    expect(usos).toMatch(/equipe/);
    expect(usos).toMatch(/publicidade/);
  });
});

describe('/privacy — prazos de retenção explícitos (#571, DATA_RETENTION.md)', () => {
  const prazos: Array<[string, RegExp]> = [
    ['registros: enquanto a conta existir', /enquanto a conta existir/i],
    ['foto do chat', /fotos do chat[^.]*24 horas/i],
    ['foto da refeição não confirmada', /2 horas/i],
    ['foto de check-in', /30 dias depois do fim do desafio/i],
    ['cópia do Desfazer da IA', /Desfazer[^.]*24 horas/i],
    ['central de avisos', /central de avisos[^.]*90 dias/i],
    ['e-mail do convite', /e-mail de quem foi convidado[^.]*30 dias/i],
    ['link de exportação', /link de exportação[^.]*24 horas/i],
    ['tokens do conector', /90 dias/i],
    ['logs', /logs[^.]*7 dias/i],
    ['backups locais', /backups?[^.]*7 dias/i],
    ['cópia externa', /cópia externa[^.]*30 dias/i],
    ['Langfuse', /Langfuse[^.]*30 dias/i],
  ];

  it.each(prazos)('%s', (_, padrao) => {
    render(<PrivacyPage />);
    expect(secao('Por quanto tempo guardamos')).toMatch(padrao);
  });

  it('a data de atualização é a desta mudança', () => {
    render(<PrivacyPage />);
    expect(screen.getByText(/Última atualização:/)).toHaveTextContent('15 de dezembro de 2026');
  });
});
