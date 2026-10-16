import { Tabs } from 'expo-router/tabs';
import { Modal, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { W } from '../../theme';
import { useGame } from '../../store';
import { Button, C, T } from '../../ui';
import { useHero } from '../../useHero';

const icons: Record<string, (c: string) => React.ReactNode> = {
  index: (c) => (
    <>
      <Circle cx={12} cy={8} r={4} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M4 21a8 8 0 0 1 16 0" stroke={c} strokeWidth={2} fill="none" />
    </>
  ),
  quests: (c) => <Path d="M5 3h12l2 3v15H5zM9 9h6M9 13h6" stroke={c} strokeWidth={2} fill="none" />,
  log: (c) => <Path d="M12 5v14M5 12h14" stroke={c} strokeWidth={2.5} fill="none" />,
  history: (c) => (
    <>
      <Rect x={4} y={5} width={16} height={15} rx={2} stroke={c} strokeWidth={2} fill="none" />
      <Path d="M4 10h16M9 3v4M15 3v4" stroke={c} strokeWidth={2} fill="none" />
    </>
  ),
  skills: (c) => (
    <Path d="M12 7v5m0 0-6 5m6-5 6 5M12 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4M6 17a2 2 0 1 1 0 4 2 2 0 0 1 0-4m12 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4" stroke={c} strokeWidth={2} fill="none" />
  ),
};

export default function TabsLayout() {
  const { level } = useHero();
  const seenLevel = useGame((s) => s.seenLevel);
  const setSeenLevel = useGame((s) => s.setSeenLevel);

  return (
    <>
      <Tabs
        screenOptions={({ route }) => ({
          headerShown: false,
          sceneStyle: { backgroundColor: C.bg },
          tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.line },
          tabBarActiveTintColor: C.gold,
          tabBarInactiveTintColor: C.muted,
          tabBarIcon: ({ color }) => (
            <Svg width={24} height={24} viewBox="0 0 24 24">{icons[route.name]?.(String(color))}</Svg>
          ),
        })}
      >
        <Tabs.Screen name="index" options={{ title: 'Hero' }} />
        <Tabs.Screen name="quests" options={{ title: 'Quests' }} />
        <Tabs.Screen name="log" options={{ title: 'Log' }} />
        <Tabs.Screen name="history" options={{ title: 'History' }} />
        <Tabs.Screen name="skills" options={{ title: 'Skills' }} />
      </Tabs>

      <Modal visible={level > seenLevel} transparent animationType="fade" onRequestClose={() => setSeenLevel(level)}>
        <View style={{ flex: 1, backgroundColor: '#000C', alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <View style={{ backgroundColor: C.panel, borderRadius: 24, padding: 28, gap: 12, alignItems: 'center', borderWidth: 2, borderColor: C.gold, alignSelf: 'stretch' }}>
            <T weight="800" color={C.gold} style={{ letterSpacing: 2 }}>{W.levelUp}</T>
            <T size={56} weight="800">{level}</T>
            <T color={C.muted} style={{ textAlign: 'center' }}>You got measurably stronger or fitter. That’s real progress, not grinding.</T>
            <Button title="Onward" onPress={() => setSeenLevel(level)} style={{ alignSelf: 'stretch' }} />
          </View>
        </View>
      </Modal>
    </>
  );
}
