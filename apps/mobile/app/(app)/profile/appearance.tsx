import { useState } from 'react';
import { haptic, hapticsEnabled, setHapticsEnabled } from '@/theme/haptics';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { THEME_PREFERENCE_LABELS, THEME_PREFERENCES, type ThemePreference } from '@fatia/design';
import { Screen } from '@/components/layout/screen';
import { Segmented, Switch } from '@/components/ui/selection';
import { useTheme } from '@/theme/theme-provider';

/**
 * Perfil → Aparência (ADR 041), igual à da web. Sistema (padrão), Escuro ou
 * Claro; a escolha fica neste celular e vale na hora.
 */
export default function AppearanceScreen() {
  const { preference, theme, setPreference } = useTheme();
  const [feedback, setFeedback] = useState(hapticsEnabled);
  const now = theme === 'dark' ? 'escuro' : 'claro';
  return (
    <Screen>
      <View className="gap-4 p-4">
        <Segmented<ThemePreference>
          label="Tema"
          value={preference}
          onChange={setPreference}
          options={THEME_PREFERENCES.map((p) => ({ value: p, label: THEME_PREFERENCE_LABELS[p] }))}
        />
        <Text accessibilityLiveRegion="polite" className="text-sm text-muted-foreground">
          {preference === 'system'
            ? `Seguindo o sistema: agora está ${now}.`
            : `Sempre ${now}, mesmo que o sistema mude.`}
        </Text>
        <View className="flex-row items-center gap-4 rounded-card bg-card p-4">
          <Text className="flex-1 font-sans-semibold">Vibração ao interagir</Text>
          <Switch
            checked={feedback}
            label="Vibração ao interagir"
            feedback={false}
            onCheckedChange={(value) => {
              setFeedback(value);
              void setHapticsEnabled(value);
              if (value) haptic('selection');
            }}
          />
        </View>
      </View>
    </Screen>
  );
}
