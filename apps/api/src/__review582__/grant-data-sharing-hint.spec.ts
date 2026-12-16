import type { ConsentService } from '../sharing/consent.service';
import { GrantDataSharingTool } from '../sharing/mcp/grant-data-sharing.tool';
import { RevokeDataSharingTool } from '../sharing/mcp/revoke-data-sharing.tool';
import { SetGroupSharingTool } from '../sharing/mcp/set-group-sharing.tool';
import { hintJustifications } from '../mcp/tool-hints';

/**
 * Revisão adversarial do #582. `grant_data_sharing` substitui a lista inteira, e `scopes: []`
 * chama `revokeLiveGrant` (consent.service.ts): é a mesma revogação de `revoke_data_sharing`
 * e o mesmo "substitui; [] revoga todas" que tornou `set_group_sharing` destrutiva.
 */
describe('#582 revisão: grant_data_sharing revoga acesso', () => {
  const consent = {} as ConsentService;
  const grant = new GrantDataSharingTool(consent);

  it('a descrição da própria tool diz que [] revoga', () => {
    expect(grant.description).toMatch(/enviar \[\] equivale a revogar/);
  });

  it('tem o mesmo destructiveHint de set_group_sharing e revoke_data_sharing', () => {
    expect({
      grant_data_sharing: grant.annotations.destructiveHint,
      set_group_sharing: new SetGroupSharingTool(consent).annotations.destructiveHint,
      revoke_data_sharing: new RevokeDataSharingTool({} as never).annotations.destructiveHint,
    }).toEqual({ grant_data_sharing: true, set_group_sharing: true, revoke_data_sharing: true });
  });

  it('a justificativa enviada à OpenAI não afirma "revokes no access"', () => {
    expect(hintJustifications(grant).destructiveHint).not.toMatch(/revokes no access/);
  });
});
