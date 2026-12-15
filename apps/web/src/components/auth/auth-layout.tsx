import type { ReactNode } from 'react';
import { Droplet, Dumbbell, UtensilsCrossed } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A moldura das telas de conta da web (entrar, criar conta, esqueci a senha).
 * No celular é só a coluna de sempre (Onb-01b). No desktop (`lg+`, #564) a
 * coluna do formulário fica à esquerda, com largura de leitura, e o painel do
 * Fatia ocupa a direita, para a tela não parecer um celular esticado. O
 * formulário é o mesmo componente nos dois casos; a moldura só posiciona.
 *
 * `brand={false}` tira o painel: quem já está logado (Trocar senha) não precisa
 * da apresentação.
 */
export function AuthLayout({ children, brand = true }: { children: ReactNode; brand?: boolean }) {
  return (
    <div
      className={cn(
        'min-h-dvh w-full',
        brand &&
          'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]',
      )}
    >
      {children}
      {brand ? <BrandPanel /> : null}
    </div>
  );
}

/**
 * A coluna do formulário. No celular é a tela de antes, sem mudança; do `md`
 * para cima o conteúdo fica centrado na vertical, numa coluna de 420 a 440 px.
 */
export function AuthColumn({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'relative mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3.5 px-6 pb-8 pt-[calc(env(safe-area-inset-top)+3rem)]',
        'md:max-w-[468px] md:pt-10 lg:max-w-[508px] lg:px-9',
        className,
      )}
    >
      {/* No desktop a coluna centra o bloco: este espaço empata com o de baixo. */}
      <div aria-hidden className="hidden md:block md:flex-1" />
      {children}
    </div>
  );
}

/**
 * O brilho verde da prancha (Onb-01b). Só no celular: no desktop a coluna é
 * estreita e o brilho sairia cortado numa borda reta; lá ele mora no painel.
 */
export function AuthGlow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -right-[90px] top-10 h-[300px] w-[300px] rounded-full bg-[radial-gradient(circle,hsl(var(--primary)/0.25),transparent_70%)] md:hidden"
    />
  );
}

/**
 * O que é o Fatia, com a frase e o texto do site (fat.ia.br), sem prometer
 * nada a mais. A miniatura do Hoje é ilustração: fica fora do leitor de tela e
 * do Tab, para não competir com o formulário.
 */
function BrandPanel() {
  return (
    <aside aria-label="O Fatia" className="hidden lg:sticky lg:top-0 lg:block lg:h-dvh lg:p-3">
      <div className="relative flex h-full flex-col justify-between gap-10 overflow-hidden rounded-[28px] bg-sunken px-10 py-12 xl:px-16 xl:py-14">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,hsl(var(--primary)/0.18),transparent_68%)]"
        />
        <p className="relative flex items-center gap-3 text-xs font-bold uppercase tracking-[0.16em] text-primary-text">
          <i aria-hidden className="h-0.5 w-6 rounded-full bg-primary" />
          Comida, treino e água
        </p>
        <div className="relative flex max-w-[560px] flex-col gap-5">
          <p className="font-display text-[clamp(44px,4.4vw,68px)] font-bold leading-[0.98] tracking-[-0.04em] text-foreground">
            Seu dia, uma <span className="text-primary-text">fatia</span> de cada vez.
          </p>
          <p className="max-w-[460px] text-lg leading-relaxed text-muted-foreground">
            Registre a comida, o treino e a água no mesmo app, e receba os planos da sua academia ou
            do seu personal. Registrar é grátis.
          </p>
        </div>
        <TodayGlimpse />
      </div>
    </aside>
  );
}

const MACROS = [
  { label: 'Proteína', value: '96/140', pct: 69, color: 'bg-protein' },
  { label: 'Carbo', value: '130/190', pct: 68, color: 'bg-carbs' },
  { label: 'Gordura', value: '38/58', pct: 66, color: 'bg-fat' },
];

/** Uma miniatura do Hoje, com os mesmos números de exemplo do site. */
function TodayGlimpse() {
  const ring = 2 * Math.PI * 30;
  return (
    <div aria-hidden className="relative grid max-w-[600px] grid-cols-[1.15fr_1fr] gap-3">
      <div className="flex flex-col gap-4 rounded-[22px] bg-card p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-faint">Hoje</p>
        <div className="flex items-center gap-4">
          <svg width="76" height="76" viewBox="0 0 76 76" className="shrink-0 -rotate-90">
            <circle cx="38" cy="38" r="30" fill="none" strokeWidth="7" className="stroke-muted" />
            <circle
              cx="38"
              cy="38"
              r="30"
              fill="none"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${ring * 0.66} ${ring}`}
              className="stroke-primary"
            />
          </svg>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-faint">Calorias</p>
            <p className="font-display text-2xl font-bold tabular-nums">1.212</p>
            <p className="text-xs text-muted-foreground">de 1.840 kcal</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {MACROS.map((m) => (
            <div key={m.label} className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-muted-foreground">{m.label}</span>
              <span className="h-1 overflow-hidden rounded-full bg-muted">
                <span
                  className={cn('block h-full rounded-full', m.color)}
                  style={{ width: `${m.pct}%` }}
                />
              </span>
              <span className="whitespace-nowrap text-[11px] tabular-nums text-faint">
                {m.value} g
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <GlimpseRow icon={<UtensilsCrossed size={18} />} title="Almoço" detail="12:40 · 561 kcal" />
        <GlimpseRow icon={<Dumbbell size={18} />} title="Treino feito" detail="Push · 52 min" />
        <GlimpseRow
          icon={<Droplet size={18} />}
          title="Água · 1,5 L"
          detail={
            <span className="flex gap-1 pt-1">
              {Array.from({ length: 8 }, (_, i) => (
                <i
                  key={i}
                  className={cn('h-2 w-2 rounded-full', i < 5 ? 'bg-water' : 'bg-muted')}
                />
              ))}
            </span>
          }
        />
      </div>
    </div>
  );
}

function GlimpseRow({
  icon,
  title,
  detail,
}: {
  icon: ReactNode;
  title: string;
  detail: ReactNode;
}) {
  return (
    <div className="flex flex-1 items-center gap-3 rounded-[18px] bg-card px-4 py-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-xs text-muted-foreground">{detail}</span>
      </span>
    </div>
  );
}
