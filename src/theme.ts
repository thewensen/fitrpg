import type { HeroClass } from './game/types';
import { C } from './ui';

export type ThemeId = 'fantasy' | 'scifi' | 'cyberpunk' | 'samurai' | 'wasteland' | 'norse';

interface Words {
  /** Effort currency (formerly always "Renown"). */
  currency: string;
  boss: string;
  bossTag: string;
  /** "Bench is ___" when a lift stalls. */
  cursed: string;
  /** "Break the ___" when a side quest succeeds. */
  curse: string;
  startTitle: string;
  questBoard: string;
  levelUp: string;
  classes: Record<HeroClass, string>;
}

export interface Theme {
  id: ThemeId;
  name: string;
  tagline: string;
  colors: typeof C;
  words: Words;
}

export const THEMES: Theme[] = [
  {
    id: 'fantasy',
    name: 'High Fantasy',
    tagline: 'Dungeons, curses and loot chests.',
    colors: { bg: '#12141C', panel: '#1C2030', panel2: '#232840', line: '#2B3150', text: '#EDEAF2', muted: '#A9A6B8', gold: '#E8B34A', goldDark: '#3A2A12', teal: '#4FC3B0', danger: '#F25C78' },
    words: {
      currency: 'Renown', boss: 'The Sedentary Wraith', bossTag: 'WEEKLY BOSS', cursed: 'cursed', curse: 'curse',
      startTitle: 'Enter the dungeon', questBoard: 'Quest Board', levelUp: 'LEVEL UP!',
      classes: { warrior: 'Warrior', ranger: 'Ranger', monk: 'Monk', paladin: 'Paladin' },
    },
  },
  {
    id: 'scifi',
    name: 'Star Command',
    tagline: 'Missions, starships and system faults.',
    colors: { bg: '#0B1220', panel: '#131C2E', panel2: '#1A2540', line: '#24314F', text: '#E6EEF8', muted: '#9AA8C0', gold: '#5CC8FF', goldDark: '#0F2A3D', teal: '#7CF2C4', danger: '#FF6B81' },
    words: {
      currency: 'Merit', boss: 'The Inertia Core', bossTag: 'WEEKLY THREAT', cursed: 'jammed', curse: 'fault',
      startTitle: 'Launch mission', questBoard: 'Mission Log', levelUp: 'RANK UP!',
      classes: { warrior: 'Vanguard', ranger: 'Pathfinder', monk: 'Psion', paladin: 'Commander' },
    },
  },
  {
    id: 'cyberpunk',
    name: 'Neon City',
    tagline: 'Gigs, street cred and glitches.',
    colors: { bg: '#0D0A14', panel: '#1A1426', panel2: '#241B35', line: '#33264A', text: '#F2EAFB', muted: '#B2A3C7', gold: '#FF3EA5', goldDark: '#3A0F2A', teal: '#3EF0FF', danger: '#FF5A5A' },
    words: {
      currency: 'Street Cred', boss: 'The Couch Daemon', bossTag: 'WEEKLY HACK', cursed: 'glitched', curse: 'glitch',
      startTitle: 'Jack in', questBoard: 'Gig Board', levelUp: 'UPGRADE!',
      classes: { warrior: 'Bruiser', ranger: 'Runner', monk: 'Netrunner', paladin: 'Fixer' },
    },
  },
  {
    id: 'samurai',
    name: 'Way of the Blade',
    tagline: 'Dojos, honor and yokai.',
    colors: { bg: '#15110F', panel: '#221B17', panel2: '#2C231E', line: '#3B2F28', text: '#F3ECE4', muted: '#B8AA9C', gold: '#E5484D', goldDark: '#3B1517', teal: '#8FBF7F', danger: '#FF7A59' },
    words: {
      currency: 'Honor', boss: 'The Oni of Idleness', bossTag: 'WEEKLY DUEL', cursed: 'haunted by a yokai', curse: 'haunting',
      startTitle: 'Enter the dojo', questBoard: 'Scroll of Duties', levelUp: 'NEW DAN!',
      classes: { warrior: 'Samurai', ranger: 'Ronin', monk: 'Shugenja', paladin: 'Shogun' },
    },
  },
  {
    id: 'wasteland',
    name: 'Wasteland',
    tagline: 'Bounties, caps and radiation.',
    colors: { bg: '#12130E', panel: '#1E2017', panel2: '#282B1F', line: '#363A29', text: '#ECEBDD', muted: '#ABA98F', gold: '#F2A93B', goldDark: '#3A2A10', teal: '#A3D65C', danger: '#E5533D' },
    words: {
      currency: 'Caps', boss: 'The Rad Sloth', bossTag: 'WEEKLY BOUNTY', cursed: 'irradiated', curse: 'radiation',
      startTitle: 'Head into the wastes', questBoard: 'Bounty Board', levelUp: 'SURVIVOR UP!',
      classes: { warrior: 'Brute', ranger: 'Scout', monk: 'Scavenger', paladin: 'Warlord' },
    },
  },
  {
    id: 'norse',
    name: 'Norse Saga',
    tagline: 'Raids, glory and runes.',
    colors: { bg: '#0E1316', panel: '#182127', panel2: '#202C34', line: '#2C3B45', text: '#E9F0F2', muted: '#A3B3BA', gold: '#D4A64A', goldDark: '#33280F', teal: '#6FC3C9', danger: '#E06666' },
    words: {
      currency: 'Glory', boss: 'Fafnir the Sloth-Wyrm', bossTag: 'WEEKLY RAID', cursed: 'hexed', curse: 'hex',
      startTitle: 'Sail to battle', questBoard: 'Saga Board', levelUp: 'THE SAGA GROWS!',
      classes: { warrior: 'Berserker', ranger: 'Huntsman', monk: 'Skald', paladin: 'Jarl' },
    },
  },
];

/** Current words. Mutated in place by applyTheme, like the color tokens in C. */
export const W: Words = { ...THEMES[0].words, classes: { ...THEMES[0].words.classes } };

export const themeById = (id: ThemeId | undefined) => THEMES.find((t) => t.id === id) ?? THEMES[0];

/** Swap colors and vocabulary. The root layout remounts the app afterwards so every screen repaints. */
export function applyTheme(id: ThemeId | undefined) {
  const t = themeById(id);
  Object.assign(C, t.colors);
  Object.assign(W, t.words, { classes: { ...t.words.classes } });
}
