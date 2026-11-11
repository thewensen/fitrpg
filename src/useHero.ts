import { useMemo } from 'react';
import { dailyQuests, dayKey, strengthSkills } from './game/engine';
import { findExercise } from './game/exercises';
import { LIFTS, computePower, formRatio, powerLevel } from './game/performance';
import { detectPlateau, questById, questProgress } from './game/sidequests';
import type { Stat } from './game/types';
import { weeklyStreak } from './game/weekly';
import { totalXp, useGame } from './store';
import { useNow } from './useNow';

const MOBILITY_TARGET_MIN_PER_WEEK = 60;

/** Everything derived from the save file that screens need. */
export function useHero() {
  const profile = useGame((s) => s.profile);
  const sessions = useGame((s) => s.sessions);
  const questClaims = useGame((s) => s.questClaims);
  const custom = useGame((s) => s.customExercises);
  const sideQuests = useGame((s) => s.sideQuests);
  const titles = useGame((s) => s.titles);
  const clock = useNow();

  return useMemo(() => {
    const bw = profile?.bodyweight ?? 75;
    const cls = profile?.heroClass ?? 'paladin';
    // Sessions change on every save, so use the latest of the clock and the newest session.
    const now = Math.max(clock, ...sessions.map((s) => new Date(s.date).getTime()));
    const power = computePower(sessions, bw, cls);
    const lvl = powerLevel(power.power);
    const form = formRatio(sessions, bw, cls, now);
    const weekly = weeklyStreak(sessions, now, custom);
    const today = dayKey(new Date(now));
    const todays = sessions.filter((s) => dayKey(s.date) === today);

    let mobilityMin = 0;
    for (const s of sessions) {
      if (now - new Date(s.date).getTime() > 28 * 864e5) continue;
      for (const e of s.entries)
        if (findExercise(e.exerciseId, custom)?.kind === 'mobility') for (const x of e.sets) mobilityMin += x.minutes ?? 0;
    }
    const stats: Record<Stat, number> = {
      STR: Math.round(power.categories.strength),
      END: Math.round(power.categories.endurance),
      AGI: Math.round(power.categories.bodyweight),
      DEX: Math.min(100, Math.round((mobilityMin / 4 / MOBILITY_TARGET_MIN_PER_WEEK) * 100)),
      VIT: Math.round(form * 100),
      WIL: Math.min(100, weekly.streak * 10),
    };

    const active = sideQuests.flatMap((a) => {
      const def = questById(a.questId);
      return def ? [{ active: a, def, progress: questProgress(a, sessions, now) }] : [];
    });
    const plateaus = LIFTS.filter(
      (l) => !sideQuests.some((q) => q.lift === l.id) && detectPlateau(sessions, l.id, now).plateaued,
    );

    return {
      profile,
      renown: totalXp({ sessions, questClaims }),
      power,
      ...lvl,
      form,
      stats,
      weekly,
      titles,
      sideQuests: active,
      plateaus,
      trainedToday: todays.length > 0,
      skills: profile ? strengthSkills(sessions, profile.bodyweight, profile.unit) : [],
      quests: dailyQuests(today, lvl.level, todays, custom).map((q) => ({ ...q, claimed: q.id in questClaims })),
    };
  }, [profile, sessions, questClaims, custom, sideQuests, titles, clock]);
}
