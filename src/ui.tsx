import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const C = {
  bg: '#12141C',
  panel: '#1C2030',
  panel2: '#232840',
  line: '#2B3150',
  text: '#EDEAF2',
  muted: '#A9A6B8',
  gold: '#E8B34A',
  goldDark: '#3A2A12',
  teal: '#4FC3B0',
  danger: '#F25C78',
};

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={{ flex: 1, padding: 20, gap: 16 }}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function T({ children, style, size = 15, weight, color = C.text }: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  size?: number;
  weight?: '400' | '600' | '800';
  color?: string;
}) {
  return <Text style={[{ color, fontSize: size, fontWeight: weight }, style]}>{children}</Text>;
}

export const Title = ({ children }: { children: ReactNode }) => (
  <T size={28} weight="800">{children}</T>
);

export const Label = ({ children }: { children: ReactNode }) => (
  <T size={12} weight="800" color={C.muted} style={{ letterSpacing: 1.5 }}>{children}</T>
);

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, { backgroundColor: C.panel }, style]}>{children}</View>;
}

export function Bar({ pct, color = C.teal, height = 10 }: { pct: number; color?: string; height?: number }) {
  return (
    <View style={{ height, backgroundColor: C.line, borderRadius: height, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%`, height: '100%', backgroundColor: color }} />
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', disabled, style }: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = kind === 'primary' ? C.gold : C.panel2;
  const fg = kind === 'primary' ? C.bg : kind === 'danger' ? C.danger : C.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, style]}
    >
      <T weight="800" color={fg}>{title}</T>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[s.chip, { borderColor: C.line }, active && { backgroundColor: C.gold, borderColor: C.gold }]}
    >
      <T size={14} weight="600" color={active ? C.bg : C.text}>{label}</T>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 18, padding: 16, gap: 10 },
  btn: { minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
});

/** Text input style. A getter so it picks up the current realm's colors. */
export const input: TextStyle = {
  get backgroundColor() {
    return C.panel2;
  },
  get color() {
    return C.text;
  },
  borderRadius: 12,
  paddingHorizontal: 12,
  minHeight: 48,
  fontSize: 17,
  fontWeight: '600',
};
