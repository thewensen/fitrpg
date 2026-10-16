import { useMemo } from 'react';
import { currentStreak, dailyQuests, dayKey, levelInfo, statValues, strengthSkills } from './game/engine';
import { totalXp, useGame } from './store';

/** Everything derived from the save file that screens need. */
export function useHero() {
  const profile = useGame((s) => s.profile);
  const sessions = useGame((s) => s.sessions);
  const questClaims = useGame((s) => s.questClaims);
  const custom = useGame((s) => s.customExercises);

  return useMemo(() => {
    const xp = totalXp({ sessions, questClaims });
    const lvl = levelInfo(xp);
    const today = dayKey(new Date());
    const todays = sessions.filter((s) => dayKey(s.date) === today);
    return {
      profile,
      xp,
      ...lvl,
      stats: statValues(sessions),
      streak: currentStreak(sessions, today),
      trainedToday: todays.length > 0,
      skills: profile ? strengthSkills(sessions, profile.bodyweight, profile.unit) : [],
      quests: dailyQuests(today, lvl.level, todays, custom).map((q) => ({ ...q, claimed: q.id in questClaims })),
    };
  }, [profile, sessions, questClaims, custom]);
}
