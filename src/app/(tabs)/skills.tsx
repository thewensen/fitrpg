import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { skillBonus } from '../../game/engine';
import { W } from '../../theme';
import { ThemePicker } from '../../ThemePicker';
import { useGame } from '../../store';
import { Bar, Button, C, Card, Label, Screen, T, Title } from '../../ui';
import { useHero } from '../../useHero';

export default function Skills() {
  const { skills } = useHero();
  const resetAll = useGame((s) => s.resetAll);
  const [confirmReset, setConfirmReset] = useState(false);
  const unlocked = skills.filter((s) => s.unlocked).length;
  const nextId = skills.find((s) => !s.unlocked)?.id;

  return (
    <Screen>
      <Title>Skill Tree</Title>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Label>STRENGTH BRANCH</Label>
        <T size={13} color={C.muted}>{unlocked} / {skills.length} · +{Math.round(skillBonus(skills) * 100)}% STR {W.currency}</T>
      </View>
      {skills.map((s, i) => (
        <View key={s.id} style={{ alignItems: 'stretch' }}>
          {i > 0 && <View style={{ width: 3, height: 14, marginLeft: 32, backgroundColor: s.unlocked ? '#FF8A65' : C.line }} />}
          <Card style={{ borderWidth: 2, borderColor: s.unlocked ? '#FF8A65' : s.id === nextId ? C.gold : 'transparent', opacity: s.unlocked || s.id === nextId ? 1 : 0.6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T size={17} weight="800">{s.name}</T>
              <T size={12} weight="800" color={s.unlocked ? '#FF8A65' : s.id === nextId ? C.gold : C.muted}>
                {s.unlocked ? 'UNLOCKED' : s.id === nextId ? 'NEXT' : 'LOCKED'}
              </T>
            </View>
            <T size={13} color={C.muted}>{s.requirement}</T>
            <Bar pct={s.progress} color="#FF8A65" height={8} />
            <T size={12} color={C.muted}>Perk: {s.perk}</T>
          </Card>
        </View>
      ))}
      <T size={13} color={C.muted}>Cardio and Bodyweight branches unlock in a later update.</T>
      <Label>REALM</Label>
      <ThemePicker onChange={() => setTimeout(() => router.navigate('/skills'), 0)} />
      {confirmReset ? (
        <Card>
          <T weight="800">Reset your hero?</T>
          <T size={13} color={C.muted}>This deletes your profile and every logged session on this device.</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => setConfirmReset(false)} />
            <Button title="Reset" kind="danger" style={{ flex: 1 }} onPress={resetAll} />
          </View>
        </Card>
      ) : (
        <Button title="Reset hero" kind="danger" onPress={() => setConfirmReset(true)} />
      )}
    </Screen>
  );
}
