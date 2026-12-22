'use client';

import * as React from 'react';
import useEmblaCarousel, { type UseEmblaCarouselType } from 'embla-carousel-react';
import { ArrowLeft, ArrowRight } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

type CarouselApi = UseEmblaCarouselType[1];
type UseCarouselParameters = Parameters<typeof useEmblaCarousel>;
type CarouselOptions = UseCarouselParameters[0];
type CarouselPlugin = UseCarouselParameters[1];

type CarouselProps = {
  opts?: CarouselOptions;
  plugins?: CarouselPlugin;
  orientation?: 'horizontal' | 'vertical';
  setApi?: (api: CarouselApi) => void;
  /**
   * O padding horizontal do pai, em px (#542, o #477 do app): o carrossel sai
   * dele com margem negativa e o devolve por dentro, então o primeiro card
   * continua alinhado ao resto da tela, mas os cards rolam até a borda em vez
   * de sumirem cortados no padding.
   */
  bleed?: number;
  /** Alternativa ao arrasto para tocar ou usar o teclado. */
  navigation?: boolean;
};

type CarouselContextProps = {
  carouselRef: ReturnType<typeof useEmblaCarousel>[0];
  api: ReturnType<typeof useEmblaCarousel>[1];
  scrollPrev: () => void;
  scrollNext: () => void;
  canScrollPrev: boolean;
  canScrollNext: boolean;
} & CarouselProps;

const CarouselContext = React.createContext<CarouselContextProps | null>(null);

function useCarousel() {
  const context = React.useContext(CarouselContext);
  if (!context) {
    throw new Error('useCarousel must be used within a <Carousel />');
  }
  return context;
}

function skipMotion() {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const Carousel = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & CarouselProps
>(
  (
    {
      orientation = 'horizontal',
      opts,
      setApi,
      plugins,
      bleed = 0,
      navigation = false,
      className,
      style,
      children,
      ...props
    },
    ref,
  ) => {
    const [carouselRef, api] = useEmblaCarousel(
      { ...opts, axis: orientation === 'horizontal' ? 'x' : 'y' },
      plugins,
    );
    const [canScrollPrev, setCanScrollPrev] = React.useState(false);
    const [canScrollNext, setCanScrollNext] = React.useState(false);

    const [position, setPosition] = React.useState({ index: 0, count: 0 });
    const onSelect = React.useCallback((api: CarouselApi) => {
      if (!api) return;
      setCanScrollPrev(api.canScrollPrev());
      setCanScrollNext(api.canScrollNext());
      setPosition({ index: api.selectedScrollSnap(), count: api.scrollSnapList().length });
    }, []);

    const scrollPrev = React.useCallback(() => api?.scrollPrev(skipMotion()), [api]);
    const scrollNext = React.useCallback(() => api?.scrollNext(skipMotion()), [api]);

    React.useEffect(() => {
      if (!api || !setApi) return;
      setApi(api);
    }, [api, setApi]);

    React.useEffect(() => {
      if (!api) return;
      // Silenciado, não corrigido (#187). O `canScrollPrev/Next` é leitura de um
      // sistema externo: o embla só existe depois que o carrossel está no DOM, e
      // quem sabe se dá para rolar é ele, não o React. Não há como derivar isso no
      // render — a primeira leitura tem de vir depois do commit, exatamente como
      // as leituras seguintes, que chegam pelos eventos `select` e `reInit`
      // assinados nas duas linhas abaixo. É o caso que a própria documentação da
      // regra chama de "subscribe for updates from some external system"; só a
      // leitura inicial é síncrona, e ela não tem outro lugar para morar.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      onSelect(api);
      api.on('reInit', onSelect);
      api.on('select', onSelect);
      return () => {
        api.off('select', onSelect);
        api.off('reInit', onSelect);
      };
    }, [api, onSelect]);

    return (
      <CarouselContext.Provider
        value={{
          carouselRef,
          api,
          opts,
          orientation: orientation || (opts?.axis === 'y' ? 'vertical' : 'horizontal'),
          scrollPrev,
          scrollNext,
          canScrollPrev,
          canScrollNext,
          bleed,
        }}
      >
        <div
          ref={ref}
          // Arrastar com o mouse não seleciona o texto dos cards (o Embla não impede).
          className={cn('relative select-none', className)}
          style={bleed ? { ...style, marginInline: -bleed } : style}
          role="region"
          aria-roledescription="carousel"
          {...props}
        >
          {children}
          {navigation && position.count > 1 && (
            <div className="mt-1 flex items-center justify-center gap-2">
              <CarouselPrevious
                type="button"
                variant="ghost"
                className="static size-11 translate-y-0"
              />
              <span role="status" className="flex items-center gap-1.5">
                <span className="sr-only">
                  {position.index + 1} de {position.count}
                </span>
                {Array.from({ length: position.count }, (_, index) => (
                  <span
                    key={index}
                    aria-hidden
                    className={cn(
                      'h-1.5 rounded-full',
                      index === position.index ? 'w-4 bg-primary' : 'w-1.5 bg-border-strong',
                    )}
                  />
                ))}
              </span>
              <CarouselNext
                type="button"
                variant="ghost"
                className="static size-11 translate-y-0"
              />
            </div>
          )}
        </div>
      </CarouselContext.Provider>
    );
  },
);
Carousel.displayName = 'Carousel';

const CarouselContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, style, ...props }, ref) => {
    const { carouselRef, orientation, bleed } = useCarousel();
    return (
      <div ref={carouselRef} className="overflow-hidden">
        <div
          ref={ref}
          style={bleed ? { ...style, paddingInline: bleed } : style}
          className={cn(
            'flex',
            orientation === 'horizontal' ? '-ml-3' : '-mt-3 flex-col',
            className,
          )}
          {...props}
        />
      </div>
    );
  },
);
CarouselContent.displayName = 'CarouselContent';

const CarouselItem = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const { orientation } = useCarousel();
    return (
      <div
        ref={ref}
        role="group"
        aria-roledescription="slide"
        className={cn(
          'min-w-0 shrink-0 grow-0 basis-full',
          orientation === 'horizontal' ? 'pl-3' : 'pt-3',
          className,
        )}
        {...props}
      />
    );
  },
);
CarouselItem.displayName = 'CarouselItem';

const CarouselPrevious = React.forwardRef<HTMLButtonElement, React.ComponentProps<typeof Button>>(
  ({ className, variant = 'outline', size = 'icon', ...props }, ref) => {
    const { orientation, scrollPrev, canScrollPrev } = useCarousel();
    return (
      <Button
        ref={ref}
        variant={variant}
        size={size}
        className={cn(
          'absolute h-8 w-8 rounded-full',
          orientation === 'horizontal'
            ? '-left-3 top-1/2 -translate-y-1/2'
            : '-top-3 left-1/2 -translate-x-1/2 rotate-90',
          className,
        )}
        disabled={!canScrollPrev}
        onClick={scrollPrev}
        {...props}
      >
        <ArrowLeft className="h-4 w-4" />
        <span className="sr-only">Anterior</span>
      </Button>
    );
  },
);
CarouselPrevious.displayName = 'CarouselPrevious';

const CarouselNext = React.forwardRef<HTMLButtonElement, React.ComponentProps<typeof Button>>(
  ({ className, variant = 'outline', size = 'icon', ...props }, ref) => {
    const { orientation, scrollNext, canScrollNext } = useCarousel();
    return (
      <Button
        ref={ref}
        variant={variant}
        size={size}
        className={cn(
          'absolute h-8 w-8 rounded-full',
          orientation === 'horizontal'
            ? '-right-3 top-1/2 -translate-y-1/2'
            : '-bottom-3 left-1/2 -translate-x-1/2 rotate-90',
          className,
        )}
        disabled={!canScrollNext}
        onClick={scrollNext}
        {...props}
      >
        <ArrowRight className="h-4 w-4" />
        <span className="sr-only">Próximo</span>
      </Button>
    );
  },
);
CarouselNext.displayName = 'CarouselNext';

export {
  type CarouselApi,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
};
