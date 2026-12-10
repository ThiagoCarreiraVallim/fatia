import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ExerciseGroup, LoadPrescription, SessionSet } from '@fatia/api-client';
import { ActiveExerciseCard } from '../active-exercise-card';
import { useRestTimer } from '../use-rest-timer';

vi.mock('@fatia/api-client', async () => {
  const actual = await vi.importActual<typeof import('@fatia/api-client')>('@fatia/api-client');
  return {
    ...actual,
    workoutApi: {
      ...actual.workoutApi,
      getLastSet: vi.fn(),
      getPersonalRecord: vi.fn(),
      getPrescription: vi.fn(),
      logSet: vi.fn(),
      updateSet: vi.fn(),
      deleteSet: vi.fn(),
    },
  };
});

import { workoutApi } from '@fatia/api-client';

const getLastSet = vi.mocked(workoutApi.getLastSet);
const getPersonalRecord = vi.mocked(workoutApi.getPersonalRecord);
const getPrescription = vi.mocked(workoutApi.getPrescription);
const logSet = vi.mocked(workoutApi.logSet);
const updateSet = vi.mocked(workoutApi.updateSet);
const deleteSet = vi.mocked(workoutApi.deleteSet);

const SESSION_ID = 'sessao-de-hoje';
const STARTED_AT = '2026-08-01T18:00:00.000Z';

function makeSet(partial: Partial<SessionSet> = {}): SessionSet {
  return {
    id: 'set-1',
    sessionId: SESSION_ID,
    exerciseId: 1,
    setNumber: 1,
    weightKg: null,
    reps: null,
    rpe: null,
    durationSeconds: null,
    distanceMeters: null,
    avgHeartRate: null,
    kcalBurned: null,
    notes: null,
    exercise: {
      id: 1,
      name: 'Supino reto',
      muscleGroup: 'peito',
      source: 'SEED',
      createdByUserId: null,
      primaryMuscles: [],
      secondaryMuscles: [],
      equipment: null,
      level: null,
      mechanic: null,
      instructions: [],
      youtubeVideoId: null,
      youtubeVideoIdPt: null,
    },
    ...partial,
  };
}

function makeGroup(partial: Partial<ExerciseGroup> = {}): ExerciseGroup {
  return {
    exerciseId: 1,
    exerciseName: 'Supino reto',
    isCardio: false,
    sets: [],
    isPlanned: true,
    targetSets: 3,
    targetReps: '8-12',
    ...partial,
  };
}

function makeClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

/** O descanso é da página; aqui um dono mínimo faz o papel dela. */
function Harness({
  group,
  onAskRpe,
}: {
  group: ExerciseGroup;
  onAskRpe: (set: SessionSet) => void;
}) {
  const rest = useRestTimer();
  return (
    <ActiveExerciseCard
      sessionId={SESSION_ID}
      sessionStartedAt={STARTED_AT}
      group={group}
      rest={rest}
      onFinishExercise={() => undefined}
      onAskRpe={onAskRpe}
    />
  );
}

function renderCard(
  group: ExerciseGroup = makeGroup(),
  client: QueryClient = makeClient(),
  onAskRpe: (set: SessionSet) => void = () => undefined,
) {
  return render(
    <QueryClientProvider client={client}>
      <Harness group={group} onAskRpe={onAskRpe} />
    </QueryClientProvider>,
  );
}

/**
 * Valor do campo, exato.
 *
 * Nada de `toHaveTextContent('0')` aqui: com string ele casa **substring**, e
 * `'100'.includes('0')` é verdadeiro — a asserção passaria justamente no caso
 * da #190, com o campo exibindo o recorde de 100 kg. Comparar o `textContent`
 * com `toBe` é o que faz o teste ter opinião sobre o número.
 */
function fieldValue(label: RegExp): string | null {
  return screen.getByRole('button', { name: label }).textContent;
}

const weightValue = () => fieldValue(/^Editar carga em quilos para Supino reto/);
const repsValue = () => fieldValue(/^Editar repetições para Supino reto/);
const increaseWeight = () =>
  screen.getByRole('button', { name: 'Aumentar carga em quilos para Supino reto' });

describe('ActiveExerciseCard', () => {
  beforeEach(() => {
    getLastSet.mockResolvedValue(null);
    getPersonalRecord.mockResolvedValue(null);
    getPrescription.mockResolvedValue({ status: 'insufficient_history' });
  });

  it('não pré-preenche a primeira série com o recorde pessoal', async () => {
    // O caso do #190: quem nunca fez o exercício fora desta sessão via o campo
    // abrir com a maior carga da vida dele.
    getPersonalRecord.mockResolvedValue({
      weightKg: 100,
      reps: 3,
      sessionDate: '2026-01-10T10:00:00.000Z',
    });
    renderCard();

    // O recorde continua visível como referência — é por ele que se sabe que a
    // query já respondeu e que, mesmo assim, o campo não o adotou.
    expect(await screen.findByText('recorde 100 kg × 3')).toBeInTheDocument();
    expect(weightValue()).toBe('0');
    expect(repsValue()).toBe('8');
  });

  it('aplica a referência que já está em cache na primeira pintura', () => {
    // Sair da tela do treino e voltar dentro do `gcTime` (5 min, o padrão) traz
    // o `last-set` do cache **antes** do primeiro render. Não há chegada
    // assíncrona para disparar o palpite: a passagem de montagem é a única
    // chance de aplicá-lo, e `weight` nasce de `lastSet?.weightKg ?? 0` = 0.
    //
    // É a armadilha da #187 no sítio mais caro do diff: semear o estado
    // anterior do ajuste durante o render com o palpite atual — a forma natural
    // de escrever a conversão — mata essa passagem, e o campo abre em 0 no lugar
    // da carga da sessão passada. Sem `await` de propósito: o que se afirma aqui
    // é o valor da **primeira** pintura.
    const reference = makeSet({ id: 'antigo', weightKg: 62.5, reps: 10 });
    getLastSet.mockResolvedValue(reference);
    const client = makeClient();
    client.setQueryData(['workout', 'last-set', 1, STARTED_AT], reference);

    renderCard(makeGroup(), client);

    expect(weightValue()).toBe('62,5');
    expect(repsValue()).toBe('10');
  });

  it('recorta o histórico no início da sessão em vez de filtrar no cliente', async () => {
    renderCard();
    await waitFor(() => expect(getLastSet).toHaveBeenCalledWith(1, STARTED_AT));
  });

  it('parte da última série do exercício na sessão anterior', async () => {
    getLastSet.mockResolvedValue(makeSet({ id: 'antigo', weightKg: 62.5, reps: 10 }));
    getPersonalRecord.mockResolvedValue({
      weightKg: 100,
      reps: 3,
      sessionDate: '2026-01-10T10:00:00.000Z',
    });
    renderCard();

    await waitFor(() => expect(weightValue()).toBe('62,5'));
    expect(repsValue()).toBe('10');
    expect(screen.getByText('Anterior: 62,5 kg')).toBeInTheDocument();
    expect(screen.queryByText(/Recorde/)).not.toBeInTheDocument();
  });

  it('mantém carga 0 vinda de exercício de peso corporal', async () => {
    getLastSet.mockResolvedValue(makeSet({ id: 'antigo', weightKg: 0, reps: 12 }));
    renderCard();

    await waitFor(() => expect(repsValue()).toBe('12'));
    expect(weightValue()).toBe('0');
    expect(screen.getByText('Anterior: 0 kg')).toBeInTheDocument();
  });

  it('registra carga 0 em vez de engoli-la como campo vazio', async () => {
    getLastSet.mockResolvedValue(makeSet({ id: 'antigo', weightKg: 0, reps: 12 }));
    logSet.mockResolvedValue(makeSet({ weightKg: 0, reps: 12 }));
    const user = userEvent.setup();
    renderCard();

    await waitFor(() => expect(repsValue()).toBe('12'));
    await user.click(screen.getByRole('button', { name: /concluir série/i }));

    await waitFor(() => expect(logSet).toHaveBeenCalledTimes(1));
    expect(logSet.mock.calls[0][1]).toMatchObject({ exerciseId: 1, weightKg: 0, reps: 12 });
  });

  it('herda a série anterior da própria sessão nas séries seguintes', async () => {
    getLastSet.mockResolvedValue(makeSet({ id: 'antigo', weightKg: 62.5, reps: 10 }));
    const group = makeGroup({ sets: [makeSet({ id: 'set-1', weightKg: 70, reps: 8 })] });
    renderCard(group);

    // A referência da sessão anterior chega e é ignorada pelo campo: quem manda
    // é a série já feita hoje.
    await waitFor(() => expect(screen.getByText('Anterior: 62,5 kg')).toBeInTheDocument());
    expect(weightValue()).toBe('70');
    expect(repsValue()).toBe('8');
  });

  it('parte da prescrição, e não da cópia da última série', async () => {
    getLastSet.mockResolvedValue(makeSet({ id: 'antigo', weightKg: 60, reps: 12 }));
    getPrescription.mockResolvedValue({
      status: 'ok',
      weightKg: 62.5,
      reps: 8,
      restSeconds: 90,
      basis: 'rpe',
      action: 'increase_load',
      capped: false,
    });
    renderCard();

    await waitFor(() => expect(weightValue()).toBe('62,5'));
    expect(repsValue()).toBe('8');
    // A referência da sessão anterior continua à vista: é dela que a prescrição
    // parte, e é por ela que se confere que o campo não copiou os 60 kg.
    expect(screen.getByText('Anterior: 60 kg')).toBeInTheDocument();
  });

  it('pede a prescrição para a faixa de repetições do plano', async () => {
    renderCard(makeGroup({ targetReps: '5' }));
    await waitFor(() => expect(getPrescription).toHaveBeenCalledWith(1, '5'));
  });

  it('a prescrição só preenche o campo: sem a linha "Sugestão" embaixo', async () => {
    getPrescription.mockResolvedValue({
      status: 'ok',
      weightKg: 62.5,
      reps: 8,
      restSeconds: 180,
      basis: 'reps',
      action: 'increase_load',
      capped: false,
    });
    renderCard();

    await waitFor(() => expect(weightValue()).toBe('62,5'));
    // O dono pediu a tela mais limpa: a prescrição já está no campo, e a
    // frase "Sugestão: … · RPE alto na última sessão" repetia o número.
    expect(screen.queryByText(/Sugestão/)).not.toBeInTheDocument();
    expect(screen.queryByText(/todas as séries fecharam a faixa/)).not.toBeInTheDocument();
  });

  it('o descanso só aparece depois da série, e com o tempo prescrito', async () => {
    getPrescription.mockResolvedValue({
      status: 'ok',
      weightKg: 62.5,
      reps: 8,
      restSeconds: 180,
      basis: 'reps',
      action: 'increase_load',
      capped: false,
    });
    logSet.mockResolvedValue(makeSet({ id: 'nova', weightKg: 62.5, reps: 8 }));
    const user = userEvent.setup();
    renderCard();

    await waitFor(() => expect(weightValue()).toBe('62,5'));
    // Parado, o descanso não ocupa a tela (prancha Al-T3): só a série a fazer.
    expect(screen.queryByRole('timer', { name: 'Descanso' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /concluir série/i }));

    // E o prescrito vale mais que o padrão de 90 s da tela.
    expect(await screen.findByRole('timer', { name: 'Descanso' })).toHaveTextContent('03:00');
    expect(screen.getByRole('button', { name: 'Pular descanso' })).toBeInTheDocument();
  });

  it('esconde a sugestão depois de a pessoa registrar série nesta sessão', async () => {
    getPrescription.mockResolvedValue({
      status: 'ok',
      weightKg: 62.5,
      reps: 8,
      restSeconds: 180,
      basis: 'rpe',
      action: 'increase_load',
      capped: false,
    });
    renderCard(makeGroup({ sets: [makeSet({ id: 'de-hoje', weightKg: 70, reps: 8 })] }));

    // A prescrição precisa ter chegado: sem essa âncora, a ausência do texto
    // poderia ser só a resposta atrasada.
    await waitFor(() => expect(getPrescription).toHaveBeenCalled());
    await act(async () => {});
    // O campo copia a série de hoje, que tem precedência no `prefillForNextSet`.
    // Manter "Sugestão: 62.5 kg × 8" logo abaixo contradiz o próprio campo.
    expect(weightValue()).toBe('70');
    expect(screen.queryByText(/Sugestão/)).not.toBeInTheDocument();
  });

  it('não mostra sugestão nenhuma quando o histórico é curto demais', async () => {
    getLastSet.mockResolvedValue(makeSet({ id: 'antigo', weightKg: 60, reps: 12 }));
    getPrescription.mockResolvedValue({ status: 'insufficient_history' });
    renderCard();

    // Volta a valer a série anterior — e nada é inventado na tela.
    await waitFor(() => expect(weightValue()).toBe('60'));
    expect(screen.queryByText(/Sugestão/)).not.toBeInTheDocument();
  });

  it('não deixa a prescrição sobrescrever o que a pessoa digitou', async () => {
    let resolvePrescription: (p: LoadPrescription) => void = () => undefined;
    getPrescription.mockReturnValue(
      new Promise<LoadPrescription>((resolve) => {
        resolvePrescription = resolve;
      }),
    );
    const user = userEvent.setup();
    renderCard();

    await user.click(increaseWeight());
    expect(weightValue()).toBe('2,5');

    await act(async () => {
      resolvePrescription({
        status: 'ok',
        weightKg: 62.5,
        reps: 8,
        restSeconds: 90,
        basis: 'rpe',
        action: 'increase_load',
        capped: false,
      });
    });

    expect(weightValue()).toBe('2,5');
  });

  it('não sobrescreve o que a pessoa digitou quando a referência chega depois', async () => {
    let resolveLastSet: (set: SessionSet | null) => void = () => undefined;
    getLastSet.mockReturnValue(
      new Promise<SessionSet | null>((resolve) => {
        resolveLastSet = resolve;
      }),
    );
    const user = userEvent.setup();
    renderCard();

    await user.click(increaseWeight());
    expect(weightValue()).toBe('2,5');

    resolveLastSet(makeSet({ id: 'antigo', weightKg: 62.5, reps: 10 }));

    await waitFor(() => expect(screen.getByText('Anterior: 62,5 kg')).toBeInTheDocument());
    expect(weightValue()).toBe('2,5');
  });
  it('registrar a série começa o descanso prescrito e pede o RPE dela', async () => {
    getPrescription.mockResolvedValue({
      status: 'ok',
      weightKg: 62.5,
      reps: 8,
      restSeconds: 180,
      basis: 'rpe',
      action: 'increase_load',
      capped: false,
    });
    const created = makeSet({ id: 'nova', weightKg: 62.5, reps: 8 });
    logSet.mockResolvedValue(created);
    const onAskRpe = vi.fn();
    const user = userEvent.setup();
    renderCard(makeGroup(), makeClient(), onAskRpe);

    await waitFor(() => expect(weightValue()).toBe('62,5'));
    // Parado, o descanso só se oferece para começar.
    expect(screen.queryByRole('button', { name: 'Pular descanso' })).toBeNull();

    await user.click(screen.getByRole('button', { name: /concluir série/i }));

    await waitFor(() => expect(onAskRpe).toHaveBeenCalledWith(created));
    expect(screen.getByRole('button', { name: 'Pular descanso' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Somar 15 segundos ao descanso' }),
    ).toBeInTheDocument();
  });

  it('os steppers nomeiam o exercício e não deixam a carga ficar negativa', async () => {
    const user = userEvent.setup();
    renderCard();
    await waitFor(() => expect(repsValue()).toBe('8'));

    await user.click(
      screen.getByRole('button', { name: 'Diminuir carga em quilos para Supino reto' }),
    );
    expect(weightValue()).toBe('0');

    await user.click(screen.getByRole('button', { name: 'Aumentar repetições para Supino reto' }));
    expect(repsValue()).toBe('9');
  });

  it('#485: a série da sessão corrigida não troca o que a pessoa já mexeu na série em andamento', async () => {
    const user = userEvent.setup();
    const client = makeClient();
    const first = makeSet({ id: 'de-hoje', weightKg: 70, reps: 8 });
    const view = renderCard(makeGroup({ sets: [first] }), client);
    await waitFor(() => expect(weightValue()).toBe('70'));

    await user.click(increaseWeight());
    expect(weightValue()).toBe('72,5');

    // A pessoa corrige a série 1 (ou o refetch traz outro número para ela).
    view.rerender(
      <QueryClientProvider client={client}>
        <Harness
          group={makeGroup({ sets: [{ ...first, weightKg: 75 }] })}
          onAskRpe={() => undefined}
        />
      </QueryClientProvider>,
    );
    expect(weightValue()).toBe('72,5');

    // Registrada a série 2, a 3 começa intocada e herda a que acabou de sair.
    view.rerender(
      <QueryClientProvider client={client}>
        <Harness
          group={makeGroup({
            sets: [
              { ...first, weightKg: 75 },
              makeSet({ id: 'segunda', setNumber: 2, weightKg: 72.5, reps: 7 }),
            ],
          })}
          onAskRpe={() => undefined}
        />
      </QueryClientProvider>,
    );
    expect(weightValue()).toBe('72,5');
    expect(repsValue()).toBe('7');
  });

  // #542 (o #485 do app): no celular, tocar num botão não tira o foco do
  // campo — o "Concluir série" preso embaixo é tocado com o teclado aberto, e o
  // número digitado tem de ir junto, e não o de antes.
  it('#542: o número digitado vale a cada tecla, sem precisar sair do campo', async () => {
    const created = makeSet({ id: 'nova', weightKg: 60, reps: 8 });
    logSet.mockResolvedValue(created);
    const user = userEvent.setup();
    renderCard();
    await waitFor(() => expect(weightValue()).toBe('0'));

    await user.click(screen.getByRole('button', { name: /^Editar carga em quilos/ }));
    const field = screen.getByRole('textbox', {
      name: 'Valor de carga em quilos para Supino reto',
    });
    fireEvent.change(field, { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: /concluir série/i }));

    await waitFor(() => expect(logSet).toHaveBeenCalled());
    expect(logSet.mock.calls[0]![1]).toMatchObject({ weightKg: 60 });
  });

  it('#542: pegar o campo segura o número; o palpite que chega depois não o troca', async () => {
    let resolveLastSet: (set: SessionSet | null) => void = () => undefined;
    getLastSet.mockReturnValue(
      new Promise<SessionSet | null>((resolve) => {
        resolveLastSet = resolve;
      }),
    );
    const user = userEvent.setup();
    renderCard();
    await user.click(screen.getByRole('button', { name: /^Editar carga em quilos/ }));

    resolveLastSet(makeSet({ id: 'antigo', weightKg: 62.5, reps: 10 }));
    await waitFor(() => expect(screen.getByText('Anterior: 62,5 kg')).toBeInTheDocument());

    // Desistiu de digitar: o número é o que estava quando pegou o campo.
    await user.keyboard('{Escape}');
    expect(weightValue()).toBe('0');
  });

  it('aceita carga digitada com vírgula e mostra do mesmo jeito', async () => {
    const user = userEvent.setup();
    renderCard();
    await waitFor(() => expect(weightValue()).toBe('0'));

    await user.click(screen.getByRole('button', { name: /^Editar carga em quilos/ }));
    const field = screen.getByRole('textbox', {
      name: 'Valor de carga em quilos para Supino reto',
    });
    await user.clear(field);
    await user.type(field, '82,5{Enter}');

    expect(weightValue()).toBe('82,5');
  });

  it('a linha da série diz só "Série N de M": sem meta, última vez nem RPE', async () => {
    getLastSet.mockResolvedValue(makeSet({ id: 'antigo', weightKg: 62.5, reps: 10, rpe: 8 }));
    renderCard();

    expect(await screen.findByText('Série 1 de 3')).toBeInTheDocument();
    // A referência chegou (o "Anterior" do campo é dela), e a linha não a repete.
    await screen.findByText('Anterior: 62,5 kg');
    expect(screen.queryByText(/última vez/)).not.toBeInTheDocument();
    expect(screen.queryByText(/RPE 8/)).not.toBeInTheDocument();
    expect(screen.queryByText(/meta 8-12 reps/)).not.toBeInTheDocument();
    // Sem série hoje, a linha dos chips já mostra a da vez e as que faltam.
    expect(screen.getByLabelText('Série 1, a da vez')).toHaveTextContent('1agora');
  });
});

describe('ActiveExerciseCard — sessão guiada (#377)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getLastSet.mockResolvedValue(null);
    getPersonalRecord.mockResolvedValue(null);
    getPrescription.mockResolvedValue({ status: 'insufficient_history' });
  });

  it('o "Concluir série" fica preso embaixo da tela, ocupando o lugar dele no fim do card', async () => {
    const { container } = renderCard();
    const concluir = await screen.findByRole('button', { name: /Concluir série 1/ });
    const dock = concluir.parentElement!;
    // `sticky` no rodapé (prancha Al-T3): rola junto até o fim e, como ocupa o
    // próprio lugar, o último item do card nunca fica atrás dele.
    expect(dock.className).toMatch(/\bsticky\b/);
    expect(dock.className).toMatch(/bottom-\[calc\(22px\+env\(safe-area-inset-bottom\)\)\]/);
    expect(container.firstElementChild!.lastElementChild).toBe(dock);
  });

  it('a carga anda de 2,5 em 2,5 kg', async () => {
    const user = userEvent.setup();
    renderCard();
    await waitFor(() => expect(weightValue()).toBe('0'));
    await user.click(increaseWeight());
    expect(weightValue()).toBe('2,5');
  });

  it('"Como foi a série?" grava a sensação no RPE e dispensa a pergunta depois', async () => {
    logSet.mockResolvedValue(makeSet({ id: 'nova', reps: 8 }));
    const onAskRpe = vi.fn();
    const user = userEvent.setup();
    renderCard(makeGroup(), makeClient(), onAskRpe);
    await waitFor(() => expect(repsValue()).toBe('8'));

    const feelings = screen.getByRole('radiogroup', { name: 'Como foi a série?' });
    await user.click(within(feelings).getByRole('radio', { name: /Puxado/ }));
    await user.click(screen.getByRole('button', { name: 'Concluir série 1' }));

    await waitFor(() => expect(logSet).toHaveBeenCalledTimes(1));
    expect(logSet.mock.calls[0]![1]).toMatchObject({ rpe: 8, reps: 8 });
    expect(onAskRpe).not.toHaveBeenCalled();
  });

  it('o reenvio depois de uma falha usa a mesma chave; a série seguinte ganha outra', async () => {
    logSet
      .mockRejectedValueOnce(new Error('rede caiu'))
      .mockResolvedValueOnce(makeSet({ id: 'nova', reps: 8 }))
      .mockResolvedValueOnce(makeSet({ id: 'outra', reps: 8 }));
    const user = userEvent.setup();
    renderCard();
    await waitFor(() => expect(repsValue()).toBe('8'));

    await user.click(screen.getByRole('button', { name: 'Concluir série 1' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('rede caiu');
    await user.click(screen.getByRole('button', { name: 'Concluir série 1' }));
    await waitFor(() => expect(logSet).toHaveBeenCalledTimes(2));
    const first = logSet.mock.calls[0]![1].clientKey;
    expect(first).toBeTruthy();
    expect(logSet.mock.calls[1]![1].clientKey).toBe(first);

    await user.click(screen.getByRole('button', { name: /Concluir série/ }));
    await waitFor(() => expect(logSet).toHaveBeenCalledTimes(3));
    expect(logSet.mock.calls[2]![1].clientKey).not.toBe(first);
  });

  it('carga acima do recorde ganha o selo de recorde', async () => {
    getPersonalRecord.mockResolvedValue({ weightKg: 2, reps: 5 } as never);
    const user = userEvent.setup();
    renderCard();
    await screen.findByText(/recorde 2 kg/);
    expect(screen.queryByText('Recorde!')).toBeNull();
    await user.click(increaseWeight());
    expect(screen.getByText('Recorde!')).toBeInTheDocument();
  });

  it('a série feita vira um chip; tocar edita carga, reps e sensação, e Salvar grava', async () => {
    updateSet.mockResolvedValue(makeSet());
    const user = userEvent.setup();
    renderCard(makeGroup({ sets: [makeSet({ weightKg: 40, reps: 10, rpe: 7 })] }));

    await user.click(screen.getByRole('button', { name: 'Editar série 1: 40 kg × 10, Firme' }));
    const editor = screen.getByRole('group', { name: 'Editar série 1' });
    const load = within(editor).getByRole('textbox', { name: 'Carga da série 1 (kg)' });
    expect(load).toHaveAttribute('inputmode', 'decimal');
    await user.clear(load);
    await user.type(load, '42,5');
    await user.click(within(editor).getByRole('button', { name: 'Mais 1 repetição' }));
    await user.click(within(editor).getByRole('radio', { name: /No limite/ }));
    await user.click(within(editor).getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(updateSet).toHaveBeenCalledWith(SESSION_ID, 'set-1', {
        weightKg: 42.5,
        reps: 11,
        rpe: 10,
      }),
    );
  });

  it('excluir a série pede confirmação antes de apagar', async () => {
    deleteSet.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderCard(makeGroup({ sets: [makeSet({ weightKg: 40, reps: 10 })] }));

    await user.click(screen.getByRole('button', { name: /^Editar série 1/ }));
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(deleteSet).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Excluir série' }));
    await waitFor(() => expect(deleteSet).toHaveBeenCalledWith(SESSION_ID, 'set-1'));
  });
});
