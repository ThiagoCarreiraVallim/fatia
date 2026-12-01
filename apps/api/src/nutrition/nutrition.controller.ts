import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators/current-user.decorator';
import { InferenceThrottlerGuard } from './inference-throttler.guard';
import { FoodService } from './food.service';
import { MealRecognitionService } from './meal-recognition.service';
import { LabelReadingService } from './label-reading.service';
import { AiAccessService } from '../ai/ai-access.service';
import { OffFoodService, atribuicaoDoOff } from './off-food.service';
import { MealService } from './meal.service';
import { MealItemService } from './meal-item.service';
import { NutritionSummaryService } from './nutrition-summary.service';
import { UserGoalsService } from './user-goals.service';
import { NutrientTargetService } from './nutrient-target.service';
import {
  CreateCustomFoodDto,
  CreateFoodPortionDto,
  ListFoodShortcutsDto,
  SearchFoodDto,
  UpdateCustomFoodDto,
} from './dto/food.dto';
import { FoodShortcutsService } from './food-shortcuts.service';
import { FoodPortionService } from './food-portion.service';
import { MealCopyService } from './meal-copy.service';
import { MealTemplateService } from './meal-template.service';
import {
  CopyDayDto,
  CopyMealDto,
  CreateMealTemplateDto,
  LogMealTemplateDto,
} from './dto/meal-template.dto';
import {
  CreateMealDto,
  ListMealsDto,
  MealItemInputDto,
  UpdateMealDto,
  UpdateMealItemDto,
} from './dto/meal.dto';
import { UpsertGoalsDto } from './dto/goals.dto';
import { SuggestGoalsDto } from './dto/onboarding.dto';
import { OnboardingService } from './onboarding.service';
import { UpsertNutrientTargetDto } from './dto/nutrient-target.dto';

/**
 * Teto de reconhecimentos por usuário e janela (#139).
 *
 * Cada chamada custa uma inferência de visão que a Fatia paga, e o
 * reconhecimento é um gesto humano: fotografar, esperar de 20 a 100 s, conferir
 * e confirmar. Cinco por minuto é folgado para quem está registrando uma
 * refeição e barra o laço automatizado, que é o caso que importa. Não substitui
 * a cota da #135 — corta o abuso trivial, não atribui custo.
 */
const TETO_DE_INFERENCIA = 5;
const TETO_DE_INFERENCIA_MS = 60_000;

/** O corpo `text/plain` das rotas de foto (prato e rótulo) → bytes. */
function photoFromBody(corpo: unknown): Buffer {
  if (typeof corpo !== 'string' || corpo.trim() === '') {
    throw new BadRequestException('Envie a foto em base64 no corpo, com Content-Type: text/plain.');
  }
  // `base64` no `Buffer.from` do Node ignora caractere inválido em silêncio, e
  // uma string truncada viraria bytes que não são JPEG — recusados adiante com
  // uma mensagem errada. A validação explícita dá o erro certo.
  if (!/^[A-Za-z0-9+/\s]+={0,2}$/.test(corpo)) {
    throw new BadRequestException('O corpo não é base64 válido.');
  }
  return Buffer.from(corpo, 'base64');
}

@Controller('nutrition')
export class NutritionController {
  constructor(
    private readonly foods: FoodService,
    private readonly off: OffFoodService,
    private readonly meals: MealService,
    private readonly mealItems: MealItemService,
    private readonly summary: NutritionSummaryService,
    private readonly goals: UserGoalsService,
    private readonly nutrientTargets: NutrientTargetService,
    private readonly recognition: MealRecognitionService,
    private readonly acesso: AiAccessService,
    private readonly shortcuts: FoodShortcutsService,
    private readonly portions: FoodPortionService,
    private readonly copies: MealCopyService,
    private readonly templates: MealTemplateService,
    private readonly onboarding: OnboardingService,
    private readonly labels: LabelReadingService,
  ) {}

  // -------- Reconhecimento por foto (#139) --------

  /**
   * Se a entrada por foto deve aparecer na interface.
   *
   * Existe para que a funcionalidade **suma** onde não há agente configurado, em
   * vez de aparecer e falhar: um botão que sempre erra é pior que um botão que
   * não existe. `allowed`/`reason` são desta pessoa (ADR 024): no Free o botão
   * aparece com cadeado e leva ao "Meu plano".
   */
  @Get('photo-recognition')
  async photoRecognitionStatus(@CurrentUser() user: CurrentUserPayload) {
    const available = await this.recognition.isAvailable();
    return { available, ...(await this.acesso.motivo(user.id, available)) };
  }

  /**
   * Foto de refeição → alimentos candidatos. Não grava refeição; guarda a foto
   * só com "Guardar as fotos das refeições" ligado (ADR 038), à espera do
   * `POST /meals` com `photoFileId`.
   *
   * O corpo é a foto em **base64, com `Content-Type: text/plain`**, e não JSON.
   * O motivo é mecânico: o parser de JSON do Nest é global e tem teto de 100 kB;
   * elevá-lo elevaria para todas as rotas do produto. `text/plain` passa intocado
   * por ele e é parseado por um middleware com teto próprio — ver
   * `nutrition.module.ts`.
   *
   * A resposta é sugestão, não refeição: quem grava é `POST /meals`, depois da
   * tela de confirmação. Ver `meal-recognition.service.ts`.
   */
  @Post('meals/recognize')
  @UseGuards(InferenceThrottlerGuard)
  @Throttle({ default: { ttl: TETO_DE_INFERENCIA_MS, limit: TETO_DE_INFERENCIA } })
  async recognizeMealPhoto(@CurrentUser() user: CurrentUserPayload, @Body() corpo: unknown) {
    return this.recognition.recognize(user.id, photoFromBody(corpo));
  }

  /**
   * Foto da tabela nutricional → valores para conferir (#375). **Não grava
   * nada e não guarda a foto** (ADR 038, item 4): o alimento só nasce quando a
   * pessoa salva o formulário (`POST foods`). Mesmo corpo, mesmo portão de plano
   * e cota e mesmo teto de chamadas da foto do prato.
   */
  @Post('foods/label')
  @HttpCode(200)
  @UseGuards(InferenceThrottlerGuard)
  @Throttle({ default: { ttl: TETO_DE_INFERENCIA_MS, limit: TETO_DE_INFERENCIA } })
  readLabel(@CurrentUser() user: CurrentUserPayload, @Body() corpo: unknown) {
    return this.labels.read(user.id, photoFromBody(corpo));
  }

  // -------- Foods --------
  @Get('foods')
  searchFoods(@CurrentUser() user: CurrentUserPayload, @Query() q: SearchFoodDto) {
    return this.foods.search(user.id, q);
  }

  @Get('foods/groups')
  listGroups() {
    return this.foods.listGroups();
  }

  /** Favoritos e recentes da busca — antes de `foods/:id`, que engoliria o "mine". */
  @Get('foods/mine')
  listFoodShortcuts(@CurrentUser() user: CurrentUserPayload, @Query() q: ListFoodShortcutsDto) {
    return this.shortcuts.list(user.id, q);
  }

  /** Os alimentos que a pessoa cadastrou — também antes de `foods/:id`. */
  @Get('foods/custom')
  listCustomFoods(@CurrentUser() user: CurrentUserPayload) {
    return this.foods.listCustom(user.id);
  }

  @Put('foods/:id/favorite')
  @HttpCode(204)
  favoriteFood(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.shortcuts.setFavorite(user.id, id, true);
  }

  @Delete('foods/:id/favorite')
  @HttpCode(204)
  unfavoriteFood(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.shortcuts.setFavorite(user.id, id, false);
  }

  // -------- Medidas caseiras --------

  @Get('foods/:id/portions')
  listPortions(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.portions.list(user.id, id);
  }

  @Post('foods/:id/portions')
  createPortion(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateFoodPortionDto,
  ) {
    return this.portions.create(user.id, id, dto);
  }

  @Delete('portions/:id')
  @HttpCode(204)
  deletePortion(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.portions.remove(user.id, id);
  }

  /**
   * Consulta um produto embalado pelo código de barras (#140, ADR 017).
   *
   * **Primeiro os alimentos próprios da pessoa** (#375): o código que ela ligou
   * a um alimento seu (`Food.barcode`) responde `status: 'own'` sem consultar o
   * Open Food Facts. Só os dela — o de outra conta não é achado. Fora isso, o
   * que vai para o OFF é só o código escaneado, sem nada do usuário.
   *
   * O resultado do OFF **não é persistido** (ADR 017): só vira alimento quando a
   * pessoa salva um alimento próprio.
   */
  @Get('foods/barcode/:code')
  async lookupBarcode(@CurrentUser() user: CurrentUserPayload, @Param('code') code: string) {
    const own = await this.foods.findByBarcode(user.id, code);
    if (own) return { status: 'own' as const, food: own };

    const resultado = await this.off.lookup(code);

    switch (resultado.status) {
      case 'invalid_barcode':
        throw new BadRequestException('Código de barras inválido.');
      case 'not_found':
        throw new NotFoundException('Barcode not found');
      case 'unavailable':
        // 503 e não 404: "não respondeu" convida a tentar de novo, "não existe"
        // manda cadastrar à mão um produto que o OFF talvez conheça.
        throw new ServiceUnavailableException('O Open Food Facts não respondeu. Tente de novo.');
      default:
        return { ...resultado, attribution: atribuicaoDoOff(code) };
    }
  }

  @Get('foods/:id')
  getFood(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.foods.get(user.id, id);
  }

  @Post('foods')
  createCustomFood(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateCustomFoodDto) {
    return this.foods.createCustom(user.id, dto);
  }

  @Patch('foods/:id')
  updateCustomFood(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCustomFoodDto,
  ) {
    return this.foods.updateCustom(user.id, id, dto);
  }

  @Delete('foods/:id')
  @HttpCode(204)
  deleteCustomFood(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.foods.deleteCustom(user.id, id);
  }

  // -------- Meals --------
  @Get('meals')
  listMeals(@CurrentUser() user: CurrentUserPayload, @Query() q: ListMealsDto) {
    return this.meals.list(user.id, q, user.timezone);
  }

  @Post('meals')
  createMeal(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateMealDto) {
    return this.meals.create(user.id, dto);
  }

  /** A refeição com a foto, quando guardada: URL assinada de curta duração (ADR 038). */
  @Get('meals/:id')
  getMeal(@CurrentUser() user: CurrentUserPayload, @Param('id') id: string) {
    return this.meals.findWithPhoto(user.id, id);
  }

  /** "Apagar só a foto" (#374): o arquivo some e a refeição fica com os números. */
  @Delete('meals/:id/photo')
  deleteMealPhoto(@CurrentUser() user: CurrentUserPayload, @Param('id') id: string) {
    return this.meals.deletePhoto(user.id, id);
  }

  @Patch('meals/:id')
  updateMeal(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateMealDto,
  ) {
    return this.meals.update(user.id, id, dto);
  }

  @Delete('meals/:id')
  @HttpCode(204)
  deleteMeal(@CurrentUser() user: CurrentUserPayload, @Param('id') id: string) {
    return this.meals.delete(user.id, id);
  }

  // -------- Copiar refeição e dia --------
  @Post('meals/:id/copy')
  copyMeal(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') id: string,
    @Body() dto: CopyMealDto,
  ) {
    return this.copies.copyMeal(user.id, id, dto, user.timezone);
  }

  @Post('days/copy')
  copyDay(@CurrentUser() user: CurrentUserPayload, @Body() dto: CopyDayDto) {
    return this.copies.copyDay(user.id, dto.fromDate, dto.toDate, user.timezone);
  }

  // -------- Refeições salvas --------
  @Get('meal-templates')
  listMealTemplates(@CurrentUser() user: CurrentUserPayload) {
    return this.templates.list(user.id);
  }

  @Post('meal-templates')
  createMealTemplate(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateMealTemplateDto) {
    return this.templates.create(user.id, dto);
  }

  @Delete('meal-templates/:id')
  @HttpCode(204)
  deleteMealTemplate(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.templates.remove(user.id, id);
  }

  @Post('meal-templates/:id/log')
  logMealTemplate(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LogMealTemplateDto,
  ) {
    return this.templates.log(user.id, id, dto);
  }

  // -------- MealItems --------
  @Post('meals/:id/items')
  addItem(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') mealId: string,
    @Body() dto: MealItemInputDto,
  ) {
    return this.mealItems.add(user.id, mealId, dto);
  }

  @Patch('meal-items/:id')
  updateItem(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id') id: string,
    @Body() dto: UpdateMealItemDto,
  ) {
    return this.mealItems.update(user.id, id, dto);
  }

  @Delete('meal-items/:id')
  @HttpCode(204)
  deleteItem(@CurrentUser() user: CurrentUserPayload, @Param('id') id: string) {
    return this.mealItems.delete(user.id, id);
  }

  // -------- Summary & Goals --------
  @Get('summary')
  daySummary(@CurrentUser() user: CurrentUserPayload, @Query('date') date: string) {
    return this.summary.getDayView(user.id, date, user.timezone);
  }

  @Get('history')
  history(@CurrentUser() user: CurrentUserPayload, @Query('days') daysStr?: string) {
    const days = Math.max(1, Math.min(90, Number(daysStr ?? 7)));
    return this.summary.getHistory(user.id, days, user.timezone);
  }

  @Get('goals')
  getGoals(@CurrentUser() user: CurrentUserPayload) {
    return this.goals.get(user.id);
  }

  @Put('goals')
  async upsertGoals(@CurrentUser() user: CurrentUserPayload, @Body() dto: UpsertGoalsDto) {
    return (await this.goals.upsert(user.id, dto)).goals;
  }

  /** Só calcula; não grava. O que faltar no corpo vem do perfil e da última pesagem. */
  @Post('goals/suggestion')
  @HttpCode(200)
  suggestGoals(@CurrentUser() user: CurrentUserPayload, @Body() dto: SuggestGoalsDto) {
    return this.onboarding.suggest(user.id, dto, user.timezone);
  }

  // -------- Nutrient targets (metas personalizadas, ADR 009) --------
  @Get('nutrient-targets')
  listNutrientTargets(@CurrentUser() user: CurrentUserPayload) {
    return this.nutrientTargets.list(user.id);
  }

  @Put('nutrient-targets')
  upsertNutrientTarget(
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: UpsertNutrientTargetDto,
  ) {
    return this.nutrientTargets.upsert(user.id, dto);
  }

  @Delete('nutrient-targets/:key')
  deleteNutrientTarget(@CurrentUser() user: CurrentUserPayload, @Param('key') key: string) {
    return this.nutrientTargets.delete(user.id, key);
  }

  @Get('nutrient-summary')
  nutrientSummary(@CurrentUser() user: CurrentUserPayload, @Query('date') date: string) {
    return this.nutrientTargets.getNutrientSummary(user.id, date, user.timezone);
  }
}
