import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { findExercise } from '../../game/exercises';
import { dayKey, e1rm, fromKg } from '../../game/engine';
import { useGame } from '../../store';
import { C, Card, Label, Screen, T, Title } from '../../ui';

const H = 200;
const PAD = 28;

export default function Progress() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sessions = useGame((s) => s.sessions);
  const custom = useGame((s) => s.customExercises);
  const unit = useGame((s) => s.profile?.unit ?? 'kg');
  const [width, setWidth] = useState(320);
  const ex = findExercise(id, custom);
  if (!ex) return null;

  const metric =
    ex.kind === 'strength'
      ? { label: `Best est. 1RM (${unit})`, of: (s: { weight?: number; reps?: number }) => fromKg(e1rm(s.weight ?? 0, s.reps ?? 0), unit) }
      : ex.kind === 'bodyweight'
        ? { label: 'Best set (reps)', of: (s: { reps?: number }) => s.reps ?? 0 }
        : { label: 'Longest session (min)', of: (s: { minutes?: number }) => s.minutes ?? 0 };

  const points = sessions
    .map((s) => {
      const sets = s.entries.filter((e) => e.exerciseId === id).flatMap((e) => e.sets.filter((x) => !x.warmup));
      return sets.length ? { day: dayKey(s.date), v: Math.max(...sets.map(metric.of)) } : null;
    })
    .filter((p): p is { day: string; v: number } => p !== null);

  const max = Math.max(1, ...points.map((p) => p.v));
  const min = Math.min(max, ...points.map((p) => p.v)) * 0.9;
  const x = (i: number) => PAD + (points.length < 2 ? (width - 2 * PAD) / 2 : (i * (width - 2 * PAD)) / (points.length - 1));
  const y = (v: number) => H - PAD - ((v - min) / (max - min || 1)) * (H - 2 * PAD);
  const best = points.length ? Math.max(...points.map((p) => p.v)) : 0;

  return (
    <Screen>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
        <T color={C.gold} weight="800">‹ Back</T>
      </Pressable>
      <Title>{ex.name}</Title>
      <T color={C.muted}>{ex.stat} · {ex.muscle}</T>
      <Card>
        <Label>{metric.label.toUpperCase()}</Label>
        {points.length === 0 ? (
          <T color={C.muted}>No data yet.</T>
        ) : (
          <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            <Svg width={width} height={H} accessibilityLabel={`${metric.label} over ${points.length} sessions, best ${Math.round(best)}`}>
              <Line x1={PAD} x2={width - PAD} y1={H - PAD} y2={H - PAD} stroke={C.line} />
              <SvgText x={PAD} y={PAD - 10} fill={C.muted} fontSize={11}>{Math.round(max)}</SvgText>
              <SvgText x={PAD} y={H - 8} fill={C.muted} fontSize={11}>{points[0].day}</SvgText>
              <SvgText x={width - PAD} y={H - 8} fill={C.muted} fontSize={11} textAnchor="end">{points[points.length - 1].day}</SvgText>
              <Polyline points={points.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')} fill="none" stroke={C.teal} strokeWidth={2.5} />
              {points.map((p, i) => (
                <Circle key={i} cx={x(i)} cy={y(p.v)} r={4} fill={p.v === best ? C.gold : C.teal} />
              ))}
            </Svg>
          </View>
        )}
      </Card>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={{ flex: 1 }}>
          <T size={22} weight="800">{Math.round(best * 10) / 10}</T>
          <T size={11} color={C.muted}>Personal best</T>
        </Card>
        <Card style={{ flex: 1 }}>
          <T size={22} weight="800">{points.length}</T>
          <T size={11} color={C.muted}>Sessions logged</T>
        </Card>
      </View>
    </Screen>
  );
}
