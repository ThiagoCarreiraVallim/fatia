import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { ExportTokenThrottlerGuard } from '../users/export-token-throttler.guard';
import { AssessmentService } from './assessment.service';
import {
  CompareAssessmentsQueryDto,
  CreateAssessmentDto,
  SubmitAssessmentDto,
} from './dto/assessment.dto';

/**
 * A avaliação física da própria pessoa (#383: Al-G2, G3, G3b e G4). Tudo do
 * `userId` de quem chama; a equipe lê pelas rotas de `sharing/`, com Corpo
 * liberado e a trilha.
 */
@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly assessments: AssessmentService) {}

  @Get()
  list(@CurrentUser() user: CurrentUserPayload) {
    return this.assessments.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateAssessmentDto) {
    return this.assessments.create(user.id, user.timezone, dto);
  }

  @Get('compare')
  compare(@CurrentUser() user: CurrentUserPayload, @Query() q: CompareAssessmentsQueryDto) {
    return this.assessments.compare(user.id, q.a, q.b);
  }

  /** O link de 10 minutos do PDF: abre no navegador do celular, sem sessão. */
  @Get('compare/pdf')
  comparePdf(@CurrentUser() user: CurrentUserPayload, @Query() q: CompareAssessmentsQueryDto) {
    return this.assessments.pdfLink(user.id, q.a, q.b);
  }

  @Get('requests')
  requests(@CurrentUser() user: CurrentUserPayload) {
    return this.assessments.myRequests(user.id);
  }

  @Get('requests/:id')
  request(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.assessments.myRequest(user.id, id);
  }

  @Post('requests/:id/submit')
  submit(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SubmitAssessmentDto,
  ) {
    return this.assessments.submit(user.id, user.timezone, id, dto);
  }

  @Get(':id')
  get(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.assessments.get(user.id, id);
  }

  /** Aceitar a avaliação que a equipe registrou junto. */
  @Post(':id/confirm')
  confirm(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.assessments.confirm(user.id, user.timezone, id);
  }

  @Delete(':id')
  remove(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.assessments.remove(user.id, id);
  }
}

/**
 * A baixa do PDF pelo link (#383). Público de propósito, como o da exportação:
 * o link abre no navegador do celular, onde não há sessão. Quem autoriza é o
 * token de 10 minutos; o da equipe passa de novo pela porta de leitura.
 */
@Controller('assessments/pdf')
export class AssessmentPdfController {
  constructor(private readonly assessments: AssessmentService) {}

  @Public()
  @Get(':token')
  @UseGuards(ExportTokenThrottlerGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  async download(@Param('token') token: string, @Res() res: Response) {
    const { filename, body } = await this.assessments.pdfDownload(token);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    // Dado de saúde: nada de cache no caminho.
    res.setHeader('Cache-Control', 'no-store');
    res.send(body);
  }
}
