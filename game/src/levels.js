// levels.js — the six descents: each deeper level is larger, darker,
// hungrier for lantern oil, and patrolled by more sentries. The maze
// gets harder for a reason, never just bigger.

export const LEVELS = [
  { name: 'I. The Sunken Vestibule', cols: 15, rows: 11, light: 5.2, sentries: 0,
    oil: 100, shards: 4, cracked: 2, braid: 0.10, seed: 1201,
    note: 'Find the brass key, open the gate, reach the green portal.' },
  { name: 'II. Galleries of Chalk', cols: 19, rows: 13, light: 4.8, sentries: 1,
    oil: 95, shards: 5, cracked: 3, braid: 0.12, seed: 2407,
    note: 'A sentry walks these halls. Chalk (C) marks your way back.' },
  { name: 'III. The Drowned Archive', cols: 23, rows: 15, light: 4.4, sentries: 1,
    oil: 90, shards: 6, cracked: 4, braid: 0.14, seed: 3601,
    note: 'Cracked walls (F) hide shortcuts — and shard vaults.' },
  { name: 'IV. Vault of the Compass', cols: 25, rows: 17, light: 4.0, sentries: 2,
    oil: 88, shards: 6, cracked: 5, braid: 0.15, seed: 4813,
    note: 'Pulse the compass (Space) when the dark stops making sense.' },
  { name: 'V. The Lantern Thieves', cols: 29, rows: 19, light: 3.6, sentries: 3,
    oil: 85, shards: 7, cracked: 6, braid: 0.16, seed: 6029,
    note: 'Oil is scarce. Every wrong turn is paid for in flame.' },
  { name: 'VI. The Unmapped Deep', cols: 33, rows: 21, light: 3.3, sentries: 4,
    oil: 82, shards: 8, cracked: 7, braid: 0.18, seed: 7211,
    note: 'No chart has ever come back from here. Draw the first one.' },
];

export function levelConfig(index) {
  return LEVELS[Math.min(index, LEVELS.length - 1)];
}

export function starRating(totalSeconds, totalSteps, shardsFound, shardsTotal) {
  // Three stars: swift, sure-footed, and thorough. One star is simply
  // for coming back up with a map at all.
  let stars = 1;
  if (totalSeconds < 900 && totalSteps < 2600) stars += 1;
  if (shardsTotal > 0 && shardsFound >= Math.ceil(shardsTotal * 0.7)) stars += 1;
  return stars;
}
