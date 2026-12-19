import { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  View,
  type ListRenderItem,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useReducedMotion } from '@/theme/motion';
import { Icon } from './icon';
import { carouselIndex } from './carousel-position';
import { cn } from './utils';

/**
 * Carrossel paginado — substitui o `embla` do PWA.
 *
 * `FlatList` horizontal com `pagingEnabled` já é o comportamento nativo
 * esperado, e recicla os itens: o carrossel de treinos rápidos tem 9 cards com
 * imagem, e montar os nove de uma vez trava a rolagem em aparelho de entrada.
 *
 * `snapToInterval` (em vez de `pagingEnabled` puro) é o que permite card com
 * largura menor que a tela e uma prévia do próximo — o desenho que o PWA usa.
 *
 * `bleed` é o padding horizontal do pai (#477): a lista sai dele com margem
 * negativa e o devolve por dentro, no `contentContainerStyle`. Assim o primeiro
 * card continua alinhado ao resto da tela, mas os cards rolam até a borda em vez
 * de sumirem cortados no padding.
 */
export function Carousel<T>({
  data,
  renderItem,
  keyExtractor,
  itemWidth,
  gap = 12,
  className,
  showDots = true,
  bleed = 0,
}: {
  data: T[];
  renderItem: ListRenderItem<T>;
  keyExtractor: (item: T, index: number) => string;
  itemWidth: number;
  gap?: number;
  className?: string;
  showDots?: boolean;
  bleed?: number;
}) {
  const [active, setActive] = useState(0);
  const interval = itemWidth + gap;
  const list = useRef<FlatList<T>>(null);
  const reduced = useReducedMotion();
  const current = Math.min(active, data.length - 1);

  // Só a parada atualiza a posição. Durante o gesto a rolagem fica na thread nativa.
  function settle({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) {
    setActive(
      carouselIndex(
        e.contentOffset.x,
        interval,
        e.contentSize.width - e.layoutMeasurement.width,
        data.length,
      ),
    );
  }
  function goTo(index: number) {
    if (index < 0 || index >= data.length) return;
    setActive(index);
    list.current?.scrollToOffset({ offset: index * interval, animated: !reduced });
  }

  return (
    <View className={className}>
      <FlatList
        ref={list}
        horizontal
        data={data}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        showsHorizontalScrollIndicator={false}
        style={bleed ? { marginHorizontal: -bleed } : undefined}
        contentContainerStyle={bleed ? { paddingHorizontal: bleed } : undefined}
        snapToInterval={interval}
        decelerationRate="fast"
        ItemSeparatorComponent={() => <View style={{ width: gap }} />}
        onScrollEndDrag={settle}
        onMomentumScrollEnd={settle}
        // Sem isto o React Native mede cada item durante a rolagem, o que
        // aparece como engasgo no primeiro swipe.
        getItemLayout={(_, index) => ({
          length: interval,
          offset: bleed + interval * index,
          index,
        })}
      />
      {showDots && data.length > 1 ? (
        <View className="mt-1 flex-row items-center justify-center gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Anterior"
            accessibilityState={{ disabled: current === 0 }}
            disabled={current === 0}
            onPress={() => goTo(current - 1)}
            className={cn(
              'h-11 w-11 items-center justify-center rounded-full',
              current === 0 && 'opacity-40',
            )}
          >
            <Icon name="chevL" size={18} />
          </Pressable>
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={`${current + 1} de ${data.length}`}
            accessibilityLiveRegion="polite"
            className="flex-row items-center gap-1.5"
          >
            {data.map((item, index) => (
              <View
                key={keyExtractor(item, index)}
                className={cn(
                  'h-1.5 rounded-full',
                  index === current ? 'w-4 bg-primary' : 'w-1.5 bg-border-strong',
                )}
              />
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Próximo"
            accessibilityState={{ disabled: current === data.length - 1 }}
            disabled={current === data.length - 1}
            onPress={() => goTo(current + 1)}
            className={cn(
              'h-11 w-11 items-center justify-center rounded-full',
              current === data.length - 1 && 'opacity-40',
            )}
          >
            <Icon name="chevR" size={18} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
