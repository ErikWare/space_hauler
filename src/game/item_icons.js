/*=== HARNESS:ITEM_ICONS =====================================================*/
// Per-type procedural icon placeholders for the DOM menus (gear list, equip
// slots, store, item modals). Each item TYPE gets its own distinct glyph so a
// Missile Pod always shows the missile icon, a Shield Boost the shield-up icon,
// etc. — consistent across every menu screen. These are inline SVG placeholders
// meant to be swapped for real sprites later: to replace one, drop a PNG and
// return an <img> from itemIconSVG(), or point a key at assets/icon_<key>.png.

// item → icon key. Weapons key off weapon.type; everything else off base/cat.
function itemIconKey(item) {
  if (!item) return "misc";
  if (item.weapon && item.weapon.type) return item.weapon.type;   // laser | cannon | missile
  const map = {
    shield_extender: "shield_boost", shield_hardener: "shield_harden",
    shield_regen_module: "shield_repair", shield_booster: "shield_repair",
    combat_hardener: "shield_harden",
    armor_plate: "armor_boost", armor_coating: "armor_harden",
    armor_repair_module: "armor_repair", armor_repairer: "armor_repair",
    hull_plating: "armor_boost", hull_repair_kit: "armor_repair", hull_repair_module: "armor_repair",
    engine_booster: "engine", afterburner: "engine", burn_drive: "engine", evade_boost: "engine",
    fuel_cell: "fuel", fuel_regulator: "fuel", fuel_cell_module: "fuel",
    tractor_range: "tractor", tractor_slots: "tractor", tractor_lock: "tractor",
    tractor_drag: "tractor", tractor_capacity: "tractor", tractor_beam_upgrade: "tractor",
    stasis_web: "scanner", target_painter: "scanner", energy_neut: "fuel",
    emp_bomb: "missile", heavy_torpedo: "missile", cluster_bomb: "missile",
    overload_pulse: "cannon",
    solar_wing: "solar",
    ore_scanner: "scanner", survey_scanner: "scanner", mining_laser: "scanner", nav_computer: "scanner",
    command_link: "scanner",
    cargo_expander: "cargo", ore_refinery: "cargo",
    turret: "cannon", mine_layer: "missile",
  };
  if (map[item.base]) return map[item.base];
  if (item.cat === "shield") return "shield_boost";
  if (item.cat === "armor" || item.cat === "hull") return "armor_boost";
  if (item.skill) return "shield_repair";
  return "misc";
}

// Human label for an icon key (tooltip / alt text).
const ITEM_ICON_LABEL = {
  laser: "Laser", cannon: "Cannon", missile: "Missile",
  shield_boost: "Shield Boost", shield_repair: "Shield Repair", shield_harden: "Shield Hardener",
  armor_boost: "Armor Boost", armor_repair: "Armor Repair", armor_harden: "Armor Hardener",
  engine: "Engine", fuel: "Fuel", tractor: "Tractor", solar: "Solar",
  scanner: "Scanner", cargo: "Cargo", misc: "Module",
};

// Inner SVG markup per icon key. currentColor is set by the caller (category
// tint), so glyphs read on a dark tile. Solid weapons, outlined utilities.
const ITEM_ICON_GLYPH = {
  // ── weapons (solid) ──
  laser: '<circle cx="5" cy="12" r="2.6" fill="currentColor"/><path d="M8 12h13M12.5 8.6h7M12.5 15.4h7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  cannon: '<rect x="3" y="9.2" width="12" height="5.6" rx="1.2" fill="currentColor"/><rect x="14.5" y="8" width="4.5" height="8" rx="1.2" fill="currentColor"/><circle cx="6" cy="12" r="1.1" fill="#0e1626"/>',
  missile: '<path d="M4 12l6-2.6h6l4 2.6-4 2.6h-6z" fill="currentColor"/><path d="M20 12l-4-2.6v5.2z" fill="currentColor"/><path d="M6 9.4l-2-2.4 3 2.6zM6 14.6l-2 2.4 3-2.6z" fill="currentColor"/>',
  // ── shields (outlined shield silhouette + modifier) ──
  shield_boost: '<path d="M12 3.2l7 2.6v4.8c0 4.8-3 7.7-7 9.4-4-1.7-7-4.6-7-9.4V5.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.6 13l3.4-3.4 3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  shield_repair: '<path d="M12 3.2l7 2.6v4.8c0 4.8-3 7.7-7 9.4-4-1.7-7-4.6-7-9.4V5.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 8.4v5.6M9.2 11.2h5.6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  shield_harden: '<path d="M12 3.2l7 2.6v4.8c0 4.8-3 7.7-7 9.4-4-1.7-7-4.6-7-9.4V5.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.4 9.6l7 5M15.6 9.6l-7 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  // ── armor (scale/chevron plates + modifier) ──
  armor_boost: '<path d="M4 10l8-4 8 4M4 15l8-4 8 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 6.5l2-2 2 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  armor_repair: '<path d="M4 11l8-4 8 4M4 16l8-4 8 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 3v4M10 5h4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  armor_harden: '<path d="M4 11l8-4 8 4M4 16l8-4 8 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.5 4l5 3M14.5 4l-5 3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  // ── utility / propulsion (outlined) ──
  engine: '<path d="M9 4h6l-1.5 9h-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M10.5 13.5c0 2 1.5 4 1.5 5.5 0-1.5 1.5-3.5 1.5-5.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  fuel: '<path d="M12 3.5c3.6 4.6 5 6.6 5 9.5a5 5 0 0 1-10 0c0-2.9 1.4-4.9 5-9.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9.5 13a2.5 2.5 0 0 0 2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  tractor: '<path d="M7 5v6a5 5 0 0 0 10 0V5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M7 5h3v6M17 5h-3v6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="18" r="1.4" fill="currentColor"/>',
  solar: '<circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.5v2.4M12 18.1v2.4M3.5 12h2.4M18.1 12h2.4M6 6l1.7 1.7M16.3 16.3L18 18M18 6l-1.7 1.7M7.7 16.3L6 18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  scanner: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M12 12l6.2-3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="16" cy="8.5" r="1.2" fill="currentColor"/>',
  cargo: '<path d="M12 3.5l8 4v9l-8 4-8-4v-9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M4 7.5l8 4 8-4M12 11.5V20" fill="none" stroke="currentColor" stroke-width="1.4"/>',
  misc: '<circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/>',
};

// Fruit and saplings of content/orchard.js, in their own colours, made from a tree's look: the key of a fruit is the id of its good, that of a
// sapling the id of its tree. FRUIT_SHAPE: by the fruit's `icon`, else its `shape`; CROWN_SHAPE: a crown as ellipses [x, y, rx, ry] or as fronds (a path).
const FRUIT_SHAPE = (() => {
  const dot = (x, y, r, c, more = "") => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '" ' + more + '/>', skin = (d, q) => '<path d="' + d + '" fill="' + q.c + '" stroke="' + q.edge + '" stroke-width="1.1" stroke-linejoin="round"/>';
  const line = (d, c, w) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>', shine = (x, y) => '<ellipse cx="' + x + '" cy="' + y + '" rx="1.5" ry="2.5" fill="#fff" opacity=".6" transform="rotate(28 ' + x + ' ' + y + ')"/>';
  const top = (q, y = 6) => line('M12 ' + y + 'Q12 3.4 10.6 1.6', q.bark, 1.7) + '<path d="M12.3 ' + (y - 1.2) + 'C13.4 1.2 17.4 .6 20.4 2C19 5.4 15.4 6.4 12.3 ' + (y - 1.2) + 'z" fill="' + q.leaf + '"/>', ring = (q, x, y, r, c = q.c) => dot(x, y, r, c, 'stroke="' + q.edge + '" stroke-width=".9"');
  const round = "M12 5.4C17.4 5.4 20.6 9.4 20.6 14C20.6 19 16.8 22.8 12 22.8C7.2 22.8 3.4 19 3.4 14C3.4 9.4 6.6 5.4 12 5.4z", drop = "M12 4.6C14 8.4 20 10.6 20 16C20 20.2 16.6 22.8 12 22.8C7.4 22.8 4 20.2 4 16C4 10.6 10 8.4 12 4.6z";
  const crown = (q, c) => '<path d="M8.4 7.6L7.4 1.4L10.4 3.8L12 .8L13.6 3.8L16.6 1.4L15.6 7.6z" fill="' + c + '" stroke="' + q.edge + '" stroke-width=".9" stroke-linejoin="round"/>';
  const SHAPE = {
    plum: q => skin("M12 5.6C17 5 19.6 9.2 19.6 14C19.6 19 16.4 22.8 12 22.8C7.6 22.8 4.4 19 4.4 14C4.4 9.2 7 5 12 5.6z", q) + line("M12.4 6.2C15.4 10 15.6 17 13 22", q.edge, 1.1) + '<ellipse cx="8.6" cy="12" rx="2" ry="3.8" fill="' + q.c2 + '" transform="rotate(14 8.6 12)"/>' + top(q),
    apple: q => skin("M12 7.4C14.4 5.2 21.4 5.2 21.4 12.6C21.4 18 17.6 22.8 14.6 22.8C13.4 22.8 12.8 22.2 12 22.2C11.2 22.2 10.6 22.8 9.4 22.8C6.4 22.8 2.6 18 2.6 12.6C2.6 5.2 9.6 5.2 12 7.4z", q) + shine(7, 11.6) + top(q, 8),
    peach: q => skin(round, q) + '<path d="M13.6 5.9C18.4 7 20.2 10 20 14.4C19.8 18.6 17 21.8 13.4 22.2C16.4 17 16.6 10.6 13.6 5.9z" fill="#f0664a" opacity=".75"/>' + line("M12.6 6C15.8 10.4 15.8 17 12.8 22", q.edge, 1.2) + shine(7.4, 12) + top(q),
    orange: q => skin(round, q) + [[9, 18.6], [13.4, 19.8], [16.6, 16.4], [12.4, 15.4], [16, 11.6]].map(([x, y]) => dot(x, y, 0.75, q.edge)).join("") + '<path d="M12 9.6L10.8 7.6L8 7.4L10.4 5.6L12 3.6L13.6 5.6L16 7.4L13.2 7.6z" fill="' + q.leaf + '"/>' + shine(7.2, 12.4),
    pear: q => skin("M12 4.6C15 4.6 15.4 7.4 15.8 9.6C16.4 12.4 20 13.4 20 17.2C20 20.8 16.6 22.8 12 22.8C7.4 22.8 4 20.8 4 17.2C4 13.4 7.6 12.4 8.2 9.6C8.6 7.4 9 4.6 12 4.6z", q) + shine(8, 16.6) + top(q, 5.4),
    lemon: q => '<g transform="rotate(-32 12 13)">' + skin("M1.4 13C2.6 12.4 3.6 11.4 4.6 10C8 5.2 16 5.2 19.4 10C20.4 11.4 21.4 12.4 22.6 13C21.4 13.6 20.4 14.6 19.4 16C16 20.8 8 20.8 4.6 16C3.6 14.6 2.6 13.6 1.4 13z", q) + '<ellipse cx="9.6" cy="10.4" rx="3.2" ry="1.3" fill="#fff" opacity=".65"/></g><path d="M17.4 6.2C16.6 3 18.6 1 22 .8C22.4 4 20.6 6.2 17.4 6.2z" fill="' + q.leaf + '"/>',
    drop: q => skin("M10.4 5.6C15.4 4.2 20.8 9 20.8 14.8C20.8 20 17 22.8 12.6 22.8C7 22.8 3.2 19.6 3.2 15.4C3.2 11.4 6 6.8 10.4 5.6z", q) + '<path d="M11.4 5.9C16 5.4 20.3 9.6 20.2 14.8C20.1 17.4 19 19.6 17.2 20.9C18 14.6 16 9.2 11.4 5.9z" fill="' + q.c2 + '"/>' + shine(7.4, 12.6) + top(q),
    berries: q => top(q, 7) + [[7.4, 9.6], [12.2, 8.6, 1], [17, 9.8], [9.6, 14.2, 1], [14.8, 14.4], [12.2, 19.2]].map(([x, y, b]) => ring(q, x, y, 3.3, b ? q.c2 : q.c) + dot(x - 1, y - 1.1, 0.8, "#fff", 'opacity=".7"')).join(""),
    bunch: q => line("M12 1.4V9M12 2.6C9 1.4 5.4 2.4 3.4 5.4M12 2.6C15 1.4 18.6 2.4 20.6 5.4", q.leaf, 2) + [[8.2, 9], [15.8, 9, 1], [12, 9.6], [6.6, 13.2, 1], [17.4, 13.2], [10.2, 13.8], [13.9, 14, 1], [8.8, 17.6], [15.2, 17.8], [12, 20.2, 1]].map(([x, y, b]) => '<ellipse cx="' + x + '" cy="' + y + '" rx="2.1" ry="2.9" fill="' + (b ? q.c2 : q.c) + '" stroke="' + q.edge + '" stroke-width=".8"/>').join(""),
    pair: q => line("M6.8 14C7.4 8.6 10 4.6 14.4 2M17 15.4C17.4 10.4 16.6 5.6 14.4 2", q.bark, 1.5) + '<path d="M14.2 2.2C10.8 .2 7 .8 4.8 3.6C8.2 5.6 12 5 14.2 2.2z" fill="' + q.leaf + '"/>' + ring(q, 6.8, 16.6, 5) + ring(q, 17.2, 17.8, 4.8) + dot(5.2, 14.8, 1.3, "#fff", 'opacity=".65"') + dot(15.7, 16, 1.2, "#fff", 'opacity=".65"'),
    crowned: q => crown(q, q.c2) + skin("M12 6.4C17.6 6.4 21 10 21 14.6C21 19.4 17.2 22.8 12 22.8C6.8 22.8 3 19.4 3 14.6C3 10 6.4 6.4 12 6.4z", q) + '<path d="M13 11.4C16.6 11 18.4 13.4 17.6 16.4C16.8 19 14 19.8 11.8 18.4C13.4 16.4 13.8 14 13 11.4z" fill="' + q.c2 + '"/>' + [[14.8, 13.4], [15.8, 15.8], [14, 17.2]].map(([x, y]) => dot(x, y, 0.95, q.edge)).join("") + shine(7, 12.6),
    lychee: q => skin(round, q) + [[8, 10], [12.2, 9.4], [16.2, 10.6], [6.4, 14], [10.2, 13.6], [14.2, 13.8], [17.8, 14.6], [8.2, 17.6], [12.2, 17.8], [16, 18], [11.8, 21]].map(([x, y]) => dot(x, y, 1.15, q.c2)).join("") + top(q),
    star: q => skin("M12 1.6L15 8.6L22.6 9.4L16.9 14.4L18.6 21.9L12 18L5.4 21.9L7.1 14.4L1.4 9.4L9 8.6z", q) + line("M12 12.6V5M12 12.6L19 10.6M12 12.6L16.2 18.8M12 12.6L7.8 18.8M12 12.6L5 10.6", q.c2, 1.3),
    ember: q => line("M12 5V1.4", q.bark, 2) + '<path d="' + drop + '" fill="#6b4450" stroke="#a8808a" stroke-width="1"/>' + line("M12 8.4L10.6 12.4L13 15.4L11.2 20.4M10.6 12.4L7 15.4M13 15.4L17 17.2", q.c, 2.5) + line("M12 9.4L10.8 12.4L12.9 15.4L11.6 19", "#ffe08a", 1),
  };
  const lit = '<ellipse cx="12.6" cy="16.2" rx="4.6" ry="4.4" fill="#fff6c8"/>', star = "M18 12.6L19 16.4L22.8 17.4L19 18.4L18 22.2L17 18.4L13.2 17.4L17 16.4z";   // the same shape on another world
  return { ...SHAPE, lantern: q => SHAPE.pear(q) + lit + line("M3.4 7.4L1.4 5.8M20.6 7.4L22.6 5.8M2.4 12H.8M21.6 12H23.2", "#ffe89a", 1.5), comet: q => SHAPE.pair(q) + '<path d="' + star + '" fill="#fff"/>' + line("M2.6 9.4L4.6 11.6M6.4 7.4L6.8 9.6", "#ffd0e4", 1.4) };
})();
const CROWN_SHAPE = {
  round: [[12, 8, 7.4, 6.4]], oval: [[12, 7.6, 4.8, 7]], cone: [[12, 12, 7.4, 2.8], [12, 7.8, 5.2, 2.8], [12, 3.6, 2.8, 2.8]], umbrella: [[12, 5.6, 9.4, 3.4]], tiers: [[12, 12.4, 8.4, 1.9], [12, 7.9, 6.2, 1.9], [12, 3.4, 3.8, 1.9]],
  weeping: [[12, 5, 7.6, 3.8], [5.4, 9.4, 1.7, 5.4], [18.6, 9.4, 1.7, 5.4], [9, 8.6, 1.4, 4], [15, 8.6, 1.4, 4]], pads: [[6.6, 9.6, 5, 2.5], [17.6, 7.6, 5, 2.5], [11, 3.8, 5, 2.5]], poms: [[5.6, 9, 3.8, 3.8], [18.4, 9, 3.8, 3.8], [12, 4.6, 4.2, 4.2]],
  spiral: [[15, 12.4, 6.4, 2], [8.6, 8.4, 5.6, 2], [14, 4.6, 4.6, 1.9], [10.4, 1.9, 2.6, 1.4]], palm: "M12 6C9 2 4 2.4 2 7M12 6C15 2 20 2.4 22 7M12 6C8 5.4 5 8.4 5 12.4M12 6C16 5.4 19 8.4 19 12.4M12 6V1.4", fan: "M12 13L2.6 9M12 13L5.4 3.6M12 13V1.4M12 13L18.6 3.6M12 13L21.4 9",
};
for (const { id, name, fruit, look } of ORCHARD.TREES) {
  const hex = c => "#" + c.toString(16).padStart(6, "0"), dark = c => hex([16, 8, 0].reduce((n, s) => n | Math.round((c >> s & 255) * 0.5) << s, 0)), F = look.fruit, [low, mid, high] = look.leaf.map(hex), crown = CROWN_SHAPE[look.crown];
  ITEM_ICON_LABEL[fruit[0]] = name; ITEM_ICON_GLYPH[fruit[0]] = FRUIT_SHAPE[F.icon || F.shape]({ c: hex(F.c), c2: hex(F.c2), edge: dark(F.c), leaf: high, bark: "#b08a64" });
  ITEM_ICON_LABEL[id] = name + " sapling"; ITEM_ICON_GLYPH[id] = '<path d="M12 18V6" stroke="#a57c58" stroke-width="2"/>'
    + (typeof crown === "string" ? '<path d="' + crown + '" fill="none" stroke="' + low + '" stroke-width="3.4" stroke-linecap="round"/><path d="' + crown + '" fill="none" stroke="' + high + '" stroke-width="1.8" stroke-linecap="round"/>'
      : crown.map(([x, y, a, b]) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '" fill="' + mid + '" stroke="' + low + '" stroke-width=".8"/><ellipse cx="' + (x - a * 0.2) + '" cy="' + (y - b * 0.35) + '" rx="' + a * 0.5 + '" ry="' + b * 0.4 + '" fill="' + high + '"/>').join(""))
    + '<path d="M6.6 16.6H17.4L16 22.8H8z" fill="#c79a66" stroke="#6e4c30" stroke-width="1" stroke-linejoin="round"/><path d="M7 18.8H17" stroke="#6e4c30" stroke-width="1"/><circle cx="18.6" cy="18.4" r="3.6" fill="' + hex(F.c) + '" stroke="#fff" stroke-width="1"/>';
}

// The same as a picture for a canvas: one for each key, made when it is first asked for; until `complete` there is nothing to draw.
const ITEM_ICON_IMAGE = {};
function itemIconImage(key) {
  if (!ITEM_ICON_IMAGE[key]) { const im = ITEM_ICON_IMAGE[key] = new Image(); im.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96">' + ITEM_ICON_GLYPH[key] + "</svg>"); }
  return ITEM_ICON_IMAGE[key];
}

// itemIconSVG(keyOrItem) → inline SVG string sized to fill its tile.
function itemIconSVG(keyOrItem) {
  const key = (typeof keyOrItem === "string") ? keyOrItem : itemIconKey(keyOrItem);
  const glyph = ITEM_ICON_GLYPH[key] || ITEM_ICON_GLYPH.misc;
  return '<svg viewBox="0 0 24 24" width="100%" height="100%" style="display:block;padding:15%;box-sizing:border-box" '
    + 'role="img" aria-label="' + (ITEM_ICON_LABEL[key] || "Module") + '">' + glyph + '</svg>';
}
