// Which sim specs are long. CI requires the short ones to merge and runs the long ones as an optional check.
const path = require('node:path');
const durations = require('./sim-durations.json');

// A file with no recorded time counts as a long one: a new General pack usually is.
const UNKNOWN_SECONDS = 300;
const LONG_SECONDS = 90;

const seconds = (file) => durations[path.basename(file)] ?? UNKNOWN_SECONDS;
const isLong = (file) => seconds(file) > LONG_SECONDS;

module.exports = { seconds, isLong };
