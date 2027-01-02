// Splits the sim specs over the CI jobs by how long they take, and runs the longest first. Used by `npm run test:sim`.
// Jest hands over every sim spec it found, so a new file always lands in a group, whether or not sim-durations.json knows it.
const path = require('node:path');
const Sequencer = require('@jest/test-sequencer').default;
const durations = require('./sim-durations.json');

// A file with no recorded time counts as a long one: a new General pack usually is.
const UNKNOWN_SECONDS = 300;

const seconds = (test) => durations[path.basename(test.path)] ?? UNKNOWN_SECONDS;
// The path breaks ties, so every job works out the same split.
const longestFirst = (tests) =>
  [...tests].sort((a, b) => seconds(b) - seconds(a) || (a.path < b.path ? -1 : 1));

module.exports = class SimSequencer extends Sequencer {
  // Each file, longest first, goes to the group with the least work so far.
  shard(tests, { shardIndex, shardCount }) {
    const groups = Array.from({ length: shardCount }, () => ({ total: 0, tests: [] }));
    for (const test of longestFirst(tests)) {
      const group = groups.reduce((least, g) => (g.total < least.total ? g : least));
      group.total += seconds(test);
      group.tests.push(test);
    }
    return groups[shardIndex - 1].tests;
  }

  sort(tests) {
    return longestFirst(tests);
  }
};
