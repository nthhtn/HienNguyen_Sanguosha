// Jest `--filter` for `npm run test:sim:long`.
const { isLong } = require('./sim-long.cjs');
module.exports = async (files) => ({ filtered: files.filter(isLong) });
