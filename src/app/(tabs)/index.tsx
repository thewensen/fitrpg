import { router } from 'expo-router';
import { View } from 'react-native';
import { CLASSES, STATS } from '../../game/exercises';
import { useGame } from '../../store';
import { Bar, Button, C, Card, Label, Screen, T } from '../../ui';
import { useHero } from '../../useHero';

export default function Hero() {
  const h = useHero();
  const logRecovery = useGame((s) => s.logRecovery);
  const active = useGame((s) => s.active);
  if (!h.profile) return null;
  const openQuests = h.quests.filter((q) => !q.claimed).length;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T size={22} weight="800" color={C.gold}>FitRPG</T>
        <View style={{ backgroundColor: '#2A1E14', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
          <T size={14} weight="800" color="#FFB25B">{h.streak}-day streak</T>
        </View>
      </View>

      <Card>
        <T size={12} weight="800" color={C.muted} style={{ letterSpacing: 1 }}>
          {CLASSES[h.profile.heroClass].name.toUpperCase()} · {h.profile.name}
        </T>
        <T size={32} weight="800">Level {h.level}</T>
        <Bar pct={h.intoLevel / h.levelSpan} />
        <T size={13} color={C.muted}>{h.intoLevel} / {h.levelSpan} XP · {h.toNext} to next level</T>
      </Card>

      <Label>ATTRIBUTES</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {STATS.map((s) => (
          <Card key={s.key} style={{ width: '31%', flexGrow: 1, gap: 2, padding: 12 }}>
            <T size={12} weight="800" color={s.color}>{s.key}</T>
            <T size={26} weight="800">{h.stats[s.key]}</T>
            <T size={11} color={C.muted}>{s.label}</T>
          </Card>
        ))}
      </View>

      <Card>
        <T weight="800">{h.trainedToday ? 'Streak secured today' : 'Keep your streak alive'}</T>
        <T size={13} color={C.muted}>
          {openQuests > 0 ? `${openQuests} daily quest${openQuests > 1 ? 's' : ''} waiting.` : 'All daily quests claimed!'}
          {' '}Rest days count if you log recovery.
        </T>
        <Button title={active ? 'Resume workout' : 'Start workout'} onPress={() => router.push('/log')} />
        {!h.trainedToday && <Button title="Log a recovery day (+30 XP)" kind="ghost" onPress={logRecovery} />}
      </Card>
    </Screen>
  );
}
