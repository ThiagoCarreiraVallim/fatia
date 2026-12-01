import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  InPersonSessionStatus,
  NotificationKind,
  Prisma,
  ShareScope,
  type InPersonSession,
} from '@fatia/db';
import { PrismaService } from '../common/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import { communityName, COMMUNITY_NAME_USER_SELECT, firstName } from './display-name';
import { ProfessionalAccessService } from './professional-access.service';
import {
  runWorkoutFinishedHooks,
  WORKOUT_FINISHED_HOOKS,
  type WorkoutFinishedHook,
} from '../workout/workout-finished.hook';

/** Até quando a aluna pode aceitar o pedido (Pn-32b). */
export const IN_PERSON_ACCEPT_WINDOW_MS = 2 * 60 * 60 * 1000;
/** Rascunho que não foi salvo some depois disto: o aparelho não guarda treino de outra pessoa. */
export const IN_PERSON_DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
/** "Reenviar aviso" no máximo uma vez por minuto. */
const REMIND_EVERY_MS = 60 * 1000;
const NOT_FOUND = 'Sessão presencial não encontrada';

export interface InPersonDraftSet {
  key: string;
  exerciseId: number;
  weightKg: number | null;
  reps: number;
  at: string;
}

interface Draft {
  exerciseIds?: number[];
  sets?: InPersonDraftSet[];
}

export interface InPersonExercise {
  exerciseId: number;
  name: string;
  targetSets: number;
  targetReps: string;
  restSeconds: number | null;
  startLoadKg: number | null;
  notes: string | null;
  /** Dica de execução para a apresentação (Pn-32d): o primeiro passo do catálogo. */
  tip: string | null;
  /** Última carga da aluna neste exercício, para começar a série. */
  lastWeightKg: number | null;
  lastReps: number | null;
}

export interface InPersonSessionView {
  id: string;
  status: InPersonSessionStatus;
  studentName: string;
  professionalName: string;
  planName: string | null;
  sessionNumber: number | null;
  startedAt: Date;
  expiresAt: Date;
  acceptedAt: Date | null;
  workoutSessionId: string | null;
  exercises: InPersonExercise[];
  sets: InPersonDraftSet[];
}

export interface InPersonRequestView {
  id: string;
  status: InPersonSessionStatus;
  professionalName: string;
  groupName: string;
  planName: string | null;
  sessionNumber: number | null;
  expiresAt: Date;
  acceptedAt: Date | null;
}

export interface InPersonFinishView {
  workoutSessionId: string;
  acceptedAt: Date;
  durationMinutes: number;
  exercises: number;
  sets: number;
  records: Array<{ exerciseId: number; name: string; weightKg: number; reps: number }>;
}

export interface StartInPersonInput {
  planId: string;
}
export interface InPersonSetInput {
  key: string;
  exerciseId: number;
  weightKg?: number | null;
  reps: number;
}
export interface FinishInPersonInput {
  note?: string;
}

const ACTIVE: InPersonSessionStatus[] = [
  InPersonSessionStatus.PENDING,
  InPersonSessionStatus.ACCEPTED,
];

/**
 * Sessão presencial (#414, Pn-32 a 32e). A equipe conduz o treino da aluna no
 * próprio celular; a escrita na conta dela é por **aceite daquela sessão**, e não
 * uma permissão nova e permanente (decisão da issue, ADR 026 atualizada).
 *
 * - Toda chamada da equipe passa pela porta única (`assertReadable` com
 *   `WORKOUT`): vínculo vivo, os dois lados ativos, especialidade e "vê só quem
 *   acompanha". Cada uma deixa a linha em `ProfessionalAccessLog`.
 * - As séries ficam em rascunho aqui até "Salvar"; só com `ACCEPTED` viram uma
 *   `WorkoutSession` sob o `userId` da aluna, com `recordedByUserId`.
 * - Recusar (ou revogar antes de salvar) apaga o rascunho.
 */
@Injectable()
export class InPersonSessionService {
  clock: () => Date = () => new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProfessionalAccessService,
    private readonly notifications: NotificationService,
    @Optional()
    @Inject(WORKOUT_FINISHED_HOOKS)
    private readonly finishedHooks: WorkoutFinishedHook[] = [],
  ) {}

  private readonly logger = new Logger(InPersonSessionService.name);

  /** Os planos da aluna para escolher a sessão (Pn-32: "Inferior v2 · sessão 2"). */
  async plans(professionalId: string, membershipId: string) {
    const userId = await this.access.assertReadable(
      professionalId,
      membershipId,
      ShareScope.WORKOUT,
      'in_person_plans',
    );
    const plans = await this.prisma.workoutPlan.findMany({
      where: { userId, kind: 'STRENGTH', exercises: { some: {} } },
      select: {
        id: true,
        name: true,
        _count: {
          select: { exercises: true, sessions: { where: { completedAt: { not: null } } } },
        },
      },
      orderBy: [{ position: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    });
    return plans.map((p) => ({
      id: p.id,
      name: p.name,
      exercises: p._count.exercises,
      nextSessionNumber: p._count.sessions + 1,
    }));
  }

  async start(
    professionalId: string,
    membershipId: string,
    input: StartInPersonInput,
  ): Promise<InPersonSessionView> {
    const studentUserId = await this.access.assertReadable(
      professionalId,
      membershipId,
      ShareScope.WORKOUT,
      'in_person_start',
    );
    await this.purgeExpired({ professionalId });
    const aberta = await this.prisma.inPersonSession.findFirst({
      where: { professionalId, membershipId, status: { in: ACTIVE } },
    });
    if (aberta) return this.view(aberta);

    // O plano vem do corpo: tem de ser da aluna da URL.
    const plan = await this.prisma.workoutPlan.findFirst({
      where: { id: input.planId, userId: studentUserId, kind: 'STRENGTH' },
      select: {
        id: true,
        name: true,
        exercises: { select: { exerciseId: true }, orderBy: { order: 'asc' } },
        _count: { select: { sessions: { where: { completedAt: { not: null } } } } },
      },
    });
    if (!plan || plan.exercises.length === 0) throw new NotFoundException('Plano não encontrado');

    const membership = await this.prisma.groupMembership.findUniqueOrThrow({
      where: { id: membershipId },
      select: { groupId: true },
    });
    const agora = this.clock();
    const draft: Draft = { exerciseIds: plan.exercises.map((e) => e.exerciseId), sets: [] };
    const row = await this.prisma.inPersonSession.create({
      data: {
        groupId: membership.groupId,
        membershipId,
        studentUserId,
        professionalId,
        planId: plan.id,
        planName: plan.name,
        sessionNumber: plan._count.sessions + 1,
        expiresAt: new Date(agora.getTime() + IN_PERSON_ACCEPT_WINDOW_MS),
        lastNotifiedAt: agora,
        startedAt: agora,
        draft: draft as Prisma.InputJsonValue,
      },
    });
    await this.notifyStudent(row);
    return this.view(row);
  }

  async get(
    professionalId: string,
    membershipId: string,
    id: string,
  ): Promise<InPersonSessionView> {
    await this.access.assertReadable(
      professionalId,
      membershipId,
      ShareScope.WORKOUT,
      'in_person_view',
    );
    return this.view(await this.own(professionalId, membershipId, id));
  }

  /** "Reenviar aviso" (Pn-32b). */
  async remind(professionalId: string, membershipId: string, id: string) {
    await this.access.assertReadable(
      professionalId,
      membershipId,
      ShareScope.WORKOUT,
      'in_person_remind',
    );
    const row = await this.own(professionalId, membershipId, id);
    const agora = this.clock();
    if (row.status !== InPersonSessionStatus.PENDING || row.expiresAt <= agora) {
      throw new ConflictException('Este pedido não está mais aguardando o aceite.');
    }
    if (agora.getTime() - row.lastNotifiedAt.getTime() < REMIND_EVERY_MS) {
      return { reminded: false };
    }
    // O prazo recomeça com o aviso novo.
    const updated = await this.prisma.inPersonSession.update({
      where: { id },
      data: {
        lastNotifiedAt: agora,
        expiresAt: new Date(agora.getTime() + IN_PERSON_ACCEPT_WINDOW_MS),
      },
    });
    await this.notifyStudent(updated);
    return { reminded: true };
  }

  /** Grava (ou corrige, pela `key`) uma série do rascunho. Vale antes do aceite. */
  async saveSet(
    professionalId: string,
    membershipId: string,
    id: string,
    input: InPersonSetInput,
  ): Promise<InPersonSessionView> {
    await this.access.assertReadable(
      professionalId,
      membershipId,
      ShareScope.WORKOUT,
      'in_person_set',
    );
    const row = await this.ownActive(professionalId, membershipId, id);
    const draft = parseDraft(row.draft);
    if (!draft.exerciseIds?.includes(input.exerciseId)) {
      throw new BadRequestException('Este exercício não está nesta sessão.');
    }
    const set: InPersonDraftSet = {
      key: input.key,
      exerciseId: input.exerciseId,
      weightKg: input.weightKg ?? null,
      reps: input.reps,
      at: this.clock().toISOString(),
    };
    const sets = draft.sets ?? [];
    const i = sets.findIndex((s) => s.key === input.key);
    if (i >= 0) sets[i] = set;
    else sets.push(set);
    return this.view(await this.writeDraft(id, { ...draft, sets }));
  }

  async deleteSet(
    professionalId: string,
    membershipId: string,
    id: string,
    key: string,
  ): Promise<InPersonSessionView> {
    await this.access.assertReadable(
      professionalId,
      membershipId,
      ShareScope.WORKOUT,
      'in_person_set',
    );
    const row = await this.ownActive(professionalId, membershipId, id);
    const draft = parseDraft(row.draft);
    const sets = (draft.sets ?? []).filter((s) => s.key !== key);
    return this.view(await this.writeDraft(id, { ...draft, sets }));
  }

  /** A equipe desiste: o rascunho some, e a aluna não vê mais o pedido. */
  async cancel(professionalId: string, membershipId: string, id: string) {
    await this.own(professionalId, membershipId, id);
    await this.prisma.inPersonSession.updateMany({
      where: { id, professionalId, status: { in: ACTIVE } },
      data: { status: InPersonSessionStatus.CANCELED, draft: {}, answeredAt: this.clock() },
    });
    return { canceled: true };
  }

  /**
   * "Salvar e enviar à Ana" (Pn-32e). Só com o aceite: vira um treino concluído
   * da aluna, com a autoria. A nota vai como o comentário da equipe na sessão
   * (Pn-35, #399), que a aluna vê no treino.
   */
  async finish(
    professionalId: string,
    membershipId: string,
    id: string,
    input: FinishInPersonInput,
  ): Promise<InPersonFinishView> {
    await this.access.assertReadable(
      professionalId,
      membershipId,
      ShareScope.WORKOUT,
      'in_person_save',
    );
    const row = await this.ownActive(professionalId, membershipId, id);
    if (row.status !== InPersonSessionStatus.ACCEPTED || !row.acceptedAt) {
      throw new ConflictException(
        'A aluna ainda não aceitou: nada entra no histórico dela sem o aceite.',
      );
    }
    const draft = parseDraft(row.draft);
    const sets = draft.sets ?? [];
    if (sets.length === 0)
      throw new BadRequestException('Registre ao menos uma série antes de salvar.');

    const records = await this.records(row.studentUserId, sets);
    const agora = this.clock();
    const plan = row.planId
      ? await this.prisma.workoutPlan.findFirst({
          where: { id: row.planId, userId: row.studentUserId },
          select: { id: true },
        })
      : null;
    const numero = new Map<number, number>();
    const note = input.note?.trim();
    const acceptedAt = row.acceptedAt;

    const workoutSessionId = await this.prisma.$transaction(async (tx) => {
      // Reserva a sessão antes de gravar: dois "Salvar" juntos não viram dois treinos.
      const reservada = await tx.inPersonSession.updateMany({
        where: { id, status: InPersonSessionStatus.ACCEPTED },
        data: { status: InPersonSessionStatus.SAVED, answeredAt: agora },
      });
      if (reservada.count === 0) throw new ConflictException('Esta sessão já foi salva.');
      const session = await tx.workoutSession.create({
        data: {
          userId: row.studentUserId,
          planId: plan?.id ?? null,
          fromPlan: row.planId !== null,
          planName: row.planName,
          startedAt: row.startedAt,
          completedAt: agora,
          serverCompletedAt: agora,
          recordedByUserId: professionalId,
          inPersonConfirmedAt: acceptedAt,
          sets: {
            create: sets.map((s) => {
              const n = (numero.get(s.exerciseId) ?? 0) + 1;
              numero.set(s.exerciseId, n);
              return {
                exerciseId: s.exerciseId,
                setNumber: n,
                weightKg: s.weightKg,
                reps: s.reps,
                clientKey: `in-person:${s.key}`.slice(0, 64),
              };
            }),
          },
        },
        select: { id: true },
      });
      if (note) {
        await tx.sessionFeedback.create({
          data: {
            sessionId: session.id,
            groupId: row.groupId,
            authorId: professionalId,
            body: note.slice(0, 500),
          },
        });
      }
      await tx.inPersonSession.update({
        where: { id },
        data: { workoutSessionId: session.id, draft: {} },
      });
      return session.id;
    });

    // Conquistas na hora (#382), como num treino normal. Falhar não desfaz o treino.
    await runWorkoutFinishedHooks(this.finishedHooks, row.studentUserId, this.logger);
    return {
      workoutSessionId,
      acceptedAt,
      durationMinutes: Math.max(
        1,
        Math.round((agora.getTime() - row.startedAt.getTime()) / 60_000),
      ),
      exercises: new Set(sets.map((s) => s.exerciseId)).size,
      sets: sets.length,
      records,
    };
  }

  // ── Lado da aluna ────────────────────────────────────────────────────────

  /** Os pedidos que esperam a resposta dela (o toque no aviso abre o primeiro). */
  async pendingForStudent(userId: string): Promise<InPersonRequestView[]> {
    await this.purgeExpired({ studentUserId: userId });
    const rows = await this.prisma.inPersonSession.findMany({
      where: {
        studentUserId: userId,
        status: InPersonSessionStatus.PENDING,
        expiresAt: { gt: this.clock() },
      },
      include: { professional: { select: { name: true } }, group: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.requestView(r));
  }

  async getForStudent(userId: string, id: string): Promise<InPersonRequestView> {
    await this.purgeExpired({ id });
    const row = await this.prisma.inPersonSession.findFirst({
      where: { id, studentUserId: userId },
      include: { professional: { select: { name: true } }, group: { select: { name: true } } },
    });
    if (!row) throw new NotFoundException(NOT_FOUND);
    return this.requestView(row);
  }

  async accept(userId: string, id: string): Promise<InPersonRequestView> {
    await this.purgeExpired({ id });
    const row = await this.prisma.inPersonSession.findFirst({
      where: { id, studentUserId: userId },
    });
    if (!row) throw new NotFoundException(NOT_FOUND);
    const agora = this.clock();
    if (row.status !== InPersonSessionStatus.PENDING || row.expiresAt <= agora) {
      throw new ConflictException('Este pedido venceu ou já foi respondido.');
    }
    const r = await this.prisma.inPersonSession.updateMany({
      where: { id, studentUserId: userId, status: InPersonSessionStatus.PENDING },
      data: { status: InPersonSessionStatus.ACCEPTED, acceptedAt: agora, answeredAt: agora },
    });
    if (r.count === 0) throw new ConflictException('Este pedido já foi respondido.');
    return this.getForStudent(userId, id);
  }

  /** Recusar, ou revogar o aceite antes de salvar: o rascunho some (decisão da issue). */
  async decline(userId: string, id: string): Promise<InPersonRequestView> {
    const r = await this.prisma.inPersonSession.updateMany({
      where: { id, studentUserId: userId, status: { in: ACTIVE } },
      data: { status: InPersonSessionStatus.DECLINED, answeredAt: this.clock(), draft: {} },
    });
    if (r.count === 0) {
      const existe = await this.prisma.inPersonSession.count({
        where: { id, studentUserId: userId },
      });
      if (!existe) throw new NotFoundException(NOT_FOUND);
      throw new ConflictException('Esta sessão já foi salva ou encerrada.');
    }
    return this.getForStudent(userId, id);
  }

  // ── Internos ─────────────────────────────────────────────────────────────

  /**
   * A sessão desta pessoa da equipe. Vencida é limpa aqui mesmo e tratada como
   * inexistente: o rascunho de quem não aceitou não fica legível.
   */
  private async own(professionalId: string, membershipId: string, id: string) {
    await this.purgeExpired({ id });
    const row = await this.prisma.inPersonSession.findFirst({
      where: { id, professionalId, membershipId },
    });
    if (!row || this.expired(row)) throw new NotFoundException(NOT_FOUND);
    return row;
  }

  private expired(row: Pick<InPersonSession, 'status' | 'expiresAt' | 'startedAt'>): boolean {
    const agora = this.clock().getTime();
    return (
      (row.status === InPersonSessionStatus.PENDING && row.expiresAt.getTime() <= agora) ||
      row.startedAt.getTime() + IN_PERSON_DRAFT_TTL_MS <= agora
    );
  }

  /**
   * Grava o rascunho só se a sessão segue ativa e no prazo: uma recusa ou um
   * "Salvar" no meio não recebe o rascunho de volta.
   */
  private async writeDraft(id: string, draft: Draft): Promise<InPersonSession> {
    const agora = this.clock();
    const r = await this.prisma.inPersonSession.updateMany({
      where: {
        id,
        status: { in: ACTIVE },
        startedAt: { gt: new Date(agora.getTime() - IN_PERSON_DRAFT_TTL_MS) },
        OR: [{ status: InPersonSessionStatus.ACCEPTED }, { expiresAt: { gt: agora } }],
      },
      data: { draft: draft as unknown as Prisma.InputJsonValue },
    });
    if (r.count === 0) {
      throw new ConflictException('Esta sessão foi recusada, salva ou venceu.');
    }
    return this.prisma.inPersonSession.findUniqueOrThrow({ where: { id } });
  }

  private async ownActive(professionalId: string, membershipId: string, id: string) {
    const row = await this.own(professionalId, membershipId, id);
    if (!ACTIVE.includes(row.status)) {
      throw new ConflictException('Esta sessão já foi salva, recusada ou encerrada.');
    }
    if (row.startedAt.getTime() + IN_PERSON_DRAFT_TTL_MS <= this.clock().getTime()) {
      throw new ConflictException('Esta sessão venceu: o rascunho só vale por 24 horas.');
    }
    return row;
  }

  /**
   * Pedido vencido sem aceite e rascunho com mais de 24 h somem do banco: a
   * equipe não guarda o treino de alguém que não aceitou. Roda na entrada de
   * quem usa (sem job), por pessoa.
   */
  async purgeExpired(
    where: { id?: string; professionalId?: string; studentUserId?: string } = {},
    agora: Date = this.clock(),
  ): Promise<number> {
    const r = await this.prisma.inPersonSession.updateMany({
      where: {
        ...where,
        status: { in: ACTIVE },
        OR: [
          { status: InPersonSessionStatus.PENDING, expiresAt: { lte: agora } },
          { startedAt: { lte: new Date(agora.getTime() - IN_PERSON_DRAFT_TTL_MS) } },
        ],
      },
      data: { status: InPersonSessionStatus.CANCELED, draft: {} },
    });
    return r.count;
  }

  private async notifyStudent(row: InPersonSession) {
    const pro = await this.prisma.user.findUniqueOrThrow({
      where: { id: row.professionalId },
      select: { name: true },
    });
    this.notifications.notify([row.studentUserId], {
      kind: NotificationKind.COMMUNITY,
      title: 'Sessão presencial',
      body: `${firstName(pro.name)} quer registrar esta sessão na sua conta.`,
      url: `/in-person/${row.id}`,
    });
  }

  /** Recorde: a maior carga desta sessão acima da maior que a aluna já tinha. */
  private async records(userId: string, sets: InPersonDraftSet[]) {
    const melhores = new Map<number, InPersonDraftSet>();
    for (const s of sets) {
      if (s.weightKg == null) continue;
      const atual = melhores.get(s.exerciseId);
      if (!atual || s.weightKg > atual.weightKg!) melhores.set(s.exerciseId, s);
    }
    if (melhores.size === 0) return [];
    const antes = await this.prisma.sessionSet.groupBy({
      by: ['exerciseId'],
      where: {
        exerciseId: { in: [...melhores.keys()] },
        session: { userId },
        weightKg: { not: null },
      },
      _max: { weightKg: true },
    });
    const maxAntes = new Map(antes.map((a) => [a.exerciseId, a._max.weightKg ?? 0]));
    const nomes = new Map(
      (
        await this.prisma.exercise.findMany({
          where: { id: { in: [...melhores.keys()] } },
          select: { id: true, name: true },
        })
      ).map((e) => [e.id, e.name]),
    );
    return [...melhores.values()]
      .filter((s) => maxAntes.has(s.exerciseId) && s.weightKg! > maxAntes.get(s.exerciseId)!)
      .map((s) => ({
        exerciseId: s.exerciseId,
        name: nomes.get(s.exerciseId) ?? '',
        weightKg: s.weightKg!,
        reps: s.reps,
      }));
  }

  private requestView(
    r: InPersonSession & { professional: { name: string }; group: { name: string } },
  ): InPersonRequestView {
    return {
      id: r.id,
      status: r.status,
      professionalName: firstName(r.professional.name),
      groupName: r.group.name,
      planName: r.planName,
      sessionNumber: r.sessionNumber,
      expiresAt: r.expiresAt,
      acceptedAt: r.acceptedAt,
    };
  }

  private async view(row: InPersonSession): Promise<InPersonSessionView> {
    const draft = parseDraft(row.draft);
    const ids = draft.exerciseIds ?? [];
    const [membership, pro, planExercises, ultimas] = await Promise.all([
      this.prisma.groupMembership.findUniqueOrThrow({
        where: { id: row.membershipId },
        select: { displayName: true, user: { select: COMMUNITY_NAME_USER_SELECT } },
      }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: row.professionalId },
        select: { name: true },
      }),
      row.planId
        ? this.prisma.workoutPlanExercise.findMany({
            where: { planId: row.planId, plan: { userId: row.studentUserId } },
            include: { exercise: { select: { name: true, instructions: true } } },
          })
        : Promise.resolve([]),
      // Só a última série da própria aluna em cada exercício, nunca de outra pessoa.
      this.prisma.sessionSet.findMany({
        where: {
          exerciseId: { in: ids },
          session: { userId: row.studentUserId, completedAt: { not: null } },
          weightKg: { not: null },
        },
        select: { exerciseId: true, weightKg: true, reps: true },
        orderBy: { session: { startedAt: 'desc' } },
        distinct: ['exerciseId'],
      }),
    ]);
    const nomes =
      planExercises.length === ids.length
        ? null
        : new Map(
            (
              await this.prisma.exercise.findMany({
                where: { id: { in: ids } },
                select: { id: true, name: true, instructions: true },
              })
            ).map((e) => [e.id, e]),
          );
    const porId = new Map(planExercises.map((p) => [p.exerciseId, p]));
    const ultimaDe = new Map(ultimas.map((s) => [s.exerciseId, s]));
    return {
      id: row.id,
      status: row.status,
      studentName: communityName(membership),
      professionalName: firstName(pro.name),
      planName: row.planName,
      sessionNumber: row.sessionNumber,
      startedAt: row.startedAt,
      expiresAt: row.expiresAt,
      acceptedAt: row.acceptedAt,
      workoutSessionId: row.workoutSessionId,
      exercises: ids.map((exerciseId) => {
        const p = porId.get(exerciseId);
        const ex = p?.exercise ?? nomes?.get(exerciseId);
        return {
          exerciseId,
          name: ex?.name ?? 'Exercício',
          targetSets: p?.targetSets ?? 3,
          targetReps: p?.targetReps ?? '10',
          restSeconds: p?.restSeconds ?? null,
          startLoadKg: p?.startLoadKg ?? null,
          notes: p?.notes ?? null,
          tip: ex?.instructions[0] ?? null,
          lastWeightKg: ultimaDe.get(exerciseId)?.weightKg ?? null,
          lastReps: ultimaDe.get(exerciseId)?.reps ?? null,
        };
      }),
      sets: draft.sets ?? [],
    };
  }
}

function parseDraft(raw: Prisma.JsonValue): Draft {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw as Draft;
}
