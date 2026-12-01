import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import {
  MembershipStatus,
  ShareScope,
  type AssessmentPerformer,
  type AssessmentSection,
  Prisma,
} from '@fatia/db';
import { PrismaService } from '../common/prisma.service';
import { apiPublicUrl } from '../common/public-url';
import { NotificationService } from '../notifications/notification.service';
import { ageOn } from '../nutrition/goal-suggestion';
import { dayBoundsInTz, todayInTz } from '../progress/helpers/date-tz';
import { isCalendarDay } from '../progress/helpers/log-day';
import { ProfessionalAccessService } from '../sharing/professional-access.service';
import {
  ASSESSMENT_FIELDS,
  POLLOCK7_KEYS,
  bodyFatOf,
  compareAssessments,
  filledSections,
  pollock7FatPercent,
  type AssessmentInputKey,
  type AssessmentValues,
  type CompareRow,
  type CustomValue,
} from './assessment-math';
import { requestTitle, shortDay, submittedNotice } from './assessment-notices';
import { comparisonPdf } from './assessment-pdf';
import type { CreateAssessmentDto, SubmitAssessmentDto } from './dto/assessment.dto';

/** A mesma resposta para "não existe" e "não é seu" (§IDs de docs/MCP.md). */
const NOT_FOUND = 'Avaliação não encontrada.';
const REQUEST_NOT_FOUND = 'Pedido de avaliação não encontrado.';
/** Validade do link do PDF: o bastante para abrir, curto se vazar. */
export const PDF_LINK_TTL_MS = 10 * 60_000;
/** Ação na trilha da pessoa quando a equipe baixa o PDF. */
export const PDF_DOWNLOAD_ACTION = 'download_assessment_pdf';

const longDay = (ymd: string) => `${shortDay(ymd)} ${ymd.slice(0, 4)}`;
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

const ASSESSMENT_INCLUDE = {
  author: { select: { name: true } },
  request: { select: { requestedBy: { select: { name: true } } } },
  customValues: { select: { name: true, unit: true, value: true }, orderBy: { name: 'asc' } },
} satisfies Prisma.BodyAssessmentInclude;

type AssessmentRow = Prisma.BodyAssessmentGetPayload<{ include: typeof ASSESSMENT_INCLUDE }>;

export interface AssessmentView {
  id: string;
  takenOn: string;
  /** Registrada pela equipe e ainda sem o aceite da pessoa. */
  confirmed: boolean;
  /** Quem registrou: a própria pessoa ("por você") ou a equipe ("por Helena"). */
  author: 'self' | 'team';
  authorName: string | null;
  /** Quem olha é quem registrou (a pessoa, ou a equipe na ficha). */
  byViewer: boolean;
  requestId: string | null;
  requestedByName: string | null;
  values: AssessmentValues;
  bodyFatPercent: number | null;
  sections: AssessmentSection[];
  custom: CustomValue[];
  notes: string | null;
  createdAt: Date;
}

export type RequestStatusView = 'PENDING' | 'OVERDUE' | 'DONE' | 'CANCELLED';

export interface MyRequestView {
  id: string;
  title: string;
  groupId: string;
  groupName: string;
  requestedByName: string | null;
  sections: AssessmentSection[];
  customMetrics: Array<{ id: string; name: string; unit: string }>;
  dueOn: string;
  repeatEveryDays: number | null;
  performer: AssessmentPerformer;
  status: RequestStatusView;
  doneAt: Date | null;
  assessmentId: string | null;
}

export interface AssessmentComparison {
  a: { id: string; takenOn: string };
  b: { id: string; takenOn: string };
  rows: CompareRow[];
}

/** "Atrasada" é lida na hora: pendente com o prazo passado no fuso da pessoa. */
export function requestStatus(
  r: { status: 'PENDING' | 'DONE' | 'CANCELLED'; dueOn: string },
  today: string,
): RequestStatusView {
  if (r.status === 'PENDING' && r.dueOn < today) return 'OVERDUE';
  return r.status;
}

/** As medidas da linha, no formato do catálogo. */
function valuesOf(row: Record<string, unknown>): AssessmentValues {
  return Object.fromEntries(
    ASSESSMENT_FIELDS.map((f) => [f.key, (row[f.key] as number | null | undefined) ?? null]),
  ) as AssessmentValues;
}

/**
 * A avaliação física da pessoa (#383): registrar, ver, comparar duas datas e
 * baixar o PDF, e os pedidos da equipe. Tudo amarrado ao `userId` de quem é o
 * dado. Quem lê em nome de outro (a equipe) passa antes pela porta de leitura
 * e chega aqui com o `userId` do titular, como se fosse o dono (ADR 014).
 */
@Injectable()
export class AssessmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly access: ProfessionalAccessService,
  ) {}

  // ------------------------------------------------------------- leitura

  async list(
    userId: string,
    viewerId = userId,
  ): Promise<{ assessments: AssessmentView[]; toConfirm: AssessmentView[] }> {
    const rows = await this.prisma.bodyAssessment.findMany({
      where: { userId },
      include: ASSESSMENT_INCLUDE,
      orderBy: [{ takenOn: 'desc' }, { createdAt: 'desc' }],
    });
    const views = rows.map((r) => this.view(r, viewerId));
    return {
      assessments: views.filter((v) => v.confirmed),
      toConfirm: views.filter((v) => !v.confirmed),
    };
  }

  async get(userId: string, id: string, viewerId = userId): Promise<AssessmentView> {
    const row = await this.prisma.bodyAssessment.findUnique({
      where: { id },
      include: ASSESSMENT_INCLUDE,
    });
    if (!row || row.userId !== userId) throw new NotFoundException(NOT_FOUND);
    return this.view(row, viewerId);
  }

  async compare(userId: string, aId: string, bId: string): Promise<AssessmentComparison> {
    if (aId === bId) throw new BadRequestException('Escolha duas avaliações diferentes.');
    const rows = await this.prisma.bodyAssessment.findMany({
      where: { id: { in: [aId, bId] }, userId, confirmedAt: { not: null } },
      include: ASSESSMENT_INCLUDE,
    });
    const a = rows.find((r) => r.id === aId);
    const b = rows.find((r) => r.id === bId);
    if (!a || !b) throw new NotFoundException(NOT_FOUND);
    // A mais antiga é sempre a A: a diferença lê "de lá para cá".
    const [first, second] = a.takenOn <= b.takenOn ? [a, b] : [b, a];
    return {
      a: { id: first.id, takenOn: first.takenOn },
      b: { id: second.id, takenOn: second.takenOn },
      rows: compareAssessments(
        { values: valuesOf(first), custom: first.customValues },
        { values: valuesOf(second), custom: second.customValues },
      ),
    };
  }

  // ------------------------------------------------------------- escrita

  /** "Salvar avaliação" (Al-G3): a pessoa registra sozinha, com qualquer subconjunto. */
  async create(
    userId: string,
    timezone: string,
    dto: CreateAssessmentDto,
  ): Promise<AssessmentView> {
    const id = await this.write(userId, timezone, dto, {
      authorId: userId,
      confirmed: true,
      requestId: null,
      custom: [],
    });
    return this.get(userId, id);
  }

  /**
   * A gravação única: a pessoa, o envio do pedido e o "registrar junto" da
   * equipe passam por aqui. Sem medida nenhuma é 400; o peso vira registro de
   * peso só quando a avaliação é confirmada.
   */
  async write(
    userId: string,
    timezone: string,
    dto: CreateAssessmentDto,
    opts: {
      authorId: string;
      confirmed: boolean;
      requestId: string | null;
      custom: Array<CustomValue & { metricId: string }>;
    },
  ): Promise<string> {
    const today = todayInTz(timezone);
    const takenOn = dto.takenOn ?? today;
    if (!isCalendarDay(takenOn)) throw new BadRequestException('A data não existe.');
    if (takenOn > today) {
      throw new BadRequestException('Não dá para registrar num dia que ainda não chegou.');
    }
    const values = assertValues(dto);
    if (filledSections(values).length === 0 && opts.custom.length === 0) {
      throw new BadRequestException('Preencha ao menos uma medida.');
    }
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { sex: true, birthDate: true },
    });
    const folds = POLLOCK7_KEYS.map((k) => values[k]);
    const skinfoldFatPercent =
      folds.every((v): v is number => v !== null) && user.sex && user.birthDate
        ? pollock7FatPercent({
            sex: user.sex,
            age: ageOn(user.birthDate.toISOString().slice(0, 10), takenOn),
            sumMm: folds.reduce((s, v) => s + v, 0),
          })
        : null;
    const notes = dto.notes?.trim() || null;

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.bodyAssessment.create({
        data: {
          ...values,
          skinfoldFatPercent,
          userId,
          takenOn,
          notes,
          authorId: opts.authorId,
          requestId: opts.requestId,
          confirmedAt: opts.confirmed ? new Date() : null,
          customValues: {
            create: opts.custom.map((c) => ({
              metricId: c.metricId,
              name: c.name,
              unit: c.unit,
              value: c.value,
            })),
          },
        },
        select: { id: true },
      });
      if (opts.confirmed) {
        await this.settle(tx, created.id, timezone);
      }
      return created.id;
    });
  }

  /**
   * O que a avaliação confirmada faz no resto do produto: o peso vira registro
   * de peso (e a meta de peso o lê dali) e o pedido de origem fica feito.
   */
  private async settle(
    tx: Prisma.TransactionClient,
    id: string,
    timezone: string,
  ): Promise<boolean> {
    const a = await tx.bodyAssessment.findUniqueOrThrow({
      where: { id },
      select: { userId: true, takenOn: true, weightKg: true, weightLogId: true, requestId: true },
    });
    if (a.weightKg !== null && !a.weightLogId) {
      const loggedAt =
        a.takenOn === todayInTz(timezone)
          ? new Date()
          : new Date(dayBoundsInTz(a.takenOn, timezone).start.getTime() + 12 * 3_600_000);
      const log = await tx.weightLog.create({
        data: { userId: a.userId, weightKg: a.weightKg, loggedAt, notes: 'Avaliação física' },
        select: { id: true },
      });
      await tx.bodyAssessment.update({ where: { id }, data: { weightLogId: log.id } });
    }
    if (!a.requestId) return false;
    // Só um pedido ainda aberto vira feito: o cancelado não volta, nem avisa a equipe.
    const done = await tx.assessmentRequest.updateMany({
      where: { id: a.requestId, status: 'PENDING' },
      data: { status: 'DONE', doneAt: new Date() },
    });
    return done.count > 0;
  }

  /** A pessoa aceita a avaliação que a equipe registrou junto. */
  async confirm(userId: string, timezone: string, id: string): Promise<AssessmentView> {
    const row = await this.prisma.bodyAssessment.findUnique({
      where: { id },
      select: { userId: true, confirmedAt: true, requestId: true },
    });
    if (!row || row.userId !== userId) throw new NotFoundException(NOT_FOUND);
    if (row.confirmedAt) return this.get(userId, id);
    const markedDone = await this.prisma.$transaction(async (tx) => {
      // Dois "Confirmar" juntos: só o primeiro confirma e grava o peso.
      const claimed = await tx.bodyAssessment.updateMany({
        where: { id, confirmedAt: null },
        data: { confirmedAt: new Date() },
      });
      if (claimed.count === 0) return false;
      return this.settle(tx, id, timezone);
    });
    if (markedDone && row.requestId) await this.notifyDone(userId, row.requestId);
    return this.get(userId, id);
  }

  /**
   * Apagar a avaliação, confirmada ou não (descartar a que a equipe registrou).
   * O peso que ela gravou sai junto: veio dela.
   */
  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const row = await this.prisma.bodyAssessment.findUnique({
      where: { id },
      select: { userId: true, weightLogId: true },
    });
    if (!row || row.userId !== userId) throw new NotFoundException(NOT_FOUND);
    await this.prisma.$transaction(async (tx) => {
      await tx.bodyAssessment.delete({ where: { id } });
      if (row.weightLogId) await tx.weightLog.deleteMany({ where: { id: row.weightLogId } });
    });
    return { deleted: true };
  }

  // ------------------------------------------------------------- pedidos

  /** Os pedidos abertos das comunidades em que a pessoa está (Al-G2, "Para fazer"). */
  async myRequests(userId: string): Promise<MyRequestView[]> {
    const [user, rows] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } }),
      this.prisma.assessmentRequest.findMany({
        where: {
          userId,
          status: 'PENDING',
          group: { memberships: { some: { userId, status: MembershipStatus.ACTIVE } } },
        },
        include: REQUEST_INCLUDE,
        orderBy: [{ dueOn: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);
    const today = todayInTz(user.timezone);
    return rows.map((r) => requestView(r, today));
  }

  async myRequest(userId: string, id: string): Promise<MyRequestView> {
    const [user, r] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } }),
      this.prisma.assessmentRequest.findUnique({ where: { id }, include: REQUEST_INCLUDE }),
    ]);
    if (!r || r.userId !== userId) throw new NotFoundException(REQUEST_NOT_FOUND);
    return requestView(r, todayInTz(user.timezone));
  }

  /**
   * "Enviar para a Helena" (Al-G3b): a avaliação responde o pedido e o conclui.
   * Só o que a pessoa preenche vai; a equipe vê os valores só com Corpo liberado.
   */
  async submit(
    userId: string,
    timezone: string,
    requestId: string,
    dto: SubmitAssessmentDto,
  ): Promise<AssessmentView> {
    const r = await this.prisma.assessmentRequest.findUnique({
      where: { id: requestId },
      include: {
        customMetrics: true,
        assessment: { select: { id: true } },
        group: {
          select: { memberships: { where: { userId }, select: { status: true } } },
        },
      },
    });
    if (!r || r.userId !== userId || r.group.memberships[0]?.status !== MembershipStatus.ACTIVE) {
      throw new NotFoundException(REQUEST_NOT_FOUND);
    }
    if (r.status !== 'PENDING') throw new ConflictException('Este pedido já foi respondido.');
    if (r.assessment) {
      throw new ConflictException(
        'A equipe já registrou esta avaliação com você: confirme ou descarte a que está esperando.',
      );
    }
    const custom = customOf(dto, r.customMetrics);
    // `requestId` é único na avaliação: o segundo envio simultâneo é 409, não 500.
    const id = await this.write(userId, timezone, dto, {
      authorId: userId,
      confirmed: true,
      requestId,
      custom,
    }).catch((err: unknown) => {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Este pedido já foi respondido.');
      }
      throw err;
    });
    await this.notifyDone(userId, requestId);
    return this.get(userId, id);
  }

  private async notifyDone(userId: string, requestId: string): Promise<void> {
    const r = await this.prisma.assessmentRequest.findUnique({
      where: { id: requestId },
      select: {
        groupId: true,
        dueOn: true,
        requestedById: true,
        user: { select: { name: true } },
      },
    });
    if (!r?.requestedById || r.requestedById === userId) return;
    this.notifications.notify(
      [r.requestedById],
      submittedNotice({ groupId: r.groupId, studentName: r.user.name, dueOn: r.dueOn }),
    );
  }

  // ------------------------------------------------------------- PDF

  /**
   * O link do PDF da comparação, de 10 minutos. O PDF é feito a cada baixa e
   * nunca guardado. Com `by`, foi a equipe que gerou na ficha: a baixa confere
   * de novo a porta de leitura.
   */
  async pdfLink(
    userId: string,
    aId: string,
    bId: string,
    by?: { professionalId: string; membershipId: string },
  ): Promise<{ url: string; expiresAt: Date }> {
    // Confere agora que as duas são dela e confirmadas: link para nada não sai.
    await this.compare(userId, aId, bId);
    const now = new Date();
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + PDF_LINK_TTL_MS);
    await this.prisma.assessmentPdfLink.deleteMany({ where: { userId, expiresAt: { lt: now } } });
    await this.prisma.assessmentPdfLink.create({
      data: {
        tokenHash: hashOf(token),
        userId,
        assessmentAId: aId,
        assessmentBId: bId,
        professionalId: by?.professionalId ?? null,
        membershipId: by?.membershipId ?? null,
        expiresAt,
      },
    });
    return { url: `${apiPublicUrl()}/api/assessments/pdf/${token}`, expiresAt };
  }

  async pdfDownload(token: string, now = new Date()): Promise<{ filename: string; body: Buffer }> {
    const link = await this.prisma.assessmentPdfLink.findUnique({
      where: { tokenHash: hashOf(token) },
    });
    if (!link) throw new NotFoundException('Link do PDF não encontrado.');
    if (link.expiresAt <= now) throw new GoneException('Este link venceu. Gere o PDF de novo.');
    if (link.professionalId && link.membershipId) {
      // A equipe só baixa enquanto o Corpo estiver liberado, e a baixa entra na trilha.
      const subject = await this.access.assertReadable(
        link.professionalId,
        link.membershipId,
        ShareScope.BODY,
        PDF_DOWNLOAD_ACTION,
      );
      if (subject !== link.userId) throw new NotFoundException('Link do PDF não encontrado.');
    }
    const [user, cmp] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: link.userId },
        select: { name: true, timezone: true },
      }),
      this.compare(link.userId, link.assessmentAId, link.assessmentBId),
    ]);
    const body = comparisonPdf({
      name: user.name,
      dateA: longDay(cmp.a.takenOn),
      dateB: longDay(cmp.b.takenOn),
      rows: cmp.rows,
      generatedOn: longDay(todayInTz(user.timezone)),
    });
    return { filename: `avaliacao-${cmp.a.takenOn}-${cmp.b.takenOn}.pdf`, body };
  }

  // ------------------------------------------------------------- internos

  private view(r: AssessmentRow, viewerId: string): AssessmentView {
    const values = valuesOf(r);
    return {
      id: r.id,
      takenOn: r.takenOn,
      confirmed: r.confirmedAt !== null,
      author: r.authorId === r.userId ? 'self' : 'team',
      authorName: r.authorId === r.userId ? null : (r.author?.name ?? null),
      byViewer: r.authorId === viewerId,
      requestId: r.requestId,
      requestedByName: r.request?.requestedBy?.name ?? null,
      values,
      bodyFatPercent: bodyFatOf(values),
      sections: filledSections(values),
      custom: r.customValues,
      notes: r.notes,
      createdAt: r.createdAt,
    };
  }
}

export const REQUEST_INCLUDE = {
  group: { select: { name: true } },
  requestedBy: { select: { name: true } },
  customMetrics: { select: { id: true, name: true, unit: true }, orderBy: { position: 'asc' } },
  assessment: { select: { id: true } },
} satisfies Prisma.AssessmentRequestInclude;

type RequestRow = Prisma.AssessmentRequestGetPayload<{ include: typeof REQUEST_INCLUDE }>;

function requestView(r: RequestRow, today: string): MyRequestView {
  return {
    id: r.id,
    title: requestTitle(r.dueOn),
    groupId: r.groupId,
    groupName: r.group.name,
    requestedByName: r.requestedBy?.name ?? null,
    sections: r.sections,
    customMetrics: r.customMetrics,
    dueOn: r.dueOn,
    repeatEveryDays: r.repeatEveryDays,
    performer: r.performer,
    status: requestStatus(r, today),
    doneAt: r.doneAt,
    assessmentId: r.assessment?.id ?? null,
  };
}

/** A faixa de cada medida, pelo catálogo; o vazio vira nulo. */
export function assertValues(dto: Partial<Record<AssessmentInputKey, number | null>>) {
  const out = {} as Record<AssessmentInputKey, number | null>;
  for (const f of ASSESSMENT_FIELDS) {
    if (f.key === 'skinfoldFatPercent') continue;
    const v = dto[f.key];
    if (v === undefined || v === null) {
      out[f.key] = null;
      continue;
    }
    if (!Number.isFinite(v) || v < f.min || v > f.max) {
      throw new BadRequestException(`${f.label} deve ficar entre ${f.min} e ${f.max} ${f.unit}.`);
    }
    if (f.integer && !Number.isInteger(v)) {
      throw new BadRequestException(`${f.label} é um número inteiro.`);
    }
    out[f.key] = Math.round(v * 100) / 100;
  }
  return out;
}

/** As métricas próprias do pedido: só as dele, uma vez cada. */
export function customOf(
  dto: SubmitAssessmentDto,
  metrics: Array<{ id: string; name: string; unit: string }>,
): Array<CustomValue & { metricId: string }> {
  const seen = new Set<string>();
  const out: Array<CustomValue & { metricId: string }> = [];
  for (const c of dto.custom ?? []) {
    const m = metrics.find((x) => x.id === c.metricId);
    if (!m) throw new BadRequestException('Essa métrica não é deste pedido.');
    if (seen.has(m.id)) continue;
    if (!Number.isFinite(c.value) || Math.abs(c.value) > 100_000) {
      throw new BadRequestException(`${m.name}: valor fora da faixa.`);
    }
    seen.add(m.id);
    out.push({
      metricId: m.id,
      name: m.name,
      unit: m.unit,
      value: Math.round(c.value * 100) / 100,
    });
  }
  return out;
}
