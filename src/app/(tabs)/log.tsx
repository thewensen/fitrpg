import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, TextInput, Vibration, View } from 'react-native';
import { findExercise } from '../../game/exercises';
import { fromKg, toKg, type SessionResult } from '../../game/engine';
import { computePower, effectiveE1rm, liftValue } from '../../game/performance';
import { REST_STEP, STARTER_ROUTINES, clampRest, entriesToItems, lastSets, restSeconds } from '../../game/routines';
import type { Exercise, LiftId, Rir, SetLog, Unit } from '../../game/types';
import { W } from '../../theme';
import { useGame } from '../../store';
import { Button, C, Card, Label, Screen, T, Title, input } from '../../ui';

const fmtTime = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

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

function SetRow({ ex, set, index, unit, best, onChange, onRemove, onComplete }: {
  ex: Exercise;
  set: SetLog;
  index: number;
  unit: Unit;
  /** Best estimated 1RM before this workout, to flag suspicious jumps. */
  best: number;
  onChange: (s: SetLog) => void;
  onRemove: () => void;
  /** Called when the set is ticked off, to start the rest timer. */
  onComplete: () => void;
}) {
  const ready = (set.reps ?? 0) > 0 || (set.minutes ?? 0) > 0;
  const lifting = ex.kind === 'strength' || ex.kind === 'bodyweight';
  const bigJump = ex.kind === 'strength' && best > 0 && effectiveE1rm(set) > best * 1.1;
  return (
    <View style={{ gap: 6, padding: 6, marginHorizontal: -6, borderRadius: 12, backgroundColor: set.done ? C.goldDark : 'transparent' }}>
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
      <Pressable accessibilityRole="button" accessibilityLabel="Remove set" onPress={onRemove} style={{ minWidth: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <T color={C.muted} size={16}>✕</T>
      </Pressable>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={set.done ? 'Set completed, tap to undo' : 'Mark set as completed and start rest'}
        accessibilityState={{ checked: !!set.done, disabled: !ready }}
        disabled={!ready}
        onPress={() => {
          onChange({ ...set, done: !set.done });
          if (!set.done) onComplete();
        }}
        style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: set.done ? C.teal : C.panel2, opacity: ready ? 1 : 0.4 }}
      >
        <T size={20} weight="800" color={set.done ? C.bg : C.muted}>✓</T>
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
  const [timer, setTimer] = useState<{ endsAt: number; label: string } | null>(null);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!timer) return;
    const update = () => {
      const sec = Math.max(0, Math.ceil((timer.endsAt - Date.now()) / 1000));
      setLeft(sec);
      if (sec === 0) {
        if (Platform.OS !== 'web') Vibration.vibrate([0, 400, 200, 400]);
        setTimer(null);
      }
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [timer]);
  return {
    left: timer ? left : 0,
    label: timer?.label ?? '',
    start: (seconds: number, label: string) => setTimer({ endsAt: Date.now() + seconds * 1000, label }),
    adjust: (delta: number) => setTimer((t) => (t ? { ...t, endsAt: Math.max(Date.now() + 1000, t.endsAt + delta * 1000) } : t)),
    stop: () => setTimer(null),
  };
}

function RestStepper({ seconds, onChange, name }: { seconds: number; onChange: (s: number) => void; name: string }) {
  const btn = { minWidth: 36, minHeight: 36, borderRadius: 10, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: C.panel2 };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <T size={12} color={C.muted}>Rest</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`Shorter rest for ${name}`} onPress={() => onChange(clampRest(seconds - REST_STEP))} style={btn}>
        <T weight="800">−</T>
      </Pressable>
      <T size={13} weight="800" style={{ minWidth: 40, textAlign: 'center' }}>{fmtTime(seconds)}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`Longer rest for ${name}`} onPress={() => onChange(clampRest(seconds + REST_STEP))} style={btn}>
        <T weight="800">+</T>
      </Pressable>
    </View>
  );
}

function RoutineList({ onStarted }: { onStarted: () => void }) {
  const g = useGame();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const names = (items: { exerciseId: string; sets: number }[]) =>
    items.map((it) => `${findExercise(it.exerciseId, g.customExercises)?.name ?? it.exerciseId} ×${it.sets}`).join(' · ');

  return (
    <>
      <Label>MY ROUTINES</Label>
      {g.routines.length === 0 && (
        <Card>
          <T color={C.muted}>No saved routines yet. Save any workout as a routine, or add two starter full-body days.</T>
          <Button title="Add starter routines" kind="ghost" onPress={() => STARTER_ROUTINES.forEach((r) => g.saveRoutine(r.name, r.items))} />
        </Card>
      )}
      {g.routines.map((r) => (
        <Card key={r.id}>
          <T size={18} weight="800">{r.name}</T>
          <T size={13} color={C.muted}>{names(r.items)}</T>
          {confirmDelete === r.id ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Keep" kind="ghost" style={{ flex: 1 }} onPress={() => setConfirmDelete(null)} />
              <Button title="Delete routine" kind="danger" style={{ flex: 1 }} onPress={() => { g.deleteRoutine(r.id); setConfirmDelete(null); }} />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Start" style={{ flex: 1 }} onPress={() => { g.startRoutine(r.id); onStarted(); }} />
              <Button title="Delete" kind="ghost" onPress={() => setConfirmDelete(r.id)} />
            </View>
          )}
        </Card>
      ))}
    </>
  );
}

export default function Log() {
  const g = useGame();
  const unit = g.profile?.unit ?? 'kg';
  const rest = useRestTimer();
  const [result, setResult] = useState<Outcome | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [routineName, setRoutineName] = useState<string | null>(null);

  if (!g.active)
    return (
      <Screen>
        <Title>{W.startTitle}</Title>
        <T color={C.muted}>Start a workout, add exercises, and log each set. Rate how many reps you had left on each set. Hard sets earn {W.currency}; beating your best raises your level.</T>
        <Button title="Start empty workout" kind="ghost" onPress={g.startWorkout} />
        <RoutineList onStarted={() => rest.stop()} />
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
    <View style={{ flex: 1, backgroundColor: C.bg }}>
    <Screen>
      <Title>{g.active.routineName ?? 'Workout'}</Title>

      {g.active.entries.map((en, i) => {
        const ex = findExercise(en.exerciseId, g.customExercises);
        if (!ex) return null;
        const best = ex.kind === 'strength' ? bestOf(g.sessions, ex.id) : 0;
        const restSec = restSeconds(ex, g.restOverrides);
        const prev = lastSets(g.sessions, ex.id);
        const prevText = prev
          .map((x) => (x.minutes !== undefined ? `${x.minutes} min` : x.weight ? `${Math.round(fromKg(x.weight, unit) * 10) / 10}×${x.reps}` : `${x.reps}`))
          .join(', ');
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
            {prevText !== '' && <T size={12} color={C.muted}>Last time: {prevText}</T>}
            {restSec !== null && <RestStepper seconds={restSec} name={ex.name} onChange={(sec) => g.setRest(ex.id, sec)} />}
            {en.sets.map((s, j) => (
              <SetRow key={`${j}-${en.sets.length}`} ex={ex} set={s} index={en.sets.slice(0, j).filter((x) => !x.warmup).length} unit={unit} best={best} onChange={(n) => g.updateSet(i, j, n)} onRemove={() => g.removeSet(i, j)} onComplete={() => {
                if (restSec !== null) rest.start(restSec, ex.name);
              }} />
            ))}
            <Button
              title="+ Add set"
              kind="ghost"
              onPress={() => {
                const last = en.sets[en.sets.length - 1];
                g.addSet(i, last ? { ...last, warmup: false, done: false } : {});
              }}
            />
          </Card>
        );
      })}

      <Button title="+ Add exercise" kind="ghost" onPress={() => router.push('/pick')} />
      <Button title="Finish & claim rewards" onPress={finish} />
      {routineName === null ? (
        <Button title="Save as routine" kind="ghost" disabled={g.active.entries.length === 0} onPress={() => setRoutineName(g.active?.routineName ?? '')} />
      ) : (
        <Card>
          <T weight="800">Save this workout as a routine</T>
          <TextInput accessibilityLabel="Routine name" value={routineName} onChangeText={setRoutineName} placeholder="e.g. Push day" placeholderTextColor={C.muted} style={input} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Cancel" kind="ghost" style={{ flex: 1 }} onPress={() => setRoutineName(null)} />
            <Button
              title="Save"
              style={{ flex: 1 }}
              disabled={!routineName.trim()}
              onPress={() => {
                if (g.active) g.saveRoutine(routineName, entriesToItems(g.active.entries));
                setRoutineName(null);
              }}
            />
          </View>
        </Card>
      )}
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
        Tick ✓ when a set is done to start the rest timer for that exercise. Once you tick sets, only ticked sets are saved. Tap a set number to mark a warm-up. Sets with 0–3 reps left count as hard sets.
      </T>
    </Screen>
    {rest.left > 0 && (
      <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12, backgroundColor: C.panel, borderWidth: 2, borderColor: C.teal, borderRadius: 18, padding: 12, gap: 8, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <T size={11} weight="800" color={C.teal} style={{ letterSpacing: 1 }} >REST · {rest.label.toUpperCase()}</T>
          <T size={30} weight="800">{fmtTime(rest.left)}</T>
        </View>
        <Button title="−15" kind="ghost" onPress={() => rest.adjust(-15)} style={{ paddingHorizontal: 12 }} />
        <Button title="+15" kind="ghost" onPress={() => rest.adjust(15)} style={{ paddingHorizontal: 12 }} />
        <Button title="Skip" onPress={rest.stop} style={{ paddingHorizontal: 14 }} />
      </View>
    )}
    </View>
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
          <T size={40} weight="800" color={C.gold}>+{result?.xp ?? 0} {W.currency}</T>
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
              : `No level change this time. ${W.currency} still counts toward loot.`}
          </T>
          <Button title="Collect" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
