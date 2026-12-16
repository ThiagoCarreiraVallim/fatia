import type { ThrottlerOptions } from '@nestjs/throttler';

/**
 * Os baldes do `ThrottlerModule`. Exportados para os testes HTTP montarem o módulo com a mesma
 * configuração da aplicação: o guard aplica **todos** os baldes nomeados a toda rota guardada,
 * e um teste com só o balde que interessa esconderia o outro valendo junto (#576).
 */
export const THROTTLERS: ThrottlerOptions[] = [
  { name: 'default', ttl: 60_000, limit: 100 },
  // Do OAuth do conector (`OAuthFacadeController`): o egress da Anthropic e o do ChatGPT são
  // faixas compartilhadas por todos os usuários, e 100/min por IP estouraria com tráfego legítimo.
  { name: 'oauth', ttl: 60_000, limit: 600 },
];
