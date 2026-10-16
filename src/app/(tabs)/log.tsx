import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, TextInput, View } from 'react-native';
import { findExercise } from '../../game/exercises';
import { bestE1rm, fromKg, toKg, type SessionResult } from '../../game/engine';
import type { Exercise, SetLog, Unit } from '../../game/types';
import { useGame } from '../../store';
import { Button, C, Card, Label, Screen, T, Title, input } from '../../ui';

const REST_SECONDS = 90;

function NumField({ value, onChange, label, width = 72 }: {
  value: number | undefined;
  onChange: (n: number | undefined) => void;
  label: string;
  width?: number;
}) {
  const [text, setText] = useState(value === undefined ? '' : String(Math.round(value * 10) / 10));
  return (
    <TextInput
      accessibilityLabel={label}
      value={text}
      placeholder={label}
      placeholderTextColor={C.muted}
      keyboardType="decimal-pad"
      onChangeText={(t) => {
        setText(t);
        const n = parseFloat(t.replace(',', '.'));
        onChange(Number.isFinite(n) && n >= 0 ? n : undefined);
      }}
      style={[input, { width, textAlign: 'center' }]}
    />
  );
}

function SetRow({ ex, set, index, unit, onChange, onRemove }: {
  ex: Exercise;
  set: SetLog;
  index: number;
  unit: Unit;
  onChange: (s: SetLog) => void;
  onRemove: () => void;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={set.warmup ? 'Warm-up set, tap to make working set' : 'Working set, tap to mark warm-up'}
        onPress={() => onChange({ ...set, warmup: !set.warmup })}
        style={{ width: 36, minHeight: 44, justifyContent: 'center' }}
      >
        <T weight="800" color={set.warmup ? C.muted : C.text}>{set.warmup ? 'W' : index + 1}</T>
      </Pressable>
      {ex.kind === 'strength' && (
        <NumField label={unit} value={set.weight === undefined ? undefined : fromKg(set.weight, unit)} onChange={(n) => onChange({ ...set, weight: n === undefined ? undefined : toKg(n, unit) })} width={84} />
      )}
      {(ex.kind === 'strength' || ex.kind === 'bodyweight') && (
        <NumField label="reps" value={set.reps} onChange={(n) => onChange({ ...set, reps: n === undefined ? undefined : Math.round(n) })} />
      )}
      {(ex.kind === 'cardio' || ex.kind === 'mobility') && (
        <NumField label="min" value={set.minutes} onChange={(n) => onChange({ ...set, minutes: n })} />
      )}
      {ex.kind === 'cardio' && <NumField label="km" value={set.km} onChange={(n) => onChange({ ...set, km: n })} />}
      <View style={{ flex: 1 }} />
      <Pressable accessibilityRole="button" accessibilityLabel="Remove set" onPress={onRemove} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <T color={C.muted} size={18}>✕</T>
      </Pressable>
    </View>
  );
}

function useRestTimer() {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => (Date.now() >= endsAt ? setEndsAt(null) : tick((n) => n + 1)), 500);
    return () => clearInterval(id);
  }, [endsAt]);
  const left = endsAt ? Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)) : 0;
  return { left, start: () => setEndsAt(Date.now() + REST_SECONDS * 1000), stop: () => setEndsAt(null) };
}

export default function Log() {
  const g = useGame();
  const unit = g.profile?.unit ?? 'kg';
  const rest = useRestTimer();
  const [result, setResult] = useState<SessionResult | null>(null);

  if (!g.active)
    return (
      <Screen>
        <Title>Enter the dungeon</Title>
        <T color={C.muted}>Start a workout, add exercises, and log each set. Personal records land as critical hits for double XP.</T>
        <Button title="Start workout" onPress={g.startWorkout} />
        <ResultModal result={result} onClose={() => setResult(null)} />
      </Screen>
    );

  const finish = () => {
    const r = g.finishWorkout();
    rest.stop();
    if (r) setResult(r);
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title>Workout</Title>
        {rest.left > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Stop rest timer" onPress={rest.stop} style={{ backgroundColor: C.panel2, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' }}>
            <T weight="800" color={C.teal}>Rest {Math.floor(rest.left / 60)}:{String(rest.left % 60).padStart(2, '0')}</T>
          </Pressable>
        )}
      </View>

      {g.active.entries.map((en, i) => {
        const ex = findExercise(en.exerciseId, g.customExercises);
        if (!ex) return null;
        const best = ex.kind === 'strength' ? bestE1rm(g.sessions, ex.id) : 0;
        return (
          <Card key={`${i}-${en.exerciseId}-${g.active!.entries.length}`}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <T size={18} weight="800">{ex.name}</T>
                <T size={12} color={C.muted}>
                  {ex.stat} · {ex.muscle}{best > 0 ? ` · est. 1RM ${Math.round(fromKg(best, unit))} ${unit}` : ''}
                </T>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${ex.name}`} onPress={() => g.removeEntry(i)} style={{ minHeight: 44, justifyContent: 'center' }}>
                <T size={13} color={C.danger}>Remove</T>
              </Pressable>
            </View>
            {en.sets.map((s, j) => (
              <SetRow key={`${j}-${en.sets.length}`} ex={ex} set={s} index={en.sets.slice(0, j).filter((x) => !x.warmup).length} unit={unit} onChange={(n) => g.updateSet(i, j, n)} onRemove={() => g.removeSet(i, j)} />
            ))}
            <Button
              title="+ Add set"
              kind="ghost"
              onPress={() => {
                const last = en.sets[en.sets.length - 1];
                g.addSet(i, last ? { ...last, warmup: false } : {});
                if (en.sets.length > 0 && (ex.kind === 'strength' || ex.kind === 'bodyweight')) rest.start();
              }}
            />
          </Card>
        );
      })}

      <Button title="+ Add exercise" kind="ghost" onPress={() => router.push('/pick')} />
      <Button title="Finish & claim rewards" onPress={finish} />
      <Button
        title="Discard workout"
        kind="danger"
        onPress={() =>
          Alert.alert('Discard workout?', 'Nothing from this session will be saved.', [
            { text: 'Keep going', style: 'cancel' },
            { text: 'Discard', style: 'destructive', onPress: g.cancelWorkout },
          ])
        }
      />
      <Label>TIP</Label>
      <T size={13} color={C.muted}>Tap a set number to mark it as a warm-up. Warm-ups earn a little XP and never count as PRs.</T>
    </Screen>
  );
}

function ResultModal({ result, onClose }: { result: SessionResult | null; onClose: () => void }) {
  const custom = useGame((s) => s.customExercises);
  return (
    <Modal visible={!!result} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000C', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: C.panel, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, gap: 12 }}>
          <Label>QUEST COMPLETE</Label>
          <T size={40} weight="800" color={C.gold}>+{result?.xp ?? 0} XP</T>
          {result && result.prs.length > 0 && (
            <View style={{ backgroundColor: C.goldDark, borderColor: C.gold, borderWidth: 2, borderRadius: 16, padding: 14, gap: 4 }}>
              <T size={24} weight="800" color={C.gold}>CRIT!</T>
              <T>New PR: {result.prs.map((id) => findExercise(id, custom)?.name ?? id).join(', ')} — double XP</T>
            </View>
          )}
          <T color={C.muted}>
            {Object.entries(result?.statXp ?? {}).map(([k, v]) => `${k} +${v}`).join('  ·  ')}
          </T>
          <Button title="Collect" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
