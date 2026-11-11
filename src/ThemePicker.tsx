import { Pressable, View } from 'react-native';
import { useGame } from './store';
import { THEMES } from './theme';
import { C, T } from './ui';

/** Realm picker: each option previews its own colors. */
export function ThemePicker({ onChange }: { onChange?: () => void }) {
  const current = useGame((s) => s.theme);
  const setTheme = useGame((s) => s.setTheme);
  return (
    <View style={{ gap: 10 }}>
      {THEMES.map((t) => {
        const active = t.id === current;
        return (
          <Pressable
            key={t.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => {
              if (active) return;
              setTheme(t.id);
              onChange?.();
            }}
            style={{ backgroundColor: t.colors.panel, borderRadius: 16, padding: 14, gap: 6, borderWidth: 2, borderColor: active ? t.colors.gold : t.colors.line }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T size={17} weight="800" color={t.colors.text}>{t.name}</T>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {[t.colors.gold, t.colors.teal, t.colors.danger].map((c) => (
                  <View key={c} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c }} />
                ))}
              </View>
            </View>
            <T size={13} color={t.colors.muted}>{t.tagline}</T>
            <T size={12} color={t.colors.muted}>
              {t.words.classes.warrior} · {t.words.classes.ranger} · {t.words.classes.monk} · {t.words.classes.paladin}
            </T>
            {active && <T size={12} weight="800" color={t.colors.gold}>CURRENT REALM</T>}
          </Pressable>
        );
      })}
      <T size={12} color={C.muted}>Changing realm only changes looks and names. Your progress stays the same.</T>
    </View>
  );
}
