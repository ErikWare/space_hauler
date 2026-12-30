// The game's own source, in the build's own order, without a screen. Nothing of the game is copied into this folder.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..'), SRC = path.join(ROOT, 'src');

function files() {
  const py = fs.readFileSync(path.join(ROOT, 'build.py'), 'utf8'), list = name => [...py.match(new RegExp('^' + name + ' = \\[([\\s\\S]*?)^\\]', 'm'))[1].replace(/#.*$/gm, '').matchAll(/"([^"]+)"/g)].map(m => m[1]);
  return [...list('MODULES').map(m => 'modules/' + m + '.js'), ...list('GAME_FILES')];
}

// The names a scenario works with. Only one game a process: its parts are globals.
module.exports = function load() {
  globalThis.__HARNESS_HEADLESS__ = true;
  vm.runInThisContext(files().map(f => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n'), { filename: 'space_hauler' });
};
