import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { GroupRole, MembershipStatus, ShareScope } from '@fatia/db';
import { MembershipService } from '../membership.service';
import type { ProfessionalLinkService } from '../professional-link.service';
import type { PrismaService } from '../../common/prisma.service';
import { silentNotifications } from '../../notifications/__tests__/silent-notifications';

type MockPrisma = {
  group: { findUnique: jest.Mock; findUniqueOrThrow: jest.Mock };
  user: { findUnique: jest.Mock };
  groupMembership: {
    findUnique: jest.Mock;
    findMany: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    upsert: jest.Mock;
    updateMany: jest.Mock;
  };
  groupInvite: { updateMany: jest.Mock };
  professionalLink: { findMany: jest.Mock };
  groupSeatPool: { findMany: jest.Mock };
  groupSeatAssignment: { updateMany: jest.Mock; findMany: jest.Mock };
  groupAnnouncement: { updateMany: jest.Mock };
  memberNote: { deleteMany: jest.Mock };
  staffAssistantAction: { deleteMany: jest.Mock };
  conversation: { deleteMany: jest.Mock };
  agendaInterest: { deleteMany: jest.Mock };
  planOfferVersion: { updateMany: jest.Mock };
  sessionFeedback: { deleteMany: jest.Mock };
  reviewSeen: { deleteMany: jest.Mock };
  questionnaireResponse: { deleteMany: jest.Mock };
  groupAuditLog: { create: jest.Mock };
  $executeRaw: jest.Mock;
  assessmentRequest: { updateMany: jest.Mock };
  $transaction: jest.Mock;
};

const makePrisma = (): MockPrisma => ({
  group: {
    findUnique: jest.fn(),
    // O nome da comunidade no aviso de aprovação (Fase 8c).
    findUniqueOrThrow: jest.fn().mockResolvedValue({ name: 'Academia' }),
  },
  user: { findUnique: jest.fn().mockResolvedValue({ name: 'Ana' }) },
  groupMembership: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    upsert: jest.fn(),
    // Quem sai deixa de acompanhar (#401).
    updateMany: jest.fn().mockReturnValue({ count: 0 }),
  },
  groupInvite: { updateMany: jest.fn().mockReturnValue({ count: 0 }) },
  professionalLink: { findMany: jest.fn() },
  groupSeatPool: { findMany: jest.fn().mockResolvedValue([]) },
  groupSeatAssignment: {
    updateMany: jest.fn().mockReturnValue({ count: 0 }),
    findMany: jest.fn().mockResolvedValue([]),
  },
  groupAnnouncement: { updateMany: jest.fn().mockReturnValue({ count: 0 }) },
  memberNote: { deleteMany: jest.fn().mockReturnValue({ count: 0 }) },
  staffAssistantAction: { deleteMany: jest.fn().mockReturnValue({ count: 0 }) },
  conversation: { deleteMany: jest.fn().mockReturnValue({ count: 0 }) },
  agendaInterest: { deleteMany: jest.fn().mockReturnValue({ count: 0 }) },
  planOfferVersion: { updateMany: jest.fn().mockReturnValue({ count: 0 }) },
  sessionFeedback: { deleteMany: jest.fn().mockReturnValue({ count: 0 }) },
  reviewSeen: { deleteMany: jest.fn().mockReturnValue({ count: 0 }) },
  questionnaireResponse: { deleteMany: jest.fn().mockReturnValue({ count: 0 }) },
  // A trilha da equipe (#404) e a revogação dos convites de equipe de quem sai.
  groupAuditLog: { create: jest.fn().mockReturnValue({}) },
  $executeRaw: jest.fn().mockReturnValue(0),
  // O service passa um ARRAY de operações; `Promise.all` reproduz o batch sem banco.
  assessmentRequest: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
  $transaction: jest.fn((ops: unknown[]) => Promise.all(ops)),
});

const GROUP = 'grupo-1';
const ALUNO = 'aluno-1';
const DONO = 'dono-1';
const PRO = 'pro-1';

describe('MembershipService', () => {
  let prisma: MockPrisma;
  let links: {
    revokeAllForMemberOp: jest.Mock;
    groupConsentOps: jest.Mock;
    teamMemberLinksOps: jest.Mock;
  };
  let service: MembershipService;

  beforeEach(() => {
    prisma = makePrisma();
    links = {
      revokeAllForMemberOp: jest.fn(() => ({ count: 0 })),
      groupConsentOps: jest.fn(() => []),
      teamMemberLinksOps: jest.fn(() => []),
    };
    service = new MembershipService(
      prisma as unknown as PrismaService,
      links as unknown as ProfessionalLinkService,
      silentNotifications,
    );
  });

  describe('requestJoin', () => {
    it('entra sempre como MEMBER e aguardando aprovação', async () => {
      prisma.group.findUnique.mockResolvedValue({
        id: GROUP,
        visibility: 'PUBLIC',
        requiredSharingScopes: [],
      });
      prisma.groupMembership.findUnique.mockResolvedValue(null);
      prisma.groupMembership.create.mockResolvedValue({
        id: 'm1',
        status: MembershipStatus.INVITED,
        role: GroupRole.MEMBER,
      });

      await service.requestJoin(ALUNO, 'academia-x');

      // PROFESSIONAL é papel que pode receber consentimento de leitura de dado
      // de saúde: autoatribuir seria conceder-se a antessala do acesso.
      expect(prisma.groupMembership.create.mock.calls[0][0].data).toMatchObject({
        groupId: GROUP,
        userId: ALUNO,
        role: GroupRole.MEMBER,
        status: MembershipStatus.INVITED,
      });
    });

    it('não cria nenhum ProfessionalLink ao entrar', async () => {
      prisma.group.findUnique.mockResolvedValue({
        id: GROUP,
        visibility: 'PUBLIC',
        requiredSharingScopes: [],
      });
      prisma.groupMembership.findUnique.mockResolvedValue(null);
      prisma.groupMembership.create.mockResolvedValue({
        id: 'm1',
        status: MembershipStatus.INVITED,
        role: GroupRole.MEMBER,
      });

      const resultado = await service.requestJoin(ALUNO, 'academia-x');

      // Entrar concede zero (ADR 014). Nem com escopo vazio.
      expect(resultado.revokedLinks).toBe(0);
      expect(links.revokeAllForMemberOp).not.toHaveBeenCalled();
    });

    it('slug inexistente responde NOT_FOUND', async () => {
      prisma.group.findUnique.mockResolvedValue(null);

      await expect(service.requestJoin(ALUNO, 'nao-existe')).rejects.toThrow(NotFoundException);
    });

    it('pedido repetido responde CONFLICT', async () => {
      prisma.group.findUnique.mockResolvedValue({
        id: GROUP,
        visibility: 'PUBLIC',
        requiredSharingScopes: [],
      });
      prisma.groupMembership.findUnique.mockResolvedValue({
        id: 'm1',
        status: MembershipStatus.ACTIVE,
      });

      await expect(service.requestJoin(ALUNO, 'academia-x')).rejects.toThrow(ConflictException);
    });

    describe('escopos obrigatórios da comunidade', () => {
      const exige = (joinPolicy: 'OPEN' | 'APPROVAL') =>
        prisma.group.findUnique.mockResolvedValue({
          id: GROUP,
          ownerId: DONO,
          name: 'Academia',
          joinPolicy,
          visibility: 'PUBLIC',
          requiredSharingScopes: [ShareScope.WORKOUT, ShareScope.GOALS],
        });

      it.each(['OPEN', 'APPROVAL'] as const)(
        '%s: sem um obrigatório, recusa com o nome do que falta e não grava nada',
        async (joinPolicy) => {
          exige(joinPolicy);
          prisma.groupMembership.findUnique.mockResolvedValue(null);

          const erro = await service
            .requestJoin(ALUNO, 'academia-x', { scopes: [ShareScope.WORKOUT], statsOptIn: false })
            .catch((e: Error) => e);

          expect(erro).toBeInstanceOf(ConflictException);
          expect((erro as Error).message).toBe(
            'Para entrar nesta comunidade é preciso compartilhar: Metas.',
          );
          expect(prisma.groupMembership.create).not.toHaveBeenCalled();
          expect(prisma.groupMembership.upsert).not.toHaveBeenCalled();
          expect(prisma.$transaction).not.toHaveBeenCalled();
        },
      );

      it('com os obrigatórios (e mais), o pedido segue com tudo o que a pessoa marcou', async () => {
        exige('APPROVAL');
        prisma.groupMembership.findUnique.mockResolvedValue(null);
        prisma.groupMembership.create.mockResolvedValue({
          id: 'm1',
          status: MembershipStatus.INVITED,
          role: GroupRole.MEMBER,
        });

        await service.requestJoin(ALUNO, 'academia-x', {
          scopes: [ShareScope.GOALS, ShareScope.BODY, ShareScope.WORKOUT],
          statsOptIn: false,
        });

        expect(prisma.groupMembership.create.mock.calls[0][0].data.consentScopes).toEqual([
          ShareScope.WORKOUT,
          ShareScope.BODY,
          ShareScope.GOALS,
        ]);
      });
    });
  });

  describe('approve', () => {
    const donoAtivo = { id: 'm-dono', role: GroupRole.OWNER, status: MembershipStatus.ACTIVE };

    it('recusa membership de OUTRO grupo, mesmo sendo dono deste (#204)', async () => {
      prisma.groupMembership.findUnique
        .mockResolvedValueOnce(donoAtivo)
        .mockResolvedValueOnce({ id: 'm-outra', groupId: 'grupo-2', status: 'INVITED' });

      await expect(service.approve(DONO, GROUP, 'm-outra')).rejects.toThrow(NotFoundException);
      expect(prisma.groupMembership.update).not.toHaveBeenCalled();
    });

    it('membro comum recebe FORBIDDEN e não-membro recebe NOT_FOUND', async () => {
      prisma.groupMembership.findUnique.mockResolvedValueOnce({
        id: 'm-membro',
        role: GroupRole.MEMBER,
        status: MembershipStatus.ACTIVE,
      });
      await expect(service.approve(ALUNO, GROUP, 'm2')).rejects.toThrow(ForbiddenException);

      prisma.groupMembership.findUnique.mockResolvedValueOnce(null);
      await expect(service.approve('estranho', GROUP, 'm2')).rejects.toThrow(NotFoundException);
    });

    it('aprova com o papel escolhido pelo dono e o consentimento guardado no pedido', async () => {
      prisma.groupMembership.findUnique.mockResolvedValueOnce(donoAtivo).mockResolvedValueOnce({
        id: 'm2',
        groupId: GROUP,
        userId: ALUNO,
        status: MembershipStatus.INVITED,
        consentScopes: ['WORKOUT'],
        statsOptIn: true,
      });
      prisma.groupMembership.findMany.mockResolvedValue([
        { userId: DONO, role: GroupRole.OWNER, consentScopes: [] },
        { userId: 'aluno-2', role: GroupRole.MEMBER, consentScopes: ['NUTRITION'] },
      ]);
      prisma.groupMembership.upsert.mockResolvedValue({
        id: 'm2',
        status: MembershipStatus.ACTIVE,
        role: GroupRole.PROFESSIONAL,
      });

      const r = await service.approve(DONO, GROUP, 'm2', GroupRole.PROFESSIONAL);

      expect(r).toMatchObject({ status: MembershipStatus.ACTIVE, role: GroupRole.PROFESSIONAL });
      expect(prisma.groupMembership.upsert.mock.calls[0][0].update).toMatchObject({
        status: MembershipStatus.ACTIVE,
        role: GroupRole.PROFESSIONAL,
        consentScopes: ['WORKOUT'],
        statsOptIn: true,
      });
      // O que a pessoa consentiu vai só para a equipe (o dono), nunca para outro aluno.
      expect(links.groupConsentOps.mock.calls[0][0]).toMatchObject({
        subjectUserId: ALUNO,
        scopes: ['WORKOUT'],
        receivers: [DONO],
      });
      // Entrou como profissional: recebe o que cada membro já consentiu ao grupo.
      expect(links.teamMemberLinksOps.mock.calls[0][0]).toMatchObject({
        teamUserId: ALUNO,
        subjects: [
          { userId: DONO, scopes: [] },
          { userId: 'aluno-2', scopes: ['NUTRITION'] },
        ],
      });
    });

    it('aprovado como membro não recebe o leque inverso', async () => {
      prisma.groupMembership.findUnique.mockResolvedValueOnce(donoAtivo).mockResolvedValueOnce({
        id: 'm2',
        groupId: GROUP,
        userId: ALUNO,
        status: MembershipStatus.INVITED,
        consentScopes: [],
        statsOptIn: false,
      });
      prisma.groupMembership.findMany.mockResolvedValue([]);
      prisma.groupMembership.upsert.mockResolvedValue({
        id: 'm2',
        status: 'ACTIVE',
        role: 'MEMBER',
      });

      await service.approve(DONO, GROUP, 'm2');

      expect(links.teamMemberLinksOps).not.toHaveBeenCalled();
    });

    // O alvo é um pedido VÁLIDO e o papel é OWNER: o único motivo de recusa
    // possível é o status do dono. Com um alvo inválido o caso passaria mesmo
    // sem a checagem, porque a recusa viria da linha de baixo.
    it.each([MembershipStatus.LEFT, MembershipStatus.REMOVED])(
      'dono com associação %s não administra mais',
      async (status) => {
        prisma.groupMembership.findUnique
          .mockResolvedValueOnce({ id: 'm-dono', role: GroupRole.OWNER, status })
          .mockResolvedValueOnce({
            id: 'm2',
            groupId: GROUP,
            status: MembershipStatus.INVITED,
          });

        await expect(service.approve(DONO, GROUP, 'm2')).rejects.toThrow(NotFoundException);
        expect(prisma.groupMembership.update).not.toHaveBeenCalled();
      },
    );
  });

  describe('leave', () => {
    it('encerra a associação e revoga os vínculos do grupo na MESMA transação', async () => {
      prisma.groupMembership.findUnique.mockResolvedValue({
        id: 'm1',
        role: GroupRole.MEMBER,
        status: MembershipStatus.ACTIVE,
      });
      prisma.groupMembership.update.mockReturnValue({
        id: 'm1',
        status: MembershipStatus.LEFT,
        role: GroupRole.MEMBER,
      });
      links.revokeAllForMemberOp.mockReturnValue({ count: 2 });

      const resultado = await service.leave(ALUNO, GROUP);

      // Duas escritas separadas abririam uma janela em que a associação já
      // acabou e o vínculo ainda autoriza leitura de dado de saúde.
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      // Associação, vínculos, assento, comunicados agendados, (#401) quem ela
      // acompanhava, em membros e em convites, (#402) notas e planos pendentes
      // e (#399) comentários da equipe e "Visto", e (#404) os convites de equipe
      // que ela criou, (#391) as respostas de questionário dela ali e (#397)
      // os "Vou" na agenda, e (#383) os pedidos de avaliação em aberto; (#411) as conversas e os cartões do assistente da equipe.
      expect(prisma.$transaction.mock.calls[0][0]).toHaveLength(17);
      expect(prisma.questionnaireResponse.deleteMany).toHaveBeenCalledWith({
        where: { groupId: GROUP, userId: ALUNO },
      });
      expect(prisma.$executeRaw).toHaveBeenCalledTimes(1);
      expect(resultado.revokedLinks).toBe(2);
      // As anotações da equipe sobre ela e os planos esperando aceite (#402).
      expect(prisma.memberNote.deleteMany).toHaveBeenCalledWith({
        where: { groupId: GROUP, subjectUserId: ALUNO },
      });
      expect(prisma.planOfferVersion.updateMany).toHaveBeenCalledWith({
        where: { status: 'PENDING', offer: { groupId: GROUP, userId: ALUNO } },
        data: { status: 'SUPERSEDED', respondedAt: expect.any(Date) },
      });
      // Reação e comentário da equipe nos treinos dela e o "Visto" sobre ela (#399).
      expect(prisma.sessionFeedback.deleteMany).toHaveBeenCalledWith({
        where: { groupId: GROUP, session: { userId: ALUNO } },
      });
      expect(prisma.reviewSeen.deleteMany).toHaveBeenCalledWith({
        where: { groupId: GROUP, OR: [{ subjectUserId: ALUNO }, { userId: ALUNO }] },
      });
      // O assento pago pela comunidade (ADR 025) acaba na mesma transação.
      expect(prisma.groupSeatAssignment.updateMany).toHaveBeenCalledWith({
        where: { membershipId: 'm1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      // Os comunicados agendados por ela também (#394).
      expect(prisma.groupAnnouncement.updateMany).toHaveBeenCalledWith({
        where: { membershipId: 'm1', canceledAt: null, nextRunAt: { not: null } },
        data: { canceledAt: expect.any(Date), nextRunAt: null },
      });

      const [groupId, userId, reason, at] = links.revokeAllForMemberOp.mock.calls[0];
      expect([groupId, userId, reason]).toEqual([GROUP, ALUNO, 'left_group']);
      // Mesmo instante nos dois lados — datas diferentes na mesma saída tornam a
      // trilha mais difícil de ler do que precisa.
      expect(prisma.groupMembership.update.mock.calls[0][0].data.leftAt).toBe(at);
    });

    it('revoga por groupId, sem filtrar profissional — senão a saída é parcial', async () => {
      prisma.groupMembership.findUnique.mockResolvedValue({
        id: 'm1',
        role: GroupRole.MEMBER,
        status: MembershipStatus.ACTIVE,
      });
      prisma.groupMembership.update.mockReturnValue({ id: 'm1', status: MembershipStatus.LEFT });

      await service.leave(ALUNO, GROUP);

      // A assinatura não tem onde encaixar um profissional específico: quem sai
      // deixa de ser lido por TODOS os profissionais daquele grupo.
      expect(links.revokeAllForMemberOp.mock.calls[0]).toHaveLength(4);
    });

    it('o dono não sai: recebe CONFLICT com o caminho', async () => {
      prisma.groupMembership.findUnique.mockResolvedValue({
        id: 'm-dono',
        role: GroupRole.OWNER,
        status: MembershipStatus.ACTIVE,
      });

      await expect(service.leave(DONO, GROUP)).rejects.toThrow(
        /Transfira a propriedade ou apague o grupo/,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('não consulta papel de ninguém para autorizar a saída', async () => {
      prisma.groupMembership.findUnique.mockResolvedValue({
        id: 'm1',
        role: GroupRole.MEMBER,
        status: MembershipStatus.ACTIVE,
      });
      prisma.groupMembership.update.mockReturnValue({ id: 'm1', status: MembershipStatus.LEFT });

      await service.leave(ALUNO, GROUP);

      // Uma leitura só, a da própria associação: nenhum caminho consulta o dono,
      // e por isso nenhum papel pode impedir a saída.
      expect(prisma.groupMembership.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.groupMembership.findUnique.mock.calls[0][0].where).toEqual({
        groupId_userId: { groupId: GROUP, userId: ALUNO },
      });
    });
  });

  describe('removeMember', () => {
    const donoAtivo = { id: 'm-dono', role: GroupRole.OWNER, status: MembershipStatus.ACTIVE };

    it('remove com o mesmo efeito de leave, mudando só o motivo da revogação', async () => {
      prisma.groupMembership.findUnique.mockResolvedValueOnce(donoAtivo).mockResolvedValueOnce({
        id: 'm1',
        groupId: GROUP,
        userId: ALUNO,
        role: GroupRole.MEMBER,
        status: MembershipStatus.ACTIVE,
      });
      prisma.groupMembership.update.mockReturnValue({
        id: 'm1',
        status: MembershipStatus.REMOVED,
        role: GroupRole.MEMBER,
      });

      await service.removeMember(DONO, GROUP, 'm1');

      expect(links.revokeAllForMemberOp.mock.calls[0].slice(0, 3)).toEqual([
        GROUP,
        ALUNO,
        'membership_removed',
      ]);
    });

    it('recusa membership de outro grupo (#204)', async () => {
      prisma.groupMembership.findUnique
        .mockResolvedValueOnce(donoAtivo)
        .mockResolvedValueOnce({ id: 'm-outra', groupId: 'grupo-2', status: 'ACTIVE' });

      await expect(service.removeMember(DONO, GROUP, 'm-outra')).rejects.toThrow(NotFoundException);
      expect(links.revokeAllForMemberOp).not.toHaveBeenCalled();
    });

    it('o dono não pode ser removido do próprio grupo', async () => {
      prisma.groupMembership.findUnique.mockResolvedValueOnce(donoAtivo).mockResolvedValueOnce({
        id: 'm-dono',
        groupId: GROUP,
        userId: DONO,
        role: GroupRole.OWNER,
        status: MembershipStatus.ACTIVE,
      });

      await expect(service.removeMember(DONO, GROUP, 'm-dono')).rejects.toThrow(ConflictException);
    });
  });

  describe('listMembers', () => {
    it('aluno não recebe a lista dos outros alunos', async () => {
      prisma.groupMembership.findUnique.mockResolvedValue({
        id: 'm1',
        role: GroupRole.MEMBER,
        status: MembershipStatus.ACTIVE,
      });
      prisma.groupMembership.findMany.mockResolvedValue([]);

      await service.listMembers(ALUNO, GROUP);

      const where = prisma.groupMembership.findMany.mock.calls[0][0].where;
      expect(where.OR).toEqual([
        {
          role: {
            in: [
              GroupRole.OWNER,
              GroupRole.ADMIN,
              GroupRole.PROFESSIONAL,
              GroupRole.CREATOR,
              GroupRole.RECEPTION,
            ],
          },
        },
        { userId: ALUNO },
      ]);
    });

    it('profissional vê só os escopos que consentiram A ELE', async () => {
      prisma.groupMembership.findUnique.mockResolvedValue({
        id: 'm-pro',
        role: GroupRole.PROFESSIONAL,
        status: MembershipStatus.ACTIVE,
      });
      prisma.groupMembership.findMany.mockResolvedValue([
        {
          id: 'm1',
          userId: ALUNO,
          role: GroupRole.MEMBER,
          status: MembershipStatus.ACTIVE,
          joinedAt: null,
          user: { name: 'Aluno' },
        },
        {
          id: 'm2',
          userId: 'aluno-2',
          role: GroupRole.MEMBER,
          status: MembershipStatus.ACTIVE,
          joinedAt: null,
          user: { name: 'Aluno 2' },
        },
      ]);
      // A atribuição do m2, num pool que vale agora (a regra é a do portão).
      prisma.groupSeatAssignment.findMany.mockResolvedValue([
        {
          membershipId: 'm2',
          assignedAt: new Date(0),
          pool: {
            id: 'pool',
            status: 'ACTIVE',
            currentPeriodEnd: null,
            graceEndsAt: null,
            cancelAtPeriodEnd: false,
            group: { id: GROUP, name: 'Academia' },
          },
        },
      ]);
      prisma.professionalLink.findMany.mockResolvedValue([
        { subjectUserId: ALUNO, scopes: [ShareScope.WORKOUT] },
      ]);

      const membros = await service.listMembers(PRO, GROUP);

      expect(prisma.professionalLink.findMany.mock.calls[0][0].where).toEqual({
        groupId: GROUP,
        professionalId: PRO,
        revokedAt: null,
      });
      // Quem não consentiu a ELE aparece com lista vazia — e nunca com o que
      // consentiu a outro profissional.
      expect(membros.map((m) => m.scopesGrantedToMe)).toEqual([[ShareScope.WORKOUT], []]);
      expect(membros.map((m) => m.hasAiSeat)).toEqual([false, true]);
    });

    it('quem não é membro ativo recebe NOT_FOUND', async () => {
      prisma.groupMembership.findUnique.mockResolvedValue(null);

      await expect(service.listMembers('estranho', GROUP)).rejects.toThrow(NotFoundException);
    });

    // O filtro de status é o que impede ex-membro de continuar aparecendo na
    // listagem — inclusive para o PROFESSIONAL, com nome. Vale para os dois
    // papéis porque o `veTodos` monta dois `where` diferentes, e só um deles
    // seria coberto por um caso só.
    it.each([
      ['dono', DONO, GroupRole.OWNER],
      ['aluno', ALUNO, GroupRole.MEMBER],
    ])('a listagem pedida pelo %s só busca associação viva', async (_papel, quem, role) => {
      prisma.groupMembership.findUnique.mockResolvedValue({
        id: 'm1',
        role,
        status: MembershipStatus.ACTIVE,
      });
      prisma.groupMembership.findMany.mockResolvedValue([]);
      prisma.professionalLink.findMany.mockResolvedValue([]);

      await service.listMembers(quem, GROUP);

      expect(prisma.groupMembership.findMany.mock.calls[0][0].where.status).toEqual({
        in: [MembershipStatus.INVITED, MembershipStatus.ACTIVE],
      });
    });
  });
});
