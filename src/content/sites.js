// sites.js — heavy body sites as data: bodies to stand on, buildings and turrets on them, and what feeds what.
//
// bodies: [model, x, y, turn, size] in world units from the middle of the site; a body is solid, so it is cover too. Models and their
//         sizes: site_rig.js. parts: { id, kind, on (index of the body), dx, dy (from its middle) }.
// links:  [from, to], ids of parts; what a link does is set by the kind it starts from (site_fight.js, FEEDS).
// type:   asteroid_cluster, shipwreck, alien_derelict, as in src/game/sites.js.
const SITE_PLANS = {
  cold_forge: { name: 'The Cold Forge', type: 'asteroid_cluster', danger: 4,
    lore: ['Something smelted ore here before there were ships.', 'The fires are out. The guns are not.'],
    bodies: [['rock_table', -178, 70, 0.1, 1], ['rock_table', 182, -112, 2.6, 0.98], ['rock_ball', 24, 236, 0.4, 0.95], ['rock_long', -96, -330, 0.5, 0.8], ['rock_shard', 236, 214, 0.2, 0.8], ['rock_ball', -262, 330, 2.2, 0.7]],
    parts: [{ id: 'forge', kind: 'generator', on: 0 }, { id: 'warden', kind: 'launcher', on: 1 }],
    links: [['forge', 'warden']] },

  long_tooth: { name: 'The Long Tooth', type: 'shipwreck', danger: 5,
    lore: ['The Krag carrier Hammerfall went out with nine hundred crew.', 'Its transponder still answers, in no language of theirs.'],
    bodies: [['wreck_stern', -178, 150, 0.35, 1.05], ['wreck_mid', 128, -40, -0.3, 1], ['wreck_bow', -150, -270, -0.75, 1], ['rock_ball', 40, 260, 1.2, 0.6], ['rock_ball', -210, -60, 3.1, 0.55]],
    parts: [{ id: 'watcher', kind: 'mast', on: 0, dx: 34, dy: 4 }, { id: 'spitter', kind: 'launcher', on: 1, dx: 20, dy: 0 }, { id: 'tooth', kind: 'flak', on: 2, dx: 0, dy: 0 }],
    links: [['watcher', 'spitter'], ['watcher', 'tooth']] },

  shut_eye: { name: 'Temple of the Shut Eye', type: 'alien_derelict', danger: 6,
    lore: ['The door has been closed since before the first chart.', 'The lamps beside it are lit fresh every day.'],
    bodies: [['temple', 0, -330, 0, 0.95], ['rock_table', -196, 130, 1.4, 0.86], ['rock_table', 200, 150, 3.4, 0.86], ['gate', 0, 380, 0, 1], ['rock_tall', 0, -10, 1.1, 0.95]],
    parts: [{ id: 'gaze', kind: 'ion', on: 4 }, { id: 'left', kind: 'twin', on: 1 }, { id: 'right', kind: 'twin', on: 2 }, { id: 'claw', kind: 'flak', on: 0, dx: 0, dy: 104 }],
    links: [['left', 'gaze'], ['right', 'gaze']] },

  black_choir: { name: 'The Black Choir', type: 'asteroid_cluster', danger: 7,
    lore: ['Pilots hear singing on the open band out here.', 'Those who went closer to listen are part of it now.'],
    bodies: [['rock_table', 0, -40, 0.6, 1.35], ['rock_table', -224, 250, 2.2, 0.84], ['rock_table', 226, 256, 0.2, 0.84], ['rock_tall', -226, -290, 0.4, 0.95], ['rock_table', 222, -270, 1.3, 0.92], ['rock_long', 0, -470, 0.1, 0.95], ['rock_ball', 0, 330, 1.7, 0.8]],
    parts: [{ id: 'choir', kind: 'core', on: 0 }, { id: 'east', kind: 'twin', on: 2 }, { id: 'west', kind: 'twin', on: 1 }, { id: 'watcher', kind: 'mast', on: 3 }, { id: 'brood', kind: 'hive', on: 4, dx: 0, dy: 6 }, { id: 'hymn', kind: 'launcher', on: 5, dx: -62, dy: 0 }, { id: 'store', kind: 'silo', on: 5, dx: 62, dy: 0 }, { id: 'gaze', kind: 'ion', on: 6 }],
    links: [['east', 'hymn'], ['west', 'hymn'], ['watcher', 'hymn'], ['watcher', 'gaze'], ['store', 'hymn'], ['choir', 'east'], ['choir', 'west'], ['choir', 'watcher'], ['choir', 'brood'], ['choir', 'store']] },
};
if (typeof module !== 'undefined' && module.exports) module.exports = SITE_PLANS;
