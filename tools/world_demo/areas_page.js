// The page of areas played without drawing: load(saved, place, key) gives what its own code offers, on the world `key`: Mira if none is named.
const fs = require('fs'), path = require('path'), vm = require('vm'), page = fs.readFileSync(path.join(__dirname, 'areas_demo.html'), 'utf8');
function load(saved, place = '', key = 'mira') {
  const kept = { ...saved }, texts = [], noop = () => {}, ctx2d = () => new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? s => ({ width: s.length * 7 }) : k === 'getTransform' ? () => ({ a: 2, d: 2, e: 0, f: 0 }) : k === 'createImageData' ? (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }) : k === 'fillText' ? (t, x, y) => texts.push([t, x, y]) : k.startsWith('create') ? () => ({ addColorStop: noop }) : noop, set: (o, k, v) => (o[k] = v, true) });
  const canvas = () => ({ width: 780, height: 1688, style: {}, getContext: k => k === '2d' ? ctx2d() : null, addEventListener: noop, getBoundingClientRect: () => ({ width: 390, height: 844 }) }), Path2D = class { moveTo() {} lineTo() {} closePath() {} };   // fillText is heard, the rest is not
  const box = { console, performance, URLSearchParams, setTimeout, setInterval: noop, Path2D, Image: class {}, innerWidth: 390, innerHeight: 844, devicePixelRatio: 2, location: { search: '?world=' + key + (place && '&at=' + place) }, localStorage: { getItem: k => k in kept ? kept[k] : null, setItem: (k, v) => { kept[k] = v; }, removeItem: k => { delete kept[k]; } }, getComputedStyle: () => ({}), addEventListener: noop, requestAnimationFrame: noop, document: { createElement: canvas, getElementById: canvas, addEventListener: noop } };
  box.window = box.globalThis = box; vm.createContext(box);
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => !s.startsWith('/* vendor/')), last = scripts.length - 1;
  scripts[last] = 'RoomRig.available = () => true; LandRig.prepareStep = () => 0; LandRig.ready = () => null;' + scripts[last];   // the page, without a graphics card
  vm.runInContext('{ let n = 7; Math.random = () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x80000000; }', box);   // the same page every time
  vm.runInContext(scripts.join('\n;\n') + '\n;globalThis.OUT = { OVERWORLD, BldgRig, INTERIORS, LandRig, LandAreas, LandBuild, LandWilds, LandPieces, LandCaves, LandVault, LandMarks, LandmarkRig, HallView, CAVES, PLACES, RoomRig, HallRig, InsideRig, TownRooms, WAYSIDE, WAYSIDE_OF, WILDS, BUILDINGS, MIRA_AREAS, CONFIG, S, DEMO, input };', box, { timeout: 60000 }); const { DEMO, OVERWORLD } = box.OUT, DT = 1 / 60;
  return { ...box.OUT, kept, T: 48, W: 390, H: 844, texts,   // texts: what paint() wrote, [text, x, y], since somebody emptied it
    world: () => OVERWORLD._world(), run: (until, most = 30) => { let t = 0; while (t < most && !until()) { DEMO.step(DT); t += DT; } return t; } };
}
module.exports = { page, load };
