import type { AddressInfo } from 'node:net';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { DemoRequestsController } from '../demo-requests.controller';
import { DemoRequestsService } from '../demo-requests.service';

/**
 * A porta pública do formulário de demonstração (#415). O site manda o `FormData` do kit da taste
 * skill (multipart). Sem login: o teto por IP, o campo-isca e a validação são a defesa.
 */
describe('POST /api/public/demo-requests (HTTP)', () => {
  let app: INestApplication;
  let url: string;
  const create = jest.fn().mockResolvedValue({ id: 'req-1' });

  beforeEach(async () => {
    create.mockClear();
    const modulo = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }])],
      controllers: [DemoRequestsController],
      providers: [{ provide: DemoRequestsService, useValue: { create } }],
    }).compile();
    app = modulo.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0, '127.0.0.1');
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/public/demo-requests`;
  });

  afterEach(async () => {
    await app.close();
  });

  const form = (fields: Record<string, string>, ip = '203.0.113.7') => {
    const body = new FormData();
    for (const [k, v] of Object.entries(fields)) body.append(k, v);
    return fetch(url, { method: 'POST', body, headers: { 'x-forwarded-for': ip } });
  };
  const OK = {
    name: '  Marina Costa ',
    whatsapp: '(11) 90000-0000',
    gym: 'Academia do Bairro',
    city: 'Campinas',
    studentRange: '100-300',
    consent: 'on',
  };

  it('aceita o FormData do site e grava o pedido sem espaços sobrando', async () => {
    const r = await form(OK);
    expect(r.status).toBe(201);
    expect(create).toHaveBeenCalledWith({
      name: 'Marina Costa',
      whatsapp: '(11) 90000-0000',
      gym: 'Academia do Bairro',
      city: 'Campinas',
      studentRange: '100-300',
    });
  });

  it('recusa campo faltando, faixa fora da lista e WhatsApp sem número', async () => {
    const semNome: Record<string, string> = { ...OK };
    delete semNome.name;
    expect((await form(semNome)).status).toBe(400);
    expect((await form({ ...OK, studentRange: '5' })).status).toBe(400);
    expect((await form({ ...OK, whatsapp: 'me chama' })).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('sem o aceite do contato, não grava', async () => {
    const semAceite: Record<string, string> = { ...OK };
    delete semAceite.consent;
    expect((await form(semAceite)).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('o campo-isca preenchido responde como sucesso e não grava nada', async () => {
    const r = await form({ ...OK, website: 'http://spam.test' });
    expect(r.status).toBe(201);
    expect(create).not.toHaveBeenCalled();
  });

  it('cinco pedidos por hora por IP; outro IP segue', async () => {
    for (let i = 0; i < 5; i++) expect((await form(OK, '198.51.100.1')).status).toBe(201);
    expect((await form(OK, '198.51.100.1')).status).toBe(429);
    expect((await form(OK, '198.51.100.2')).status).toBe(201);
  });
});
