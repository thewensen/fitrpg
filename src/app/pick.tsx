import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';
import { EXERCISES, STATS } from '../game/exercises';
import type { ExerciseKind, Stat } from '../game/types';
import { useGame } from '../store';
import { Button, C, Chip, Label, Screen, T, input } from '../ui';

const KINDS: { key: ExerciseKind; label: string; stat: Stat }[] = [
  { key: 'strength', label: 'Weights', stat: 'STR' },
  { key: 'bodyweight', label: 'Bodyweight', stat: 'STR' },
  { key: 'cardio', label: 'Cardio', stat: 'END' },
  { key: 'mobility', label: 'Mobility', stat: 'DEX' },
];

export default function Pick() {
  const custom = useGame((s) => s.customExercises);
  const addExercise = useGame((s) => s.addExercise);
  const addCustom = useGame((s) => s.addCustomExercise);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<ExerciseKind | null>(null);
  const [creating, setCreating] = useState(false);
  const [newKind, setNewKind] = useState<ExerciseKind>('strength');
  const [newStat, setNewStat] = useState<Stat>('STR');

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return [...custom, ...EXERCISES].filter(
      (e) => (!kind || e.kind === kind) && (!needle || `${e.name} ${e.muscle}`.toLowerCase().includes(needle)),
    );
  }, [q, kind, custom]);

  const pick = (id: string) => {
    addExercise(id);
    router.back();
  };

  return (
    <Screen scroll={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T size={24} weight="800">Add exercise</T>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <T color={C.gold} weight="800">Close</T>
        </Pressable>
      </View>
      <TextInput accessibilityLabel="Search exercises" value={q} onChangeText={setQ} placeholder="Search or name a new exercise" placeholderTextColor={C.muted} style={input} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {KINDS.map((k) => (
          <Chip key={k.key} label={k.label} active={kind === k.key} onPress={() => setKind(kind === k.key ? null : k.key)} />
        ))}
      </View>

      {creating ? (
        <View style={{ gap: 10 }}>
          <Label>NEW EXERCISE: {q.trim() || '…'}</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {KINDS.map((k) => (
              <Chip key={k.key} label={k.label} active={newKind === k.key} onPress={() => { setNewKind(k.key); setNewStat(k.stat); }} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {STATS.filter((s) => s.key !== 'WIL').map((s) => (
              <Chip key={s.key} label={s.key} active={newStat === s.key} onPress={() => setNewStat(s.key)} />
            ))}
          </View>
          <Button
            title="Create & add"
            disabled={!q.trim()}
            onPress={() => pick(addCustom({ name: q.trim(), kind: newKind, stat: newStat, muscle: 'Custom' }))}
          />
          <Button title="Cancel" kind="ghost" onPress={() => setCreating(false)} />
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(e) => e.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 8, paddingBottom: 40 }}
          ListFooterComponent={<Button title="+ Create custom exercise" kind="ghost" onPress={() => setCreating(true)} />}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => pick(item.id)} style={{ backgroundColor: C.panel, borderRadius: 14, padding: 14, minHeight: 56 }}>
              <T weight="800">{item.name}</T>
              <T size={12} color={STATS.find((s) => s.key === item.stat)?.color}>{item.stat} · {item.muscle}</T>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}
