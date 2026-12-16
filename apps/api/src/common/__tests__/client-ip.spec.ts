import { createHmac } from 'node:crypto';
import type { Request } from 'express';
import { CLIENT_IP_HEADER, CLIENT_IP_SIG_HEADER, clientIp } from '../client-ip-throttler.guard';

/**
 * O SSR da web chama a API pelo IP do servidor dela: sem o IP do visitante,
 * todos dividiam um teto só (revisão #508). A web assina o IP com o segredo
 * comum; só a assinatura válida e recente troca o IP do teto.
 */
describe('clientIp (#416, revisão #508)', () => {
  const SECRET = 'segredo-de-teste-1234567890';
  const now = 1_800_000_000_000;
  const sign = (ip: string, ts: number, secret = SECRET) =>
    `${ts}.${createHmac('sha256', secret).update(`${ip}|${ts}`).digest('base64url')}`;
  const req = (headers: Record<string, string>) =>
    ({
      headers: { 'x-forwarded-for': '10.0.0.2', ...headers },
      ip: '10.0.0.2',
    }) as unknown as Request;

  it('sem assinatura vale o último salto do X-Forwarded-For', () => {
    expect(clientIp(req({ [CLIENT_IP_HEADER]: '203.0.113.9' }), SECRET, now)).toBe('10.0.0.2');
  });

  it('com a assinatura certa vale o IP do visitante', () => {
    const r = req({
      [CLIENT_IP_HEADER]: '203.0.113.9',
      [CLIENT_IP_SIG_HEADER]: sign('203.0.113.9', now),
    });
    expect(clientIp(r, SECRET, now)).toBe('203.0.113.9');
  });

  it('assinatura de outro segredo, de outro IP ou vencida não vale', () => {
    const ip = '203.0.113.9';
    for (const sig of [
      sign(ip, now, [...SECRET].reverse().join('')),
      sign('198.51.100.1', now),
      sign(ip, now - 10 * 60_000),
    ]) {
      expect(
        clientIp(req({ [CLIENT_IP_HEADER]: ip, [CLIENT_IP_SIG_HEADER]: sig }), SECRET, now),
      ).toBe('10.0.0.2');
    }
  });

  it('sem segredo configurado o cabeçalho é ignorado', () => {
    const r = req({
      [CLIENT_IP_HEADER]: '203.0.113.9',
      [CLIENT_IP_SIG_HEADER]: sign('203.0.113.9', now),
    });
    expect(clientIp(r, undefined, now)).toBe('10.0.0.2');
  });

  /**
   * Produção está atrás do proxy da Cloudflare (revisão do #582): quem conecta no Traefik é o
   * nó da CF, e o cliente vem no `CF-Connecting-IP`. O cabeçalho só vale quando o salto que o
   * Traefik viu é da Cloudflare; de quem chega direto na origem, ele é forjável.
   */
  describe('atrás da Cloudflare', () => {
    const viaCf = (headers: Record<string, string>) =>
      ({ headers, ip: '10.0.0.2' }) as unknown as Request;

    it('nó IPv4 da Cloudflare: vale o CF-Connecting-IP', () => {
      const r = viaCf({ 'x-forwarded-for': '172.70.42.7', 'cf-connecting-ip': '203.0.113.66' });
      expect(clientIp(r, undefined, now)).toBe('203.0.113.66');
    });

    it('nó IPv6 da Cloudflare: vale o CF-Connecting-IP, inclusive IPv6', () => {
      const r = viaCf({
        'x-forwarded-for': '2a06:98c0:3600::103',
        'cf-connecting-ip': '2001:db8:1:2::9',
      });
      expect(clientIp(r, undefined, now)).toBe('2001:db8:1:2::9');
    });

    it('nó da Cloudflare sem CF-Connecting-IP: vale o salto anterior do X-Forwarded-For', () => {
      const r = viaCf({ 'x-forwarded-for': '203.0.113.66, 162.158.1.20' });
      expect(clientIp(r, undefined, now)).toBe('203.0.113.66');
    });

    it('quem chega direto na origem não troca o próprio IP forjando o CF-Connecting-IP', () => {
      const r = viaCf({ 'x-forwarded-for': '198.51.100.7', 'cf-connecting-ip': '203.0.113.66' });
      expect(clientIp(r, undefined, now)).toBe('198.51.100.7');
    });
  });
});
