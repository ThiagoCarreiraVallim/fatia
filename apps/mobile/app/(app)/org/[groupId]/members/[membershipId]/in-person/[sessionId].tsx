import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Eye, Pause, Play, Timer, Trophy, X } from 'lucide-react-native';
import {
  CLASS_TIMER_MODES,
  classTimerState,
  sessionClockLabel,
  currentExerciseIndex,
  inPersonApi,
  inPersonSubtitle,
  type ClassTimerMode,
  type InPersonExercise,
  type InPersonFinish,
  type InPersonSession,
} from '@fatia/api-client';
import { Screen } from '@/components/layout/screen';
import { apiMessage } from '@/components/org/org-panel';
import {
  Button,
  Chip,
  ErrorState,
  Input,
  LoadingState,
  cn,
  useConfirm,
  useToast,
} from '@/components/ui';
import { Text } from '@/components/ui/text';
import { colors } from '@/theme/colors';

type Mode = 'run' | 'timer' | 'present' | 'end';

const keyOf = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const firstOf = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const kg = (v: number | null) => (v == null ? 'corpo' : `${String(v).replace('.', ',')} kg`);
const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** O número de cima da faixa "10-12": a repetição a sugerir na série. */
function repsAlvo(e: InPersonExercise): number {
  const n = e.targetReps.match(/\d+/g)?.map(Number) ?? [];
  return n.at(-1) ?? 10;
}

/** O relógio da sessão, a cada segundo. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * Sessão presencial (#414, Pn-32 a 32e): a equipe conduz o treino da aluna.
 * Aguardando o aceite dá para registrar; salvar só depois dele.
 */
export default function InPersonSessionScreen() {
  const { membershipId, sessionId } = useLocalSearchParams<{
    membershipId: string;
    sessionId: string;
  }>();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const key = ['in-person', membershipId, sessionId];
  const sessao = useQuery({
    queryKey: key,
    queryFn: () => inPersonApi.get(membershipId, sessionId),
    // Enquanto espera o aceite, confere de 5 em 5 segundos.
    refetchInterval: (q) => (q.state.data?.status === 'PENDING' ? 5000 : false),
  });
  const [mode, setMode] = useState<Mode>('run');
  const [index, setIndex] = useState<number | null>(null);
  const [fim, setFim] = useState<InPersonFinish | null>(null);
  const [nota, setNota] = useState('');
  const [timerMode, setTimerMode] = useState<ClassTimerMode>('rest');

  const s = sessao.data;
  const atual = index ?? (s ? currentExerciseIndex(s) : 0);
  const fail = (fallback: string) => (e: unknown) =>
    toast.show({ message: apiMessage(e, fallback) });
  const setData = (v: InPersonSession) => qc.setQueryData(key, v);

  const serie = useMutation({
    mutationFn: (v: { exerciseId: number; weightKg: number | null; reps: number }) =>
      inPersonApi.saveSet(membershipId, sessionId, { key: keyOf(), ...v }),
    onSuccess: setData,
    onError: fail('Não deu para registrar a série.'),
  });
  const desfazer = useMutation({
    mutationFn: (k: string) => inPersonApi.deleteSet(membershipId, sessionId, k),
    onSuccess: setData,
    onError: fail('Não deu para desfazer a série.'),
  });
  const reenviar = useMutation({
    mutationFn: () => inPersonApi.remind(membershipId, sessionId),
    onSuccess: (r) =>
      toast.show({ message: r.reminded ? 'Aviso reenviado.' : 'Espere um minuto para reenviar.' }),
    onError: fail('Não deu para reenviar o aviso.'),
  });
  const salvar = useMutation({
    mutationFn: () => inPersonApi.finish(membershipId, sessionId, nota.trim() || undefined),
    onSuccess: (r) => {
      setFim(r);
      void qc.invalidateQueries({ queryKey: key });
    },
    onError: fail('Não deu para salvar a sessão.'),
  });
  const sair = () => {
    if (fim || !s || s.status === 'SAVED') return router.back();
    confirm({
      title: 'Sair da sessão presencial?',
      description: 'O que não foi salvo some, e a pessoa não recebe nada.',
      confirmLabel: 'Descartar',
      cancelLabel: 'Continuar',
      destructive: true,
      onConfirm: () =>
        void inPersonApi
          .cancel(membershipId, sessionId)
          .catch(() => undefined)
          .finally(() => router.back()),
    });
  };

  if (sessao.isPending) {
    return (
      <Screen>
        <LoadingState label="Abrindo a sessão…" />
      </Screen>
    );
  }
  if (!s) {
    return (
      <Screen>
        <ErrorState error={sessao.error} onRetry={() => void sessao.refetch()} />
      </Screen>
    );
  }
  const aluna = firstOf(s.studentName);
  const encerrada = s.status === 'DECLINED' || s.status === 'CANCELED';

  return (
    <Screen>
      <View className="gap-4 px-5 pb-6">
        <View className="flex-row items-center gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            onPress={sair}
            className="h-11 w-11 items-center justify-center rounded-2xl bg-card active:opacity-80"
          >
            <X size={20} color={colors.foreground} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-lg font-semibold text-foreground" numberOfLines={1}>
              {`Sessão presencial · ${s.studentName}`}
            </Text>
            <Text className="text-sm text-muted-foreground" numberOfLines={1}>
              {inPersonSubtitle(s)}
            </Text>
          </View>
        </View>

        {fim ? (
          <Fim fim={fim} aluna={aluna} exercises={s.exercises} onClose={() => router.back()} />
        ) : encerrada ? (
          <View className="gap-3 rounded-3xl bg-card p-5">
            <Text className="text-lg font-semibold text-foreground">
              {s.status === 'DECLINED' ? `${aluna} recusou` : 'Sessão encerrada'}
            </Text>
            <Text className="text-sm text-muted-foreground">
              O rascunho foi descartado e nada entrou no histórico.
            </Text>
            <Button variant="secondary" onPress={() => router.back()}>
              Voltar à ficha
            </Button>
          </View>
        ) : (
          <>
            {s.status === 'PENDING' ? (
              <Aguardando
                aluna={aluna}
                studentName={s.studentName}
                professional={s.professionalName}
                onRemind={() => reenviar.mutate()}
                reminding={reenviar.isPending}
              />
            ) : null}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="gap-2"
            >
              {(
                [
                  ['run', 'Em andamento'],
                  ['timer', 'Timer'],
                  ['present', 'Apresentação'],
                  ['end', 'Fim'],
                ] as const
              ).map(([k, label]) => (
                <Chip key={k} label={label} selected={mode === k} onPress={() => setMode(k)} />
              ))}
            </ScrollView>
            {mode === 'run' ? (
              <EmAndamento
                key={`${s.exercises[atual]?.exerciseId ?? 0}-${s.sets.length}-${s.sets.at(-1)?.key ?? ''}`}
                s={s}
                index={atual}
                onIndex={setIndex}
                onSet={(v) => serie.mutate(v)}
                onUndo={(k) => desfazer.mutate(k)}
                saving={serie.isPending}
                onRest={() => {
                  setTimerMode('rest');
                  setMode('timer');
                }}
                onPresent={() => setMode('present')}
                onEnd={() => setMode('end')}
              />
            ) : null}
            {mode === 'timer' ? (
              <TimerDeAula
                key={timerMode}
                mode={timerMode}
                onMode={setTimerMode}
                restSeconds={s.exercises[atual]?.restSeconds ?? 90}
                caption={setCaption(s, atual)}
                onBack={() => setMode('run')}
              />
            ) : null}
            {mode === 'present' ? (
              <Apresentacao s={s} index={atual} onExit={() => setMode('run')} />
            ) : null}
            {mode === 'end' ? (
              <View className="gap-3">
                <Resumo s={s} />
                <Text className="text-sm font-semibold text-foreground">Nota para a {aluna}</Text>
                <Input
                  value={nota}
                  onChangeText={setNota}
                  multiline
                  maxLength={500}
                  placeholder="Ótima descida no leg. Semana que vem sobe para 145 kg."
                  accessibilityLabel={`Nota para a ${aluna}`}
                  className="min-h-[96px] py-3"
                />
                <Text className="text-xs text-muted-foreground">
                  {`A nota fica visível para a ${aluna}, no treino dela.`}
                </Text>
                <Button
                  size="xl"
                  disabled={s.status !== 'ACCEPTED' || s.sets.length === 0 || salvar.isPending}
                  onPress={() => salvar.mutate()}
                >
                  {s.status === 'ACCEPTED'
                    ? `Salvar e enviar à ${aluna}`
                    : `Aguardando o aceite da ${aluna}`}
                </Button>
              </View>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

function setCaption(s: InPersonSession, index: number): string {
  const e = s.exercises[index];
  if (!e) return '';
  const feitas = s.sets.filter((x) => x.exerciseId === e.exerciseId).length;
  return `Série ${Math.min(feitas + 1, e.targetSets)} de ${e.targetSets} em seguida`;
}

function Aguardando({
  aluna,
  studentName,
  professional,
  onRemind,
  reminding,
}: {
  aluna: string;
  studentName: string;
  professional: string;
  onRemind: () => void;
  reminding: boolean;
}) {
  const iniciais = studentName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <View className="items-center gap-3 rounded-3xl bg-card p-5">
      <View className="h-14 w-14 items-center justify-center rounded-full bg-accent">
        <Text className="text-lg font-bold text-foreground">{iniciais}</Text>
      </View>
      <Text className="text-center text-lg font-semibold text-foreground">
        {`Aguardando a ${aluna} aceitar`}
      </Text>
      <Text className="text-center text-sm text-muted-foreground">
        {`Ela recebeu um aviso: "${professional} quer registrar esta sessão na sua conta". Sem o aceite, nada entra no histórico dela.`}
      </Text>
      <Button variant="outline" onPress={onRemind} disabled={reminding}>
        Reenviar aviso
      </Button>
      <Text className="text-center text-xs text-muted-foreground">
        Dá para conduzir agora e salvar depois do aceite.
      </Text>
    </View>
  );
}

function EmAndamento({
  s,
  index,
  onIndex,
  onSet,
  onUndo,
  saving,
  onRest,
  onPresent,
  onEnd,
}: {
  s: InPersonSession;
  index: number;
  onIndex: (i: number) => void;
  onSet: (v: { exerciseId: number; weightKg: number | null; reps: number }) => void;
  onUndo: (key: string) => void;
  saving: boolean;
  onRest: () => void;
  onPresent: () => void;
  onEnd: () => void;
}) {
  const now = useNow();
  const e = s.exercises[index];
  const feitas = useMemo(
    () => (e ? s.sets.filter((x) => x.exerciseId === e.exerciseId) : []),
    [s.sets, e],
  );
  const ultima = feitas.at(-1);
  // A tela remonta (key) ao trocar de exercício ou de série: a releitura do
  // aceite não apaga o que se digita.
  const [peso, setPeso] = useState(() => {
    const w = e ? (ultima?.weightKg ?? e.lastWeightKg ?? e.startLoadKg) : null;
    return w == null ? '' : String(w).replace('.', ',');
  });
  const [reps, setReps] = useState(() => (e ? String(ultima?.reps ?? repsAlvo(e)) : ''));
  if (!e) return null;
  const proximo = s.exercises[index + 1];
  const ultimo = index >= s.exercises.length - 1;
  const restantes = Math.max(0, e.targetSets - feitas.length);
  const concluir = () => {
    const r = Number.parseInt(reps, 10);
    const w = peso.trim() ? Number.parseFloat(peso.replace(',', '.')) : null;
    if (!Number.isFinite(r) || r < 1 || (w != null && !Number.isFinite(w))) return;
    onSet({ exerciseId: e.exerciseId, weightKg: w, reps: r });
  };
  const descanso = sessionClockLabel(e.restSeconds ?? 90);

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {`Exercício ${index + 1} de ${s.exercises.length}`}
        </Text>
        <Text className="text-sm text-muted-foreground">
          {`${sessionClockLabel((now - new Date(s.startedAt).getTime()) / 1000)} de sessão`}
        </Text>
      </View>
      <View className="gap-3 rounded-3xl bg-card p-4">
        <View>
          <Text className="text-xl font-semibold text-foreground">{e.name}</Text>
          <Text className="text-sm text-muted-foreground">
            {`${e.targetSets} × ${e.targetReps.replace('-', '–')} · descanso ${descanso}`}
          </Text>
        </View>
        <View className="overflow-hidden rounded-2xl bg-secondary">
          {feitas.map((x, i) => (
            <View
              key={x.key}
              className="min-h-[52px] flex-row items-center gap-3 border-b border-border px-4"
            >
              <Text className="w-5 text-sm text-muted-foreground">{i + 1}</Text>
              <Text className="flex-1 text-base font-semibold text-foreground">
                {`${kg(x.weightKg)} × ${x.reps}`}
              </Text>
              <Text className="text-sm text-muted-foreground">feita</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Desfazer a série ${i + 1}`}
                onPress={() => onUndo(x.key)}
                className="h-11 w-11 items-center justify-center rounded-xl bg-primary active:opacity-80"
              >
                <Check size={18} color={colors.primaryForeground} />
              </Pressable>
            </View>
          ))}
          <View className="min-h-[60px] flex-row items-center gap-2 px-4 py-2">
            <Text className="w-5 text-sm text-muted-foreground">{feitas.length + 1}</Text>
            <Input
              value={peso}
              onChangeText={setPeso}
              keyboardType="decimal-pad"
              placeholder="kg"
              accessibilityLabel="Carga em kg"
              className="w-20 text-center"
            />
            <Text className="text-sm text-muted-foreground">kg ×</Text>
            <Input
              value={reps}
              onChangeText={setReps}
              keyboardType="number-pad"
              placeholder="reps"
              accessibilityLabel="Repetições"
              className="w-16 text-center"
            />
            <View className="flex-1 items-end">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Concluir série"
                disabled={saving}
                onPress={concluir}
                className="h-11 w-11 items-center justify-center rounded-xl border-2 border-border-strong active:opacity-80"
              >
                <Check size={18} color={colors.mutedForeground} />
              </Pressable>
            </View>
          </View>
          {restantes > 1 ? (
            <Text className="px-4 pb-3 text-xs text-muted-foreground">
              {`mais ${restantes - 1} ${restantes - 1 === 1 ? 'série' : 'séries'} no plano`}
            </Text>
          ) : null}
        </View>
        <View className="flex-row gap-2">
          <Button variant="secondary" className="flex-1" onPress={onRest}>
            <View className="flex-row items-center gap-2">
              <Timer size={16} color={colors.foreground} />
              <Text className="text-sm font-semibold text-foreground">{`Descanso ${descanso}`}</Text>
            </View>
          </Button>
          <Button variant="secondary" className="flex-1" onPress={onPresent}>
            <View className="flex-row items-center gap-2">
              <Eye size={16} color={colors.foreground} />
              <Text className="text-sm font-semibold text-foreground">Mostrar à aluna</Text>
            </View>
          </Button>
        </View>
      </View>
      <View className="flex-row items-center gap-3">
        <View className="flex-1">
          {index > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => onIndex(index - 1)}>
              <Text className="text-sm text-muted-foreground">‹ Anterior</Text>
            </Pressable>
          ) : null}
          <Text className="text-sm text-muted-foreground" numberOfLines={1}>
            {proximo
              ? `Próximo: ${proximo.name} · ${proximo.targetSets} × ${proximo.targetReps}`
              : 'Último exercício'}
          </Text>
        </View>
        <Button size="xl" onPress={() => (ultimo ? onEnd() : onIndex(index + 1))}>
          {ultimo ? 'Terminar' : 'Próximo exercício'}
        </Button>
      </View>
    </View>
  );
}

function TimerDeAula({
  mode,
  onMode,
  restSeconds,
  caption,
  onBack,
}: {
  mode: ClassTimerMode;
  onMode: (m: ClassTimerMode) => void;
  restSeconds: number;
  caption: string;
  onBack: () => void;
}) {
  // Conta por diferença de relógio, não por tique: segundo plano não atrasa.
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const now = useNow();
  const elapsed = ((pausedAt ?? now) - startedAt) / 1000;
  const st = classTimerState(mode, elapsed, {
    restSeconds,
    amrapSeconds: 600,
    emomMinutes: 10,
    tabataRounds: 8,
    workSeconds: 20,
    offSeconds: 10,
  });
  const pausar = () => {
    if (pausedAt == null) setPausedAt(Date.now());
    else {
      setStartedAt((t) => t + (Date.now() - pausedAt));
      setPausedAt(null);
    }
  };
  return (
    <View className="items-center gap-4">
      <View className="flex-row flex-wrap justify-center gap-2">
        {CLASS_TIMER_MODES.map((m) => (
          <Chip
            key={m.key}
            label={m.label}
            selected={m.key === mode}
            onPress={() => onMode(m.key)}
          />
        ))}
      </View>
      <View
        accessibilityRole="timer"
        accessibilityLabel={`${st.label}, ${st.display} ${st.caption}`}
        className="h-64 w-64 items-center justify-center rounded-full border-[10px] border-secondary"
        style={{ borderTopColor: colors.primary }}
      >
        <Text className="text-sm text-muted-foreground">{st.label}</Text>
        <Text className="font-bold text-foreground" style={{ fontSize: 64, lineHeight: 72 }}>
          {st.display}
        </Text>
        <Text className="text-sm text-muted-foreground">{st.caption}</Text>
      </View>
      {caption ? <Text className="text-sm text-muted-foreground">{caption}</Text> : null}
      <View className="w-full flex-row gap-2">
        <Button variant="secondary" size="xl" className="flex-1" onPress={pausar}>
          <View className="flex-row items-center gap-2">
            {pausedAt == null ? (
              <Pause size={16} color={colors.foreground} />
            ) : (
              <Play size={16} color={colors.foreground} />
            )}
            <Text className="text-base font-semibold text-foreground">
              {pausedAt == null ? 'Pausar' : 'Continuar'}
            </Text>
          </View>
        </Button>
        <Button size="xl" className="flex-1" onPress={onBack}>
          Voltar à série
        </Button>
      </View>
    </View>
  );
}

/** Pn-32d: letras grandes para virar o celular para a aluna. Só o dado dela. */
function Apresentacao({
  s,
  index,
  onExit,
}: {
  s: InPersonSession;
  index: number;
  onExit: () => void;
}) {
  const e = s.exercises[index];
  if (!e) return null;
  const feitas = s.sets.filter((x) => x.exerciseId === e.exerciseId);
  const n = Math.min(feitas.length + 1, e.targetSets);
  const carga = feitas.at(-1)?.weightKg ?? e.lastWeightKg ?? e.startLoadKg;
  return (
    <View className="gap-3">
      <View className="gap-4 rounded-[28px] bg-brand p-6">
        <Text className="text-xs font-bold uppercase tracking-widest text-brand-foreground">
          Apresentação à aluna
        </Text>
        <Text className="font-bold text-brand-foreground" style={{ fontSize: 40, lineHeight: 46 }}>
          {e.name}
        </Text>
        <Text className="text-xl font-semibold text-brand-foreground">
          {[
            `Série ${n} de ${e.targetSets}`,
            `${repsAlvo(e)} repetições`,
            carga != null ? kg(carga) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {e.tip || e.notes ? (
          <Text className="text-lg text-brand-foreground">{e.notes ?? e.tip}</Text>
        ) : null}
        <Button variant="ink" size="xl" onPress={onExit}>
          Sair da apresentação
        </Button>
      </View>
      <Text className="text-center text-xs text-muted-foreground">
        Letras grandes para virar o celular para a aluna. Sem dados de outras pessoas.
      </Text>
    </View>
  );
}

function Resumo({ s }: { s: InPersonSession }) {
  const exercicios = new Set(s.sets.map((x) => x.exerciseId)).size;
  return (
    <View className="gap-1 rounded-3xl bg-card p-5">
      <Text className="text-lg font-semibold text-foreground">Antes de salvar</Text>
      <Text className="text-sm text-muted-foreground">
        {`${exercicios} ${exercicios === 1 ? 'exercício' : 'exercícios'} · ${s.sets.length} ${s.sets.length === 1 ? 'série' : 'séries'}`}
      </Text>
      {s.acceptedAt ? (
        <Text className="text-sm text-muted-foreground">{`Aceitou às ${hora(s.acceptedAt)}`}</Text>
      ) : null}
    </View>
  );
}

function Fim({
  fim,
  aluna,
  exercises,
  onClose,
}: {
  fim: InPersonFinish;
  aluna: string;
  exercises: InPersonExercise[];
  onClose: () => void;
}) {
  const recorde = fim.records[0];
  return (
    <View className="gap-3">
      <View className="items-center gap-1 rounded-3xl bg-primary p-6">
        <Check size={28} color={colors.primaryForeground} />
        <Text className="text-2xl font-bold text-primary-foreground">Sessão feita</Text>
        <Text className="text-base font-semibold text-primary-foreground">
          {`${fim.durationMinutes} min · ${fim.exercises} exercícios · ${fim.sets} séries`}
        </Text>
      </View>
      <View className="overflow-hidden rounded-3xl bg-card">
        {recorde ? (
          <View className="flex-row items-center gap-3 border-b border-border px-5 py-4">
            <Trophy size={20} color={colors.primaryText} />
            <View className="flex-1">
              <Text className="text-base font-semibold text-foreground">
                {fim.records.length === 1 ? '1 recorde' : `${fim.records.length} recordes`}
              </Text>
              <Text className="text-sm text-muted-foreground">
                {`${exercises.find((e) => e.exerciseId === recorde.exerciseId)?.name ?? recorde.name} · ${kg(recorde.weightKg)} × ${recorde.reps}`}
              </Text>
            </View>
          </View>
        ) : null}
        <View className={cn('flex-row items-center gap-3 px-5 py-4')}>
          <Check size={20} color={colors.primaryText} />
          <View className="flex-1">
            <Text className="text-base font-semibold text-foreground">
              {`Entrou no histórico da ${aluna}`}
            </Text>
            <Text className="text-sm text-muted-foreground">
              {`ela aceitou às ${hora(fim.acceptedAt)} · aparece em Treino`}
            </Text>
          </View>
        </View>
      </View>
      <Button size="xl" onPress={onClose}>
        Fechar
      </Button>
    </View>
  );
}
