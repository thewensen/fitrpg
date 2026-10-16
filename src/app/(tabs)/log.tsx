import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import { findExercise } from '../../game/exercises';
import { fromKg, toKg, type SessionResult } from '../../game/engine';
import { computePower, effectiveE1rm, liftValue } from '../../game/performance';
import type { Exercise, LiftId, Rir, SetLog, Unit } from '../../game/types';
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

const RIR_OPTIONS: { value: Rir; label: string }[] = [
  { value: 0, label: '0–1' },
  { value: 2, label: '2–3' },
  { value: 4, label: '4+' },
];

function SetRow({ ex, set, index, unit, best, onChange, onRemove }: {
  ex: Exercise;
  set: SetLog;
  index: number;
  unit: Unit;
  /** Best estimated 1RM before this workout, to flag suspicious jumps. */
  best: number;
  onChange: (s: SetLog) => void;
  onRemove: () => void;
}) {
  const lifting = ex.kind === 'strength' || ex.kind === 'bodyweight';
  const bigJump = ex.kind === 'strength' && best > 0 && effectiveE1rm(set) > best * 1.1;
  return (
    <View style={{ gap: 6 }}>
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
    {lifting && !set.warmup && (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 44 }}>
        <T size={12} color={C.muted}>Reps left</T>
        {RIR_OPTIONS.map((o) => (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityLabel={`${o.label} reps left in the tank`}
            accessibilityState={{ selected: set.rir === o.value }}
            onPress={() => onChange({ ...set, rir: set.rir === o.value ? undefined : o.value })}
            style={{ minHeight: 36, minWidth: 48, paddingHorizontal: 10, borderRadius: 10, justifyContent: 'center', alignItems: 'center', backgroundColor: set.rir === o.value ? C.gold : C.panel2 }}
          >
            <T size={13} weight="800" color={set.rir === o.value ? C.bg : C.text}>{o.label}</T>
          </Pressable>
        ))}
      </View>
    )}
    {bigJump && (
      <T size={12} color={C.gold} style={{ paddingLeft: 44 }}>Over 10% above your best. Double-check the numbers, and keep form solid.</T>
    )}
    </View>
  );
}

function useRestTimer() {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!endsAt) return;
    const update = () => {
      const s = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setEndsAt(null);
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [endsAt]);
  return {
    left: endsAt ? left : 0,
    start: () => setEndsAt(Date.now() + REST_SECONDS * 1000),
    stop: () => setEndsAt(null),
  };
}

export default function Log() {
  const g = useGame();
  const unit = g.profile?.unit ?? 'kg';
  const rest = useRestTimer();
  const [result, setResult] = useState<Outcome | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  if (!g.active)
    return (
      <Screen>
        <Title>Enter the dungeon</Title>
        <T color={C.muted}>Start a workout, add exercises, and log each set. Rate how many reps you had left on each set. Hard sets earn Renown; beating your best raises your level.</T>
        <Button title="Start workout" onPress={g.startWorkout} />
        <ResultModal result={result} onClose={() => setResult(null)} />
      </Screen>
    );

  const finish = () => {
    const power = () => {
      const { sessions, profile } = useGame.getState();
      return profile ? computePower(sessions, profile.bodyweight, profile.heroClass).power : 0;
    };
    const before = power();
    const r = g.finishWorkout();
    rest.stop();
    if (r) setResult({ ...r, powerGain: power() - before });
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
        const best = ex.kind === 'strength' ? bestOf(g.sessions, ex.id) : 0;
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
              <SetRow key={`${j}-${en.sets.length}`} ex={ex} set={s} index={en.sets.slice(0, j).filter((x) => !x.warmup).length} unit={unit} best={best} onChange={(n) => g.updateSet(i, j, n)} onRemove={() => g.removeSet(i, j)} />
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
      {confirmDiscard ? (
        <Card>
          <T weight="800">Discard this workout?</T>
          <T size={13} color={C.muted}>Nothing from this session will be saved.</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Keep going" kind="ghost" style={{ flex: 1 }} onPress={() => setConfirmDiscard(false)} />
            <Button title="Discard" kind="danger" style={{ flex: 1 }} onPress={() => { g.cancelWorkout(); setConfirmDiscard(false); }} />
          </View>
        </Card>
      ) : (
        <Button title="Discard workout" kind="danger" onPress={() => setConfirmDiscard(true)} />
      )}
      <Label>TIPS</Label>
      <T size={13} color={C.muted}>
        Tap a set number to mark it as a warm-up. Sets with 0–3 reps left count as hard sets. 4+ left earns little and isn’t used to estimate your max.
      </T>
    </Screen>
  );
}

type Outcome = SessionResult & { powerGain: number };

/** Best estimated 1RM so far, for exercises that aren't scored lifts too. */
function bestOf(sessions: ReturnType<typeof useGame.getState>['sessions'], id: string): number {
  let best = 0;
  for (const s of sessions) for (const e of s.entries) if (e.exerciseId === id) for (const x of e.sets) best = Math.max(best, effectiveE1rm(x));
  return best || liftValue(sessions, id as LiftId);
}

function ResultModal({ result, onClose }: { result: Outcome | null; onClose: () => void }) {
  const custom = useGame((s) => s.customExercises);
  return (
    <Modal visible={!!result} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000C', justifyContent: 'flex-end' }}>
        <View style={{ backgroundColor: C.panel, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, gap: 12 }}>
          <Label>QUEST COMPLETE</Label>
          <T size={40} weight="800" color={C.gold}>+{result?.xp ?? 0} Renown</T>
          {result && result.prs.length > 0 && (
            <View style={{ backgroundColor: C.goldDark, borderColor: C.gold, borderWidth: 2, borderRadius: 16, padding: 14, gap: 4 }}>
              <T size={24} weight="800" color={C.gold}>NEW RECORD!</T>
              <T>{result.prs.map((id) => findExercise(id, custom)?.name ?? id).join(', ')}</T>
            </View>
          )}
          <T color={C.muted}>
            {result && result.powerGain > 0.005
              ? result.powerGain >= 1
                ? `+${result.powerGain.toFixed(1)} levels. You got stronger.`
                : `+${Math.round(result.powerGain * 100)}% of a level. You got stronger.`
              : 'No level change this time. Renown still counts toward loot.'}
          </T>
          <Button title="Collect" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
