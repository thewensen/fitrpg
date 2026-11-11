import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { CLASSES } from '../game/exercises';
import { toKg } from '../game/engine';
import type { Experience, Goal, HeroClass, Unit } from '../game/types';
import { W } from '../theme';
import { ThemePicker } from '../ThemePicker';
import { useGame } from '../store';
import { Button, C, Card, Chip, Label, Screen, T, Title, input } from '../ui';

const GOALS: { key: Goal; label: string; cls: HeroClass }[] = [
  { key: 'strength', label: 'Get stronger', cls: 'warrior' },
  { key: 'endurance', label: 'Build endurance', cls: 'ranger' },
  { key: 'mobility', label: 'Move better', cls: 'monk' },
  { key: 'general', label: 'All-round fitness', cls: 'paladin' },
];

export default function Onboarding() {
  const setProfile = useGame((s) => s.setProfile);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState<Goal>('general');
  const [experience, setExperience] = useState<Experience>('beginner');
  const [unit, setUnit] = useState<Unit>('kg');
  const [bw, setBw] = useState('');
  const [heroClass, setHeroClass] = useState<HeroClass>('paladin');

  const bodyweight = parseFloat(bw.replace(',', '.'));
  const valid = name.trim().length > 0 && bodyweight > 20 && bodyweight < 700;

  if (step === 0)
    return (
      <Screen>
        <Title>Choose your realm</Title>
        <T color={C.muted}>Pick the world your training lives in. You can change it any time.</T>
        <ThemePicker />
        <Button title="Next: create your hero" onPress={() => setStep(1)} />
      </Screen>
    );

  if (step === 1)
    return (
      <Screen>
        <Title>Create your hero</Title>
        <T color={C.muted}>Every rep you log makes your character stronger.</T>
        <Label>HERO NAME</Label>
        <TextInput accessibilityLabel="Hero name" value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={C.muted} style={input} />
        <Label>MAIN GOAL</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {GOALS.map((g) => (
            <Chip key={g.key} label={g.label} active={goal === g.key} onPress={() => { setGoal(g.key); setHeroClass(g.cls); }} />
          ))}
        </View>
        <Label>EXPERIENCE</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(['beginner', 'intermediate', 'advanced'] as const).map((x) => (
            <Chip key={x} label={x[0].toUpperCase() + x.slice(1)} active={experience === x} onPress={() => setExperience(x)} />
          ))}
        </View>
        <Label>BODYWEIGHT</Label>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput accessibilityLabel="Bodyweight" value={bw} onChangeText={setBw} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={C.muted} style={[input, { flex: 1 }]} />
          <Chip label="kg" active={unit === 'kg'} onPress={() => setUnit('kg')} />
          <Chip label="lb" active={unit === 'lb'} onPress={() => setUnit('lb')} />
        </View>
        <T size={13} color={C.muted}>Used for strength skill unlocks (e.g. deadlift 1.5× bodyweight).</T>
        <Button title="Next: choose a class" disabled={!valid} onPress={() => setStep(2)} />
      </Screen>
    );

  return (
    <Screen>
      <Title>Choose your class</Title>
      <T color={C.muted}>Your class decides what your level measures, and earns bonus {W.currency} for its favourite training. You can still do anything.</T>
      {(Object.keys(CLASSES) as HeroClass[]).map((k) => (
        <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: heroClass === k }} onPress={() => setHeroClass(k)}>
          <Card style={{ borderWidth: 2, borderColor: heroClass === k ? C.gold : 'transparent' }}>
            <T size={20} weight="800">{W.classes[k]}</T>
            <T color={C.muted}>{CLASSES[k].blurb}</T>
          </Card>
        </Pressable>
      ))}
      <Button
        title="Begin your quest"
        onPress={() =>
          setProfile({ name: name.trim(), heroClass, goal, experience, unit, bodyweight: toKg(bodyweight, unit) })
        }
      />
      <Button title="Back" kind="ghost" onPress={() => setStep(1)} />
    </Screen>
  );
}
