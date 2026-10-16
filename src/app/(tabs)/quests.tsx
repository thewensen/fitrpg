import { View } from 'react-native';
import { STATS } from '../../game/exercises';
import { useGame } from '../../store';
import { Bar, Button, C, Card, Label, Screen, T, Title } from '../../ui';
import { useHero } from '../../useHero';

function untilMidnight(): string {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.floor((end.getTime() - now.getTime()) / 60000);
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export default function Quests() {
  const { quests } = useHero();
  const claimQuest = useGame((s) => s.claimQuest);

  return (
    <Screen>
      <Title>Quest Board</Title>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Label>DAILY QUESTS</Label>
        <T size={12} color={C.muted}>Reset in {untilMidnight()}</T>
      </View>
      {quests.map((q) => {
        const done = q.progress >= q.target;
        const color = STATS.find((s) => s.key === q.stat)?.color;
        return (
          <Card key={q.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <T weight="600" style={{ flex: 1 }}>{q.title}</T>
              <T weight="800" color={C.gold}>+{q.xp} XP</T>
            </View>
            <Bar pct={q.progress / q.target} color={color} height={8} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T size={13} color={C.muted}>{q.progress} / {q.target}</T>
              {q.claimed ? (
                <T size={13} weight="800" color={C.teal}>Claimed</T>
              ) : (
                <Button title="Claim" disabled={!done} onPress={() => claimQuest(q)} style={{ minHeight: 44 }} />
              )}
            </View>
          </Card>
        );
      })}
      <T size={13} color={C.muted}>
        Quests track what you log today and scale with your level. Weekly bosses and raids are coming after the MVP.
      </T>
    </Screen>
  );
}
