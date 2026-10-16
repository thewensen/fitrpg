import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { fromKg } from '../../game/engine';
import { STATS } from '../../game/exercises';
import { liftDef } from '../../game/performance';
import { W } from '../../theme';
import { useGame } from '../../store';
import { Bar, Button, C, Card, Label, Screen, T } from '../../ui';
import { useHero } from '../../useHero';

export default function Hero() {
  const h = useHero();
  const logRecovery = useGame((s) => s.logRecovery);
  const active = useGame((s) => s.active);
  if (!h.profile) return null;
  const unit = h.profile.unit;
  const fmt = (id: Parameters<typeof liftDef>[0], v: number) => {
    const def = liftDef(id);
    if (def.category === 'strength') return `${Math.round(fromKg(v, unit))} ${unit} est. max`;
    if (def.category === 'endurance') return `${v.toFixed(1)} km/h`;
    return `${Math.round(v)} reps`;
  };
  const measured = h.power.lifts.filter((l) => l.value > 0);
  const boss = h.weekly.thisWeek;

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T size={22} weight="800" color={C.gold}>FitRPG</T>
        <View style={{ backgroundColor: C.goldDark, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 }}>
          <T size={14} weight="800" color={C.gold}>
            {h.weekly.streak}-week streak{h.weekly.shields > 0 ? ` · ${h.weekly.shields} shield${h.weekly.shields > 1 ? 's' : ''}` : ''}
          </T>
        </View>
      </View>

      <Card>
        <T size={12} weight="800" color={C.muted} style={{ letterSpacing: 1 }}>
          {W.classes[h.profile.heroClass].toUpperCase()} · {h.profile.name}
          {h.titles.length ? ` · ${h.titles[h.titles.length - 1]}` : ''}
        </T>
        <T size={32} weight="800">Level {h.level}</T>
        <Bar pct={h.progress} />
        <T size={13} color={C.muted}>
          {measured.length === 0
            ? 'Log a main lift, pull-ups, push-ups or a run of 1 km+ to set your level.'
            : `${Math.round(h.progress * 100)}% to level ${h.level + 1}. Your level is your best performance and never drops.`}
        </T>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <T size={12} weight="800" color={C.muted}>FORM (LAST 6 WEEKS)</T>
            <Bar pct={h.form} color="#7BD389" height={6} />
            <T size={12} color={C.muted}>{Math.round(h.form * 100)}% of your peak</T>
          </View>
          <View style={{ gap: 4 }}>
            <T size={12} weight="800" color={C.muted}>{W.currency.toUpperCase()}</T>
            <T size={20} weight="800" color={C.gold}>{h.renown}</T>
          </View>
        </View>
      </Card>

      {h.plateaus.length > 0 && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/quests')}>
          <Card style={{ backgroundColor: C.panel, borderWidth: 1, borderColor: C.danger }}>
            <T weight="800" color={C.danger}>Your {h.plateaus.map((l) => l.name).join(', ')} {h.plateaus.length > 1 ? 'are' : 'is'} {W.cursed}</T>
            <T size={13} color={C.muted}>No progress in 3+ weeks. Side quests are unlocked. Tap to choose one.</T>
          </Card>
        </Pressable>
      )}

      <Pressable accessibilityRole="button" onPress={() => router.push('/quests')}>
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T weight="800">{W.boss}</T>
            <T size={13} weight="800" color={boss.defeated ? C.teal : C.muted}>{boss.defeated ? 'DEFEATED' : `${Math.round(boss.damage * 100)}%`}</T>
          </View>
          <Bar pct={boss.damage} color={C.danger} height={8} />
          <T size={12} color={C.muted}>Cardio {boss.cardioMin}/150 min · Strength days {boss.strengthDays}/2</T>
        </Card>
      </Pressable>

      <Label>LIFTS & STANDARDS</Label>
      <Card style={{ gap: 12 }}>
        {h.power.lifts.map((l) => (
          <Pressable key={l.id} accessibilityRole="link" onPress={() => router.push(`/progress/${l.id}`)} style={{ gap: 4, minHeight: 44 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T weight="600">{l.name}</T>
              <T size={13} color={l.value > 0 ? C.text : C.muted}>{l.value > 0 ? `${fmt(l.id, l.value)} · ${l.tier}` : 'Not measured'}</T>
            </View>
            <Bar pct={(l.score % 20) / 20 || (l.score >= 120 ? 1 : 0)} color="#FF8A65" height={6} />
            {l.value > 0 && l.nextTarget !== null && (
              <T size={11} color={C.muted}>Next tier at {fmt(l.id, l.nextTarget)}</T>
            )}
          </Pressable>
        ))}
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

      <Button title={active ? 'Resume workout' : 'Start workout'} onPress={() => router.push('/log')} />
      {!h.trainedToday && <Button title={`Log a recovery day (+15 ${W.currency})`} kind="ghost" onPress={logRecovery} />}
    </Screen>
  );
}
