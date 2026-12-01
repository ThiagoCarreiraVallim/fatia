import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../../common/prisma.service';
import type { EmailService } from '../../notifications/email.service';
import { DemoRequestsService } from '../demo-requests.service';

/**
 * O pedido de demonstração do site (#415): grava, avisa a equipe por e-mail e manda ao CRM pelo
 * webhook. O e-mail e o webhook são avisos: se falham, o pedido continua gravado e a pessoa vê a
 * confirmação (a equipe acha o pedido no banco).
 */
const INPUT = {
  name: 'Marina Costa',
  whatsapp: '(11) 90000-0000',
  gym: 'Academia do Bairro',
  city: 'Campinas',
  studentRange: '150-500' as const,
};

function build(env: Record<string, string | undefined>, opts: { emailOk?: boolean } = {}) {
  const create = jest
    .fn()
    .mockImplementation(({ data }) => Promise.resolve({ id: 'req-1', ...data }));
  const send = jest.fn().mockResolvedValue(opts.emailOk ?? true);
  const service = new DemoRequestsService(
    { demoRequest: { create } } as unknown as PrismaService,
    { send } as unknown as EmailService,
    { get: (k: string) => env[k] } as unknown as ConfigService,
  );
  return { service, create, send };
}

describe('DemoRequestsService', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('grava o pedido com a hora do consentimento', async () => {
    const { service, create } = build({});
    await service.create(INPUT);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({ ...INPUT, consentAt: expect.any(Date) }),
    });
  });

  it('avisa a equipe por e-mail com os cinco campos', async () => {
    const { service, send } = build({ DEMO_REQUEST_EMAIL_TO: 'equipe@fatia.test' });
    await service.create(INPUT);
    expect(send).toHaveBeenCalledTimes(1);
    const msg = send.mock.calls[0][0];
    expect(msg.to).toBe('equipe@fatia.test');
    for (const v of Object.values(INPUT)) expect(msg.text).toContain(v);
  });

  it('sem endereço da equipe, não manda e-mail', async () => {
    const { service, send } = build({});
    await service.create(INPUT);
    expect(send).not.toHaveBeenCalled();
  });

  it('manda o pedido ao CRM pelo webhook, em JSON', async () => {
    const { service } = build({ DEMO_REQUEST_WEBHOOK_URL: 'https://crm.fatia.test/hook' });
    await service.create(INPUT);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://crm.fatia.test/hook');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toMatchObject({ id: 'req-1', ...INPUT });
  });

  it('o webhook só vai para https', async () => {
    const { service } = build({ DEMO_REQUEST_WEBHOOK_URL: 'http://crm.fatia.test/hook' });
    await service.create(INPUT);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('webhook e e-mail que falham não derrubam o pedido gravado', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    const { service, create } = build(
      {
        DEMO_REQUEST_EMAIL_TO: 'equipe@fatia.test',
        DEMO_REQUEST_WEBHOOK_URL: 'https://crm.fatia.test/hook',
      },
      { emailOk: false },
    );
    await expect(service.create(INPUT)).resolves.toEqual({ id: 'req-1' });
    expect(create).toHaveBeenCalled();
  });
});
