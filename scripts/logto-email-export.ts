/**
 * Grava em `infra/logto/email/` o modelo do e-mail de código de senha (#417),
 * para colar no console do Logto. Uso: `pnpm logto:email`.
 * O teste `password-code-email.spec.ts` falha se os arquivos ficarem velhos.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { passwordCodeEmail } from '../apps/api/src/notifications/password-code-email';

const dir = resolve(import.meta.dirname, '..', 'infra', 'logto', 'email');
mkdirSync(dir, { recursive: true });
const { subject, html, text } = passwordCodeEmail();
writeFileSync(resolve(dir, 'forgot-password.html'), html + '\n');
writeFileSync(resolve(dir, 'forgot-password.txt'), text + '\n');
console.log(`Assunto: ${subject}\nGravado em ${dir}`);
