import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../common/prisma.service';
import { EmailService } from '../notifications/email.service';

/** As faixas de alunos ativos da prancha Site-Academias. */
export const STUDENT_RANGES = ['ate-150', '150-500', '500-1500', 'mais-1500'] as const;
export type StudentRange = (typeof STUDENT_RANGES)[number];

const RANGE_LABEL: Record<string, string> = {
  'ate-150': 'até 150',
  '150-500': '150 a 500',
  '500-1500': '500 a 1.500',
  'mais-1500': 'mais de 1.500',
};

export interface DemoRequestInput {
  name: string;
  whatsapp: string;
  gym: string;
  city: string;
  studentRange: string;
}

/**
 * Pedido de demonstração do site (#415, /academias).
 *
 * Grava o pedido e avisa a equipe por e-mail (`DEMO_REQUEST_EMAIL_TO`) e o CRM por webhook
 * (`DEMO_REQUEST_WEBHOOK_URL`, só https). Os dois avisos são opcionais e nunca derrubam o pedido:
 * se falham, ficam no log e o pedido continua no banco. Os dados servem só para o contato sobre a
 * demonstração (o texto do formulário diz isso).
 */
@Injectable()
export class DemoRequestsService {
  private readonly logger = new Logger(DemoRequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  async create(input: DemoRequestInput): Promise<{ id: string }> {
    const row = await this.prisma.demoRequest.create({ data: { ...input, consentAt: new Date() } });
    await Promise.all([
      this.notifyTeam(row.id, input),
      this.sendWebhook(row.id, input, row.createdAt),
    ]);
    return { id: row.id };
  }

  private async notifyTeam(id: string, i: DemoRequestInput): Promise<void> {
    const to = this.config.get<string>('DEMO_REQUEST_EMAIL_TO');
    if (!to) return;
    const lines = [
      `Nome: ${i.name}`,
      `WhatsApp: ${i.whatsapp}`,
      `Academia: ${i.gym}`,
      `Cidade: ${i.city}`,
      `Alunos ativos: ${RANGE_LABEL[i.studentRange] ?? i.studentRange} (${i.studentRange})`,
      `Pedido: ${id}`,
    ];
    const text = `Novo pedido de demonstração pelo site.\n\n${lines.join('\n')}\n`;
    const html = `<p>Novo pedido de demonstração pelo site.</p><ul>${lines
      .map((l) => `<li>${escapeHtml(l)}</li>`)
      .join('')}</ul>`;
    const sent = await this.email.send({
      to,
      subject: `Demonstração: ${i.gym} (${i.city})`,
      text,
      html,
    });
    if (!sent) this.logger.warn(`Pedido de demonstração ${id} gravado sem o e-mail da equipe`);
  }

  private async sendWebhook(
    id: string,
    i: DemoRequestInput,
    createdAt: Date | undefined,
  ): Promise<void> {
    const url = this.config.get<string>('DEMO_REQUEST_WEBHOOK_URL');
    if (!url) return;
    if (!url.startsWith('https://')) {
      this.logger.warn('DEMO_REQUEST_WEBHOOK_URL precisa ser https; o webhook não foi chamado');
      return;
    }
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id,
          ...i,
          createdAt: (createdAt ?? new Date()).toISOString(),
          source: 'site',
        }),
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok)
        this.logger.warn(`Webhook do pedido de demonstração ${id} respondeu ${res.status}`);
    } catch (err) {
      this.logger.warn(`Webhook do pedido de demonstração ${id} falhou: ${(err as Error).message}`);
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
