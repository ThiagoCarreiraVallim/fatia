import { describe, expect, it } from 'vitest';
import {
  AUTOMATION_COPY,
  AUTOMATION_TRIGGERS,
  automationDraftError,
  automationStatus,
  automationThen,
  automationWhen,
  filterAutomations,
  type Automation,
} from '../community-automations';
import { activePanelSection, panelHref, panelSections } from '../community-panel';

const base: Automation = {
  id: 'a1',
  name: null,
  trigger: 'JOINED_VIA_INVITE',
  triggerParams: { inviteId: 'i1' },
  triggerTarget: { id: 'i1', name: 'QR · recepção' },
  action: 'SEND_PLAN',
  actionParams: { templateId: 't1' },
  actionTarget: { id: 't1', name: 'Iniciante da Helena' },
  enabled: true,
  pausedAt: null,
  pausedBy: null,
  runCount: 19,
  failedCount: 0,
  failures: [],
  createdBy: { name: 'Bruno Lima' },
  createdAt: '2026-11-01T12:00:00.000Z',
};

describe('automações (#409, Pn-31)', () => {
  it('o cartão diz quando e então como a prancha', () => {
    expect(automationWhen(base)).toBe('Entrou pelo link “QR · recepção”');
    expect(automationThen(base)).toBe('Enviar o plano Iniciante da Helena');
    expect(
      automationThen({ action: 'SEND_QUESTIONNAIRE', actionTarget: { id: 'q', name: 'Anamnese' } }),
    ).toBe('Enviar o questionário Anamnese');
    expect(automationWhen({ trigger: 'MEMBER_JOINED', triggerTarget: null })).toBe(
      'Entrou na comunidade',
    );
  });

  it('rodou N vezes, ou pausada por quem e quando', () => {
    expect(automationStatus(base)).toBe('rodou 19 vezes');
    expect(automationStatus({ ...base, runCount: 1 })).toBe('rodou 1 vez');
    expect(
      automationStatus({
        ...base,
        enabled: false,
        pausedBy: { name: 'Bruno Lima' },
        pausedAt: '2026-11-02T15:00:00.000Z',
      }),
    ).toBe('pausada por Bruno em 2 nov');
  });

  it('os 4 gatilhos da prancha e o check-in, e o quadro avisa que nenhum usa dado de saúde', () => {
    expect(AUTOMATION_TRIGGERS.map((t) => t.key)).toEqual([
      'MEMBER_JOINED',
      'JOINED_VIA_INVITE',
      'RECEPTION_CHECKIN',
      'PROGRAM_ENDED',
      'PROGRAM_PURCHASED',
    ]);
    expect(AUTOMATION_COPY.catalogBody).toContain('Nenhum gatilho usa dado de saúde');
  });

  it('o formulário pede o parâmetro do gatilho, da ação e a confirmação do assento', () => {
    expect(automationDraftError({ trigger: 'JOINED_VIA_INVITE', action: 'SEND_PLAN' })).toBe(
      'Escolha o link de convite.',
    );
    expect(
      automationDraftError({
        trigger: 'MEMBER_JOINED',
        action: 'GRANT_SEAT',
        actionParams: { programId: 'p' },
      }),
    ).toBe('Confirme que cada assento dado é cobrado.');
    expect(
      automationDraftError({
        trigger: 'MEMBER_JOINED',
        action: 'SEND_QUESTIONNAIRE',
        actionParams: { questionnaireId: 'q' },
      }),
    ).toBeNull();
  });

  it('filtro Estado: ativas e pausadas', () => {
    const lista = [base, { ...base, id: 'a2', enabled: false }];
    expect(filterAutomations(lista, 'active').map((a) => a.id)).toEqual(['a1']);
    expect(filterAutomations(lista, 'paused').map((a) => a.id)).toEqual(['a2']);
    expect(filterAutomations(lista, 'all')).toHaveLength(2);
  });

  it('a seção do painel: dono e profissional, em /automations', () => {
    expect(panelHref('g', 'automations')).toBe('/org/g/automations');
    expect(activePanelSection('/org/g/automations')).toBe('automations');
    expect(panelSections('OWNER').map((s) => s.section)).toContain('automations');
    expect(panelSections('PROFESSIONAL').map((s) => s.section)).toContain('automations');
    expect(panelSections('ADMIN').map((s) => s.section)).not.toContain('automations');
    expect(panelSections('RECEPTION').map((s) => s.section)).not.toContain('automations');
  });
});
