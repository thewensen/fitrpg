import { router } from 'expo-router';
import { Alert, Pressable, View } from 'react-native';
import { findExercise } from '../../game/exercises';
import { dayKey, fromKg } from '../../game/engine';
import { useGame } from '../../store';
import { C, Card, Label, Screen, T, Title } from '../../ui';

export default function History() {
  const sessions = useGame((s) => s.sessions);
  const custom = useGame((s) => s.customExercises);
  const unit = useGame((s) => s.profile?.unit ?? 'kg');
  const deleteSession = useGame((s) => s.deleteSession);

  const weekAgo = Date.now() - 7 * 864e5;
  const week = sessions.filter((s) => new Date(s.date).getTime() >= weekAgo && s.kind === 'workout');
  const volume = week.reduce(
    (n, s) => n + s.entries.reduce((m, e) => m + e.sets.reduce((k, x) => k + (x.warmup ? 0 : (x.weight ?? 0) * (x.reps ?? 0)), 0), 0),
    0,
  );
  const prs = sessions.reduce((n, s) => n + s.prs.length, 0);
  const sorted = [...sessions].reverse();

  return (
    <Screen>
      <Title>Chronicle</Title>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[
          ['Workouts (7d)', String(week.length)],
          [`Volume (7d, ${unit})`, Math.round(fromKg(volume, unit)).toLocaleString()],
          ['PRs all-time', String(prs)],
        ].map(([label, value]) => (
          <Card key={label} style={{ flex: 1, padding: 12, gap: 2 }}>
            <T size={22} weight="800">{value}</T>
            <T size={11} color={C.muted}>{label}</T>
          </Card>
        ))}
      </View>

      <Label>SESSIONS</Label>
      {sorted.length === 0 && <T color={C.muted}>No sessions yet. Your legend starts with the first set.</T>}
      {sorted.map((s) => (
        <Card key={s.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T weight="800">
              {s.kind === 'recovery' ? 'Recovery day' : 'Workout'} · {dayKey(s.date)}
            </T>
            <T weight="800" color={C.gold}>+{s.xp} XP</T>
          </View>
          {s.entries.map((e, i) => {
            const ex = findExercise(e.exerciseId, custom);
            const work = e.sets.filter((x) => !x.warmup);
            const summary = work
              .map((x) =>
                x.minutes !== undefined
                  ? `${x.minutes} min${x.km ? ` / ${x.km} km` : ''}`
                  : x.weight
                    ? `${Math.round(fromKg(x.weight, unit) * 10) / 10}×${x.reps}`
                    : `${x.reps} reps`,
              )
              .join(', ');
            return (
              <Pressable key={i} accessibilityRole="link" onPress={() => router.push(`/progress/${e.exerciseId}`)} style={{ minHeight: 44, justifyContent: 'center' }}>
                <T weight="600">
                  {ex?.name ?? 'Unknown'}
                  {s.prs.includes(e.exerciseId) ? <T weight="800" color={C.gold}>  PR</T> : null}
                </T>
                <T size={13} color={C.muted}>{summary}</T>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              Alert.alert('Delete session?', 'Its XP will be removed too.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => deleteSession(s.id) },
              ])
            }
            style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
          >
            <T size={13} color={C.danger}>Delete</T>
          </Pressable>
        </Card>
      ))}
    </Screen>
  );
}
