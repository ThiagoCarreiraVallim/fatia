import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LOGTO_CODE, passwordCodeEmail } from '../password-code-email';

const infra = resolve(__dirname, '../../../../../infra/logto/email');

describe('passwordCodeEmail (Ex-05, #417)', () => {
  const email = passwordCodeEmail();

  it('usa a variável {{code}} do Logto no preheader, no corpo e no texto puro', () => {
    expect(LOGTO_CODE).toBe('{{code}}');
    // Preheader escondido + o código no corpo.
    expect(email.html.split(LOGTO_CODE)).toHaveLength(3);
    expect(email.html).toMatch(/display:none[^>]*>Seu código: \{\{code\}\}/);
    expect(email.text).toContain('Seu código: {{code}}');
    expect(email.subject).toBe('Seu código para trocar a senha do Fatia');
  });

  it('traz os textos da prancha: validade, "Não pediu?" e o motivo do envio', () => {
    for (const body of [email.html, email.text]) {
      expect(body).toContain('Use no app para trocar a senha. Vale por 10 minutos.');
      expect(body).toContain('Não pediu? Ignore: sua senha continua a mesma.');
      expect(body).toContain('Você recebe este e-mail porque tem conta no Fatia.');
    }
  });

  it('é de tabela e estilo inline, sem link, imagem, script nem CSS externo', () => {
    expect(email.html).toMatch(/^<!doctype html>/);
    expect(email.html).toContain('<table role="presentation"');
    expect(email.html).not.toMatch(/<a\s|href=|<img|<script|<link|<style|src=/i);
    // Nem link de "clique aqui": o código é digitado no app.
    expect(email.html).not.toMatch(/https?:\/\//);
    expect(email.text).not.toMatch(/https?:\/\//);
    expect(email.html).not.toMatch(/clique/i);
  });

  it('os arquivos para colar no Logto são os do gerador', () => {
    expect(readFileSync(resolve(infra, 'forgot-password.html'), 'utf8')).toBe(email.html + '\n');
    expect(readFileSync(resolve(infra, 'forgot-password.txt'), 'utf8')).toBe(email.text + '\n');
  });
});
