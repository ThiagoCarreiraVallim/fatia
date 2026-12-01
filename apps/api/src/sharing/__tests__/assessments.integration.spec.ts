import { ConflictException, GoneException, NotFoundException } from '@nestjs/common';
import { AssessmentService } from '../../assessments/assessment.service';
import { PrismaService } from '../../common/prisma.service';
import type { NotificationService } from '../../notifications/notification.service';
import { addDaysIso, todayInTz } from '../../progress/helpers/date-tz';
import { ProgressService } from '../../progress/progress.service';
import type { StepLogService } from '../../progress/step-log.service';
import type { WaterLogService } from '../../progress/water-log.service';
import { AccessAuditService } from '../access-audit.service';
import { AssessmentTeamService, REPEAT_LEAD_DAYS } from '../assessment-team.service';
import { ProfessionalAccessService } from '../professional-access.service';

/**
 * Avaliação física (#383), no Postgres real. O roteiro é o critério de pronto:
 * Helena pede a avaliação com uma métrica própria; Ana recebe, registra peso,
 * medidas e salto e envia; com Corpo compartilhado Helena compara as duas datas
 * e baixa o PDF, e o acesso fica no histórico; sem Corpo, ela só vê "feita em".
 */
describe('avaliação física (integração)', () => {
  const prisma = new PrismaService();
  const notify = jest.fn();
  const notifications = { notify } as unknown as NotificationService;
  const access = new ProfessionalAccessService(prisma, new AccessAuditService(prisma));
  const assessments = new AssessmentService(prisma, notifications, access);
  const progress = new ProgressService(
    prisma,
    {} as unknown as StepLogService,
    {} as unknown as WaterLogService,
  );
  const team = new AssessmentTeamService(prisma, access, assessments, notifications, progress);
  const TZ = 'America/Sao_Paulo';
  const today = todayInTz(TZ);

  const stamp = `assess-${Date.now()}`;
  const criados: string[] = [];
  let n = 0;
  let groupId = '';
  let outroGroupId = '';
  const ids = { ana: '', helena: '', dono: '', colega: '', anaM: '', colegaM: '', estranho: '' };

  async function pessoa(nome: string, extra: object = {}) {
    n += 1;
    const user = await prisma.user.create({
      data: {
        logtoSub: `${stamp}-${n}`,
        email: `${stamp}-${n}@test.local`,
        name: nome,
        timezone: TZ,
        ...extra,
      },
    });
    criados.push(user.id);
    return user.id;
  }

  const setBody = (on: boolean) =>
    prisma.professionalLink.updateMany({
      where: { subjectUserId: ids.ana, professionalId: ids.helena, groupId },
      data: { scopes: on ? ['WORKOUT', 'BODY'] : ['WORKOUT'] },
    });

  beforeAll(async () => {
    await prisma.$connect();
    const born = `${Number(today.slice(0, 4)) - 30}-01-01`;
    ids.ana = await pessoa('Ana Exemplo', { sex: 'FEMALE', birthDate: new Date(born) });
    ids.helena = await pessoa('Helena Personal');
    ids.dono = await pessoa('Bruno Dono');
    ids.colega = await pessoa('Colega');
    ids.estranho = await pessoa('Estranho');
    groupId = (
      await prisma.group.create({
        data: { type: 'SPONSORED', name: 'Academia', slug: `${stamp}-g`, ownerId: ids.dono },
      })
    ).id;
    outroGroupId = (
      await prisma.group.create({
        data: { type: 'SPONSORED', name: 'Outra', slug: `${stamp}-o`, ownerId: ids.estranho },
      })
    ).id;
    await prisma.groupMembership.createMany({
      data: [
        { groupId, userId: ids.dono, role: 'OWNER', status: 'ACTIVE' },
        { groupId, userId: ids.helena, role: 'PROFESSIONAL', status: 'ACTIVE' },
        { groupId, userId: ids.ana, role: 'MEMBER', status: 'ACTIVE' },
        { groupId, userId: ids.colega, role: 'MEMBER', status: 'ACTIVE' },
        { groupId: outroGroupId, userId: ids.estranho, role: 'OWNER', status: 'ACTIVE' },
      ],
    });
    const m = await prisma.groupMembership.findMany({ where: { groupId } });
    ids.anaM = m.find((x) => x.userId === ids.ana)!.id;
    ids.colegaM = m.find((x) => x.userId === ids.colega)!.id;
    await prisma.professionalLink.create({
      data: { subjectUserId: ids.ana, professionalId: ids.helena, groupId, scopes: ['WORKOUT'] },
    });
  });

  afterAll(async () => {
    await prisma.group.deleteMany({ where: { id: { in: [groupId, outroGroupId] } } });
    await prisma.user.deleteMany({ where: { id: { in: criados } } });
    await prisma.$disconnect();
  });

  beforeEach(() => notify.mockClear());

  let requestId = '';
  let setembro = '';
  let novembro = '';

  it('Ana registra sozinha: qualquer subconjunto, e o peso vira registro de peso', async () => {
    const a = await assessments.create(ids.ana, TZ, {
      takenOn: addDaysIso(today, -60),
      weightKg: 71.8,
      waistCm: 80,
      bioFatPercent: 23.5,
    });
    setembro = a.id;
    expect(a).toMatchObject({ confirmed: true, author: 'self', bodyFatPercent: 23.5 });
    expect(a.sections).toEqual(['WEIGHT_HEIGHT', 'CIRCUMFERENCES', 'BIOIMPEDANCE']);
    const log = await prisma.bodyAssessment.findUniqueOrThrow({
      where: { id: a.id },
      select: { weightLog: { select: { weightKg: true } } },
    });
    expect(log.weightLog?.weightKg).toBe(71.8);
  });

  it('sem medida nenhuma é 400; medida fora da faixa diz qual', async () => {
    await expect(assessments.create(ids.ana, TZ, {})).rejects.toThrow('ao menos uma medida');
    await expect(assessments.create(ids.ana, TZ, { waistCm: 5 })).rejects.toThrow(
      'Cintura deve ficar entre 30 e 250 cm.',
    );
    await expect(
      assessments.create(ids.ana, TZ, { takenOn: addDaysIso(today, 1), weightKg: 70 }),
    ).rejects.toThrow('ainda não chegou');
  });

  it('as 7 dobras calculam o % pelo Pollock 7, com o sexo e a idade', async () => {
    const a = await assessments.create(ids.ana, TZ, {
      takenOn: addDaysIso(today, -90),
      skinfoldChestMm: 10,
      skinfoldMidaxillaryMm: 15,
      skinfoldTricepsMm: 20,
      skinfoldSubscapularMm: 15,
      skinfoldAbdominalMm: 25,
      skinfoldSuprailiacMm: 15,
      skinfoldThighMm: 20,
    });
    expect(a.values.skinfoldFatPercent).toBe(23.8);
    expect(a.bodyFatPercent).toBe(23.8);
    await assessments.remove(ids.ana, a.id);
  });

  it('Helena pede com métrica própria; Ana recebe o aviso e o "Para fazer"', async () => {
    const [r] = await team.createRequests(ids.helena, groupId, {
      membershipIds: [ids.anaM],
      sections: ['WEIGHT_HEIGHT', 'CIRCUMFERENCES', 'TESTS'],
      customMetrics: [{ name: 'Circunferência do tórax', unit: 'cm' }],
      dueOn: addDaysIso(today, 5),
      repeatEveryDays: 30,
      performer: 'MEMBER',
    });
    requestId = r!.id;
    expect(r).toMatchObject({ memberName: 'Ana Exemplo', status: 'PENDING', isMine: true });
    expect(notify).toHaveBeenCalledWith(
      [ids.ana],
      expect.objectContaining({
        kind: 'ASSESSMENT_REQUESTED',
        title: 'Helena pediu uma avaliação',
        url: `/progress/assessments/requests/${requestId}`,
      }),
    );
    const mine = await assessments.myRequests(ids.ana);
    expect(mine.map((x) => [x.id, x.requestedByName, x.customMetrics.length])).toEqual([
      [requestId, 'Helena Personal', 1],
    ]);
  });

  it('pedir exige vínculo e a pessoa nesta comunidade; o pedido inteiro cai junto', async () => {
    await expect(
      team.createRequests(ids.helena, groupId, {
        membershipIds: [ids.colegaM],
        sections: ['TESTS'],
        dueOn: addDaysIso(today, 5),
        performer: 'MEMBER',
      }),
    ).rejects.toThrow(NotFoundException);
    // Quem é de fora nem chega a pedir.
    await expect(
      team.createRequests(ids.estranho, groupId, {
        membershipIds: [ids.anaM],
        sections: ['TESTS'],
        dueOn: addDaysIso(today, 5),
        performer: 'MEMBER',
      }),
    ).rejects.toThrow(NotFoundException);
    // Um pedido em aberto por pessoa na comunidade.
    await expect(
      team.createRequests(ids.helena, groupId, {
        membershipIds: [ids.anaM],
        sections: ['TESTS'],
        dueOn: addDaysIso(today, 5),
        performer: 'MEMBER',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('Ana envia peso, medidas, salto e a métrica própria; o pedido conclui e Helena é avisada', async () => {
    const r = await assessments.myRequest(ids.ana, requestId);
    const sent = await assessments.submit(ids.ana, TZ, requestId, {
      weightKg: 70.2,
      waistCm: 78,
      jumpCm: 31,
      custom: [{ metricId: r.customMetrics[0]!.id, value: 92 }],
    });
    novembro = sent.id;
    expect(sent).toMatchObject({ requestId, requestedByName: 'Helena Personal' });
    expect(sent.custom).toEqual([{ name: 'Circunferência do tórax', unit: 'cm', value: 92 }]);
    expect((await assessments.myRequest(ids.ana, requestId)).status).toBe('DONE');
    expect(notify).toHaveBeenCalledWith(
      [ids.helena],
      expect.objectContaining({ kind: 'COMMUNITY', title: 'Avaliação enviada' }),
    );
    // Nenhuma medida no aviso.
    expect(JSON.stringify(notify.mock.calls)).not.toMatch(/70[.,]2|78 cm|31 cm/);
    await expect(assessments.submit(ids.ana, TZ, requestId, { weightKg: 70 })).rejects.toThrow(
      ConflictException,
    );
  });

  it('sem Corpo: a equipe vê "feita em", nunca o valor, e a negada fica na trilha', async () => {
    const list = await team.listRequests(ids.helena, groupId, ids.anaM);
    expect(list.requests[0]).toMatchObject({ id: requestId, status: 'DONE', doneBy: 'self' });
    expect(list.requests[0]!.doneAt).toBeInstanceOf(Date);
    expect(JSON.stringify(list)).not.toContain('70.2');

    await expect(team.studentAssessments(ids.helena, ids.anaM)).rejects.toThrow(NotFoundException);
    await expect(team.recordForStudent(ids.helena, ids.anaM, { weightKg: 70 })).rejects.toThrow(
      NotFoundException,
    );
    const negadas = await prisma.professionalAccessLog.findMany({
      where: { subjectUserId: ids.ana, professionalId: ids.helena, denied: true },
      select: { action: true, scope: true },
    });
    expect(negadas).toEqual(
      expect.arrayContaining([
        { action: 'list_assessments', scope: 'BODY' },
        { action: 'record_assessment', scope: 'BODY' },
      ]),
    );
  });

  it('com Corpo: Helena compara as duas datas e baixa o PDF; tudo na trilha', async () => {
    await setBody(true);
    const body = await team.studentAssessments(ids.helena, ids.anaM);
    expect(body.assessments.map((a) => a.id)).toEqual([novembro, setembro]);
    expect(body.assessments[0]).toMatchObject({ requestedByName: 'Helena Personal' });

    const cmp = await team.compareForStudent(ids.helena, ids.anaM, novembro, setembro);
    // A mais antiga é a A, sempre.
    expect(cmp.a.id).toBe(setembro);
    expect(cmp.rows.find((r) => r.key === 'weightKg')).toMatchObject({
      a: 71.8,
      b: 70.2,
      diff: -1.6,
    });

    const { url } = await team.pdfForStudent(ids.helena, ids.anaM, setembro, novembro);
    const token = url.split('/').pop()!;
    const pdf = await assessments.pdfDownload(token);
    expect(pdf.body.subarray(0, 8).toString()).toBe('%PDF-1.4');
    expect(pdf.body.toString('latin1')).toContain('(Ana Exemplo)');

    const lidas = await prisma.professionalAccessLog.findMany({
      where: { subjectUserId: ids.ana, professionalId: ids.helena, denied: false, scope: 'BODY' },
      select: { action: true, groupId: true },
    });
    expect(lidas.map((l) => l.action)).toEqual(
      expect.arrayContaining([
        'list_assessments',
        'compare_assessments',
        'assessment_pdf_link',
        'download_assessment_pdf',
      ]),
    );
    expect(new Set(lidas.map((l) => l.groupId))).toEqual(new Set([groupId]));

    // Revogar o Corpo corta o link já gerado.
    await setBody(false);
    await expect(assessments.pdfDownload(token)).rejects.toThrow(NotFoundException);
  });

  it('o link do PDF vence em 10 minutos', async () => {
    const { url } = await assessments.pdfLink(ids.ana, setembro, novembro);
    const token = url.split('/').pop()!;
    await expect(
      assessments.pdfDownload(token, new Date(Date.now() + 11 * 60_000)),
    ).rejects.toThrow(GoneException);
    expect((await assessments.pdfDownload(token)).filename).toMatch(/^avaliacao-.*\.pdf$/);
  });

  it('registrar junto nasce a confirmar; só com o aceite entra no histórico e no peso', async () => {
    await setBody(true);
    const pesosAntes = await prisma.weightLog.count({ where: { userId: ids.ana } });
    const rec = await team.recordForStudent(ids.helena, ids.anaM, { weightKg: 69.9, hipCm: 96 });
    expect(rec).toMatchObject({ confirmed: false, author: 'team', byViewer: true });
    expect(notify).toHaveBeenCalledWith(
      [ids.ana],
      expect.objectContaining({ title: 'Helena registrou sua avaliação' }),
    );
    const antes = await assessments.list(ids.ana);
    expect(antes.toConfirm.map((a) => a.id)).toEqual([rec.id]);
    expect(antes.assessments.map((a) => a.id)).not.toContain(rec.id);
    expect(await prisma.weightLog.count({ where: { userId: ids.ana } })).toBe(pesosAntes);
    // A comparação não alcança a que ainda não foi aceita.
    await expect(assessments.compare(ids.ana, rec.id, setembro)).rejects.toThrow(NotFoundException);

    const ok = await assessments.confirm(ids.ana, TZ, rec.id);
    expect(ok).toMatchObject({ confirmed: true, authorName: 'Helena Personal' });
    expect(await prisma.weightLog.count({ where: { userId: ids.ana } })).toBe(pesosAntes + 1);
    await assessments.remove(ids.ana, rec.id);
    expect(await prisma.weightLog.count({ where: { userId: ids.ana } })).toBe(pesosAntes);
    await setBody(false);
  });

  it('a repetição cria o próximo pedido antes do prazo, uma vez só', async () => {
    const feito = await prisma.assessmentRequest.findUniqueOrThrow({ where: { id: requestId } });
    const cedo = new Date(feito.doneAt!.getTime() + 5 * 86_400_000);
    expect(await team.runRepeats(cedo)).toBe(0);
    const naHora = new Date(feito.doneAt!.getTime() + (30 - REPEAT_LEAD_DAYS + 1) * 86_400_000);
    expect(await team.runRepeats(naHora)).toBe(1);
    expect(await team.runRepeats(naHora)).toBe(0);
    const next = await prisma.assessmentRequest.findUniqueOrThrow({
      where: { previousId: requestId },
      include: { customMetrics: true },
    });
    expect(next).toMatchObject({
      status: 'PENDING',
      repeatEveryDays: 30,
      dueOn: addDaysIso(today, 30),
    });
    expect(next.customMetrics.map((c) => c.name)).toEqual(['Circunferência do tórax']);
    expect(notify).toHaveBeenCalledWith(
      [ids.ana],
      expect.objectContaining({ kind: 'ASSESSMENT_REQUESTED' }),
    );
    // "Lembrar": de novo o aviso, e só uma vez por dia.
    notify.mockClear();
    await team.remind(ids.helena, groupId, next.id);
    expect(notify).toHaveBeenCalledTimes(1);
    await expect(team.remind(ids.helena, groupId, next.id)).rejects.toThrow(ConflictException);
    expect((await team.listRequests(ids.helena, groupId)).counts.repeating).toBe(1);
    // Cancelar para a repetição: só quem pediu ou o dono.
    await expect(team.cancelRequest(ids.estranho, groupId, next.id)).rejects.toThrow(
      NotFoundException,
    );
    await team.cancelRequest(ids.dono, groupId, next.id);
    expect((await assessments.myRequests(ids.ana)).map((r) => r.id)).not.toContain(next.id);
  });

  it('isolamento: ninguém lê, compara nem confirma a avaliação de outra pessoa', async () => {
    await expect(assessments.get(ids.colega, novembro)).rejects.toThrow(NotFoundException);
    await expect(assessments.compare(ids.colega, setembro, novembro)).rejects.toThrow(
      NotFoundException,
    );
    await expect(assessments.remove(ids.colega, novembro)).rejects.toThrow(NotFoundException);
    await expect(assessments.myRequest(ids.colega, requestId)).rejects.toThrow(NotFoundException);
    await expect(assessments.pdfLink(ids.colega, setembro, novembro)).rejects.toThrow(
      NotFoundException,
    );
  });
});
