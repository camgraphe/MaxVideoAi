const path = require('node:path');
const { utilityOwners, partitionUtilities } = require('./marketing-utilities.cjs');

const frontend = path.resolve(__dirname, '..');
const groups = new Map([
  ['app/globals.css', 'shared'],
  ['src/styles/workspace-utilities.css', 'app'],
  ['src/styles/model-utilities.css', 'model'],
]);
let owners;

module.exports = () => ({
  postcssPlugin: 'maxvideoai-marketing-styles',
  async Once(sheet) {
    const file = path.relative(frontend, sheet.source.input.file || '').split(path.sep).join('/');
    const group = groups.get(file);
    if (process.env.NODE_ENV !== 'production') {
      if (group && group !== 'shared') sheet.removeAll();
      return;
    }
    // Both selections are bound to this build in next.config.js. Mixed
    // homepage deployments must retain the original presentation.
    const cinema = process.env.MAXVIDEOAI_HOME_HERO === 'v3' && process.env.MAXVIDEOAI_HOME_SECTIONS === 'v3';
    if (cinema && (file === 'src/styles/marketing-home.css' || file === 'src/styles/marketing-cinema.css')) {
      sheet.removeAll();
      return;
    }
    if (group) partitionUtilities(sheet, await (owners ??= utilityOwners()), group);
  },
});
module.exports.postcss = true;
