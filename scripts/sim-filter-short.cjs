// Jest `--filter` for `npm run test:sim:short`.
const { isLong } = require('./sim-long.cjs');
module.exports = async (files) => ({ filtered: files.filter((file) => !isLong(file)) });
