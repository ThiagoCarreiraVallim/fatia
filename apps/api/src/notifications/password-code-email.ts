/**
 * E-mail com o código para trocar a senha (prancha Ex-05, #417).
 *
 * Quem envia é o Logto, não a API (ADR 050): o código nasce e é conferido lá
 * (6 dígitos, 10 minutos, uso único, novo código invalida o anterior). Este
 * arquivo só desenha o modelo, que o `scripts/logto-bootstrap.ts` grava no
 * conector SMTP e que fica em `infra/logto/email/` para colar no console do
 * Logto (docs/LOCAL_AUTH.md). O Logto troca `{{code}}` pelo código inteiro:
 * por isso ele sai com espaçamento entre os dígitos, e não em dois grupos.
 *
 * Sem link nenhum (o código é digitado no app), sem imagem remota e sem pixel:
 * a marca é desenhada na própria tabela.
 */
export const LOGTO_CODE = '{{code}}';

const SUBJECT = 'Seu código para trocar a senha do Fatia';
const LEAD = 'Use no app para trocar a senha. Vale por 10 minutos.';
const IGNORE = 'Não pediu? Ignore: sua senha continua a mesma.';
const FOOTER = 'Você recebe este e-mail porque tem conta no Fatia.';

const DISPLAY = "Sora,'Segoe UI',Arial,sans-serif";
const BODY = "Manrope,'Segoe UI',Arial,sans-serif";

export function passwordCodeEmail(): { subject: string; html: string; text: string } {
  const text = [
    `Seu código: ${LOGTO_CODE}`,
    '',
    LEAD,
    '',
    IGNORE,
    '',
    '--',
    `Fatia · fat.ia.br · ${FOOTER}`,
  ].join('\n');

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${SUBJECT}</title>
</head>
<body style="margin:0;padding:0;background:#e9e9e6;color:#1b1b1b;font-family:${BODY}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">Seu código: ${LOGTO_CODE}. ${LEAD}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#e9e9e6">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;background:#ffffff;border-radius:16px">
<tr><td style="padding:24px 32px;border-bottom:1px solid #eeeeee">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="32" height="32" align="center" valign="middle" style="width:32px;height:32px;border-radius:9px;background:#131313;color:#2ce500;font-family:${DISPLAY};font-size:18px;font-weight:800;line-height:32px">F</td>
<td style="padding-left:10px;font-family:${BODY};font-size:17px;font-weight:800;color:#1b1b1b">Fatia</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px 32px 0;font-family:${DISPLAY};font-size:26px;line-height:1.2;font-weight:700;color:#1b1b1b">Seu código</td></tr>
<tr><td style="padding:14px 32px 0">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:#f4f4f1;border-radius:12px;padding:14px 22px;font-family:${DISPLAY};font-size:40px;line-height:1.2;font-weight:700;letter-spacing:.3em;color:#1b1b1b">${LOGTO_CODE}</td>
</tr></table>
</td></tr>
<tr><td style="padding:14px 32px 0;font-family:${BODY};font-size:16px;line-height:1.5;color:#444444">${LEAD}</td></tr>
<tr><td style="padding:14px 32px 32px;font-family:${BODY};font-size:13px;line-height:1.5;color:#666666">${IGNORE}</td></tr>
<tr><td style="padding:18px 32px;border-top:1px solid #eeeeee;font-family:${BODY};font-size:12px;line-height:1.5;color:#666666">Fatia · fat.ia.br · ${FOOTER}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject: SUBJECT, html, text };
}
