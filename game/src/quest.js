// The seed's one quest: recover a relic, break a curse, or drive out a beast. Each quest
// has a true clue that names the target region and the gear the road demands, so the
// player always knows what the mountain asks of them.
import { GEAR_ORDER } from './config.js';

export const QUESTS = {
  relic: {
    id: 'relic',
    title: 'Recover the Sunstone Relic',
    verb: 'Take the relic, then return to the trailhead.',
    targetName: 'the Sunstone Relic',
    targetRegion: 9,
    targetGlyph: '*',
    doneLine: 'You lift the Sunstone Relic. It is warm as a held coal.',
  },
  curse: {
    id: 'curse',
    title: 'Break the Curse of the Hollow Bell',
    verb: 'Ring the Hollow Bell in region 7, then return to the trailhead.',
    targetName: 'the Hollow Bell',
    targetRegion: 7,
    targetGlyph: 'O',
    doneLine: 'The bell rings once, clear as spring water. The curse breaks.',
  },
  beast: {
    id: 'beast',
    title: 'Drive Out the Stonehorn Beast',
    verb: 'Drive the beast from the summit, then return to the trailhead.',
    targetName: 'the Stonehorn Beast',
    targetRegion: 9,
    targetGlyph: 'B',
    doneLine: 'The beast turns, bleeding, and flees down the far slope.',
  },
};

export const QUEST_IDS = Object.keys(QUESTS);

/** Pick the seed's one quest from the random stream. */
export function pickQuest(random) {
  return QUESTS[QUEST_IDS[Math.floor(random() * QUEST_IDS.length)]];
}

/**
 * The true clue, carved on the clue-stone in region 2. It names the quest, the region
 * that holds it, and the gear the road demands, in the order the gear is found.
 */
export function clueText(quest) {
  const gearNames = { lantern: 'a lantern', rope: 'a rope', cloak: 'a warm cloak', pick: 'a pick' };
  const list = GEAR_ORDER.map((id) => gearNames[id]).join(', ');
  const target =
    quest.id === 'relic'
      ? 'The Sunstone Relic waits on the summit, region 9, behind rubble.'
      : quest.id === 'curse'
        ? 'The Hollow Bell hangs in the Sunken Chapel, region 7, behind rubble.'
        : 'The Stonehorn Beast dens on the summit, region 9, behind rubble.';
  return `${target} The road demands ${list}. Take them in order: lantern, rope, cloak, pick.`;
}

/** The short clue line shown in the quest panel once the stone is read. */
export function clueShort(quest) {
  return quest.id === 'relic'
    ? 'Relic on the summit (region 9). Gear: lantern, rope, cloak, pick.'
    : quest.id === 'curse'
      ? 'Bell in the chapel (region 7). Gear: lantern, rope, cloak, pick.'
      : 'Beast on the summit (region 9). Gear: lantern, rope, cloak, pick.';
}
