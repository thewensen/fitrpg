import { useState } from 'react';
import { View } from 'react-native';
import { findExercise, STATS } from '../../game/exercises';
import { liftDef } from '../../game/performance';
import { STICKING_POINTS, questById, recommendQuests } from '../../game/sidequests';
import type { LiftId } from '../../game/types';
import { BOSS_CARDIO_MIN, BOSS_STRENGTH_DAYS } from '../../game/weekly';
import { W } from '../../theme';
import { SIDE_QUEST_TRY, SIDE_QUEST_WIN, useGame } from '../../store';
import { Bar, Button, C, Card, Chip, Label, Screen, T, Title } from '../../ui';
import { useHero } from '../../useHero';

function untilMidnight(): string {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mins = Math.floor((end.getTime() - now.getTime()) / 60000);
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

const exNames = (ids: string[]) => ids.map((id) => findExercise(id)?.name ?? id).join(', ');

function PlateauPicker({ lift }: { lift: LiftId }) {
  const sessions = useGame((s) => s.sessions);
  const history = useGame((s) => s.questHistory);
  const custom = useGame((s) => s.customExercises);
  const start = useGame((s) => s.startSideQuest);
  const [sticking, setSticking] = useState<string | undefined>();
  const options = STICKING_POINTS[lift];
  const recs = recommendQuests(sessions, lift, sticking, history, custom).slice(0, 3);

  return (
    <Card style={{ borderWidth: 1, borderColor: C.danger }}>
      <T weight="800" color={C.danger}>{liftDef(lift).name} is {W.cursed}</T>
      <T size={13} color={C.muted}>No progress in 3+ weeks. Pick a side quest to break it.</T>
      {options && (
        <>
          <T size={13} weight="600">Where does the lift get hard? (optional)</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {options.map((o) => (
              <Chip key={o} label={o} active={sticking === o} onPress={() => setSticking(sticking === o ? undefined : o)} />
            ))}
          </View>
        </>
      )}
      {recs.map((q, i) => {
        const worked = history.some((h) => h.questId === q.id && h.success);
        return (
          <View key={q.id} style={{ backgroundColor: C.panel2, borderRadius: 14, padding: 12, gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <T weight="800" style={{ flex: 1 }}>{q.title}</T>
              <T size={12} weight="800" color={worked ? C.teal : i === 0 ? C.gold : C.muted}>
                {worked ? 'WORKED BEFORE' : i === 0 ? 'RECOMMENDED' : `${q.weeks} WK`}
              </T>
            </View>
            <T size={13} color={C.muted}>{q.why}</T>
            {q.kind === 'weakpoint' && <T size={13}>Exercises: {exNames(q.exercises)}</T>}
            <T size={13}>{q.howTo}</T>
            <Button title="Accept quest" kind={i === 0 ? 'primary' : 'ghost'} onPress={() => start(lift, q.id)} />
          </View>
        );
      })}
      <T size={12} color={C.muted}>Keep training the main lift too. Side quests add to it, never replace it.</T>
    </Card>
  );
}

export default function Quests() {
  const h = useHero();
  const claimQuest = useGame((s) => s.claimQuest);
  const finishSideQuest = useGame((s) => s.finishSideQuest);
  const abandon = useGame((s) => s.abandonSideQuest);
  const history = useGame((s) => s.questHistory);
  const [confirmAbandon, setConfirmAbandon] = useState<LiftId | null>(null);
  const [outcome, setOutcome] = useState<string | null>(null);
  const boss = h.weekly.thisWeek;
  const proven = history.filter((r) => r.success);

  return (
    <Screen>
      <Title>{W.questBoard}</Title>

      <Card style={{ backgroundColor: C.panel, borderWidth: 1, borderColor: C.danger }}>
        <T size={12} weight="800" color={C.danger} style={{ letterSpacing: 1.5 }}>{W.bossTag} · RESETS MONDAY</T>
        <T size={22} weight="800">{W.boss}</T>
        <T size={13} color={C.muted}>The health baseline: {BOSS_CARDIO_MIN} min of cardio and {BOSS_STRENGTH_DAYS} strength days (4+ hard sets each).</T>
        <Bar pct={boss.damage} color={C.danger} height={12} />
        <T size={13} color={C.muted}>
          {boss.defeated ? 'Defeated! Your weekly streak grows.' : `Cardio ${boss.cardioMin}/${BOSS_CARDIO_MIN} min · Strength days ${boss.strengthDays}/${BOSS_STRENGTH_DAYS}`}
        </T>
      </Card>

      {outcome && (
        <Card style={{ borderWidth: 2, borderColor: C.gold }}>
          <T weight="800" color={C.gold}>{outcome}</T>
          <Button title="Nice" kind="ghost" onPress={() => setOutcome(null)} />
        </Card>
      )}

      {(h.sideQuests.length > 0 || h.plateaus.length > 0) && <Label>SIDE QUESTS</Label>}
      {h.sideQuests.map(({ active, def, progress }) => (
        <Card key={active.lift}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T weight="800" style={{ flex: 1 }}>{def.title}</T>
            <T size={12} weight="800" color={C.muted}>{liftDef(active.lift).name.toUpperCase()}</T>
          </View>
          <T size={13}>{def.howTo}</T>
          {def.kind === 'weakpoint' && <T size={13} color={C.muted}>Exercises: {exNames(def.exercises)}</T>}
          <Bar pct={progress.weeksDone / progress.weeks} color="#9C7BFF" height={8} />
          <T size={12} color={C.muted}>
            Week {progress.weeksDone}/{progress.weeks} done{progress.weeksDone < progress.weeks ? (def.kind === 'recovery' ? ' (2+ sets with 2–3 reps left this week)' : ' (2+ hard sets of quest work in a week)') : ''}
          </T>
          {progress.complete ? (
            <>
              <T size={13}>
                {progress.improved
                  ? `Your ${liftDef(active.lift).name} improved since you started. The ${W.curse} is broken!`
                  : `Boss check: log a hard top set of ${liftDef(active.lift).name} and beat your old best to break the ${W.curse}.`}
              </T>
              <Button
                title={progress.improved ? `Claim +${SIDE_QUEST_WIN} ${W.currency}` : `Finish quest (+${SIDE_QUEST_TRY} ${W.currency})`}
                onPress={() => {
                  const r = finishSideQuest(active.lift);
                  if (r) setOutcome(r.success ? `Curse broken! New title: ${r.title}` : 'Quest finished. The game will suggest a different remedy next time.');
                }}
              />
            </>
          ) : confirmAbandon === active.lift ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button title="Keep going" kind="ghost" style={{ flex: 1 }} onPress={() => setConfirmAbandon(null)} />
              <Button title="Abandon" kind="danger" style={{ flex: 1 }} onPress={() => { abandon(active.lift); setConfirmAbandon(null); }} />
            </View>
          ) : (
            <Button title="Abandon quest" kind="ghost" onPress={() => setConfirmAbandon(active.lift)} />
          )}
        </Card>
      ))}
      {h.plateaus.map((l) => (
        <PlateauPicker key={l.id} lift={l.id} />
      ))}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Label>DAILY QUESTS</Label>
        <T size={12} color={C.muted}>Reset in {untilMidnight()}</T>
      </View>
      {h.quests.map((q) => {
        const done = q.progress >= q.target;
        const color = STATS.find((s) => s.key === q.stat)?.color;
        return (
          <Card key={q.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <T weight="600" style={{ flex: 1 }}>{q.title}</T>
              <T weight="800" color={C.gold}>+{q.xp} {W.currency}</T>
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

      {proven.length > 0 && (
        <>
          <Label>PROVEN REMEDIES</Label>
          <Card>
            {proven.map((r, i) => (
              <T key={i} size={13}>
                {questById(r.questId)?.title ?? r.questId} worked for your {liftDef(r.lift).name}
              </T>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}
