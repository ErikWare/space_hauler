/* forge/modules/hud.js — Forge canvas HUD renderer.
 *
 * Global: ForgeHUD  (plain IIFE — paste directly into an inline <script> block).
 * Blueprint: forge/SYSTEMS_SPEC.md §3. Canvas 2D only, no DOM elements.
 *
 * All layout is authored at a 390×700 base viewport and scaled by
 * k = min(W/390, H/700); right/bottom elements anchor to W/H (spec §3.7).
 *
 * Key exports:
 *   initHUD(canvas, ctx, opts?) → bind a canvas + 2D context (any ctx-shaped object works);
 *                                 opts.onSkillActivate(slotIndex) fires on a skill-button tap
 *   drawHUD(state)           → draw one HUD frame from a plain model object
 *   resizeHUD(canvas)        → recompute W/H/k after a canvas resize; returns k
 *   chargeColor(t)           → charge-arc color ramp for the game's existing arc (§3.3)
 *   hitSkillButton(x,y)      → fit-slot index of the skill button hit | -1
 *   skillSlotRect(i)         → rect of reserved weapon/skill slot i in the 2×4 grid
 *   skillTap(x,y)            → hit-test a skill button and fire onSkillActivate; returns fit-slot | -1
 *   bottomCluster()          → shared left-column layout (quest / 2×4 modules / SURVEY+SCAN)
 *   drawProjectile(ctx,proj) → render an in-flight shot (laser beam / cannon slug / missile)
 *   COL (canonical palette), getState(), selfTest()
 *
 * drawHUD state model (all plain numbers/objects, no engine coupling):
 *   { hp:{shield,shieldMax,armor,armorMax,hull,hullMax},
 *     fuel, fuelMax, solar, cargo, cargoMax, credits, dist,
 *     // one descriptor per ForgeEquipment fit-slot (nulls = empty reserved cells).
 *     // 2x4 grid above SURVEY/SCAN, under the quest tracker.
 *     skills:[{item,active,cooldownRemaining,cooldownTotal} ...8],
 *     weapon:{type:"laser"|"cannon"|"missile", ammo},  // equipped-weapon indicator (top-right)
 *     minimap:{ship:{x,y}, station:{x,y}, planets:[{x,y,r,mid}], rocks:[{x,y,color}], range},
 *     toasts:[{text,age}], flash:{hull,shield}, gameOver, t }
 *
 * projectile model (drawProjectile):
 *   { type, from:{x,y}, to:{x,y},  // laser beam endpoints
 *     x, y, angle }                // cannon/missile in-flight position + heading
 */
;(function (root) {
  "use strict";

  /* Canonical palette (SYSTEMS_SPEC.md — shared across HUD, tooltips, sprite briefs). */
  var COL = {
    bg: "#0d1017", bgPanel: "rgba(13,16,23,0.92)",
    ink: "#e8edf4", dim: "#9aa7b8", faint: "#3a4658",
    line: "#333f50", slot: "#1c2430",
    shield: "#4ad2ff", armor: "#ffb040", hull: "#ff5060",
    fuel: "#7bd88f", fuelLow: "#ff6b6b", cargo: "#57d1c9",
    charge0: "#4a7bff", charge1: "#ff9a3c", charge2: "#ffffff",
    rNormal: "#e8edf4", rRare: "#5c8cff", rUnique: "#ffd24a", rElite: "#ff7a3c"
  };

  // Rarity palette for equipment borders (matches the DOM gear panel — v4.1 revamp).
  var RARITY = { normal: "#8a8f98", rare: "#57d1c9", unique: "#ffd24a", elite: "#9b70ff" };

  // Category → badge color: weapon red · shield cyan · armor yellow · hull green ·
  // skill purple · everything else grey. An item is a weapon/skill by its descriptor.
  var CAT_COL = { weapon: "#ff5060", shield: "#57d1c9", armor: "#ffd24a", hull: "#7bd88f", skill: "#9b70ff", misc: "#8a8f98" };
  function badgeKey(item) {
    if (!item) return "misc";
    if (item.weapon) return "weapon";
    if (item.skill) return "skill";
    if (item.cat === "shield") return "shield";
    if (item.cat === "armor") return "armor";
    if (item.cat === "hull") return "hull";
    return "misc";
  }
  // Badge = colored disc + first 2 chars of the category, uppercased in white.
  function catBadge(item) { var key = badgeKey(item); return { col: CAT_COL[key], txt: key.slice(0, 2).toUpperCase() }; }

  // Skill-button type tag: weapon → LAS/CAN/MSL · skill module → its repair kind.
  function skillTag(item) {
    if (item && item.named) return CONFIG.loot.named.finds[item.base].tag;
    if (item && item.weapon) { var t = item.weapon.type; return t === "laser" ? "LAS" : t === "cannon" ? "CAN" : t === "missile" ? "MSL" : "WPN"; }
    if (item && item.skill) {
      var f = item.skill.skill_fn;
      if (f === "hull_repair") return "HULL+";
      if (f === "shield_regen") return "SHLD+";
      if (f === "fuel_cell") return "FUEL+";
      if (f === "armor_repair") return "ARM+";
      if (f === "reactive_hardener") return "HARD";
      if (f === "afterburner") return "BURN";
      if (f === "evade_boost") return "EVADE";
      if (f === "stasis_web") return "WEB";
      if (f === "emp_bomb") return "EMP";
      if (f === "heavy_torpedo") return "TORP";
      if (f === "cluster_bomb") return "CLST";
      if (f === "target_painter") return "PAINT";
      if (f === "overload_pulse") return "OVLD";
      if (f === "energy_neut") return "NEUT";
      return "SKL+";
    }
    return "";
  }

  // Single-letter weapon badge glyph (top-right indicator).
  var WEAPON_LETTER = { laser: "L", cannon: "C", missile: "M" };

  /* Nebula screen-border tint (rgb triplets; alpha applied at 0.15). Purple is the
   * build-request default; the actual cloud color tints it when the game supplies it. */
  var NEBULA_TINT = { cyan: "74,210,255", purple: "150,90,255", orange: "255,150,60" };

  var canvas = null, ctx = null, W = 390, H = 700, k = 1;
  var onSkillActivateCb = null;

  /* ── setup / scaling ─────────────────────────────────────────────────────── */

  function initHUD(canvas_, ctx_, opts) {
    canvas = canvas_ || null;
    ctx = ctx_ || null;
    if (opts && typeof opts.onSkillActivate === "function") onSkillActivateCb = opts.onSkillActivate;
    return resizeHUD(canvas);
  }

  function resizeHUD(canvas_) {
    if (canvas_) canvas = canvas_;
    if (canvas) { W = canvas.width || W; H = canvas.height || H; }
    k = Math.min(W / 390, H / 700);
    return k;
  }

  /* ── small draw helpers ──────────────────────────────────────────────────── */

  function font(px, bold) {
    return (bold ? "bold " : "") + Math.max(1, Math.round(px * k)) + "px monospace";
  }

  function rrect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  // Slot fill → colored fill w·ratio → line stroke (spec §3.1 bar recipe).
  function bar(x, y, w, h, ratio, color) {
    ratio = ratio < 0 ? 0 : (ratio > 1 ? 1 : ratio);
    ctx.fillStyle = COL.slot;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * ratio, h);
    ctx.strokeStyle = COL.line;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
  }

  function hexLerp(a, b, t) {
    function ch(hex, i) { return parseInt(hex.substr(1 + i * 2, 2), 16); }
    function hx(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }
    return "#" + hx(ch(a, 0) + (ch(b, 0) - ch(a, 0)) * t)
               + hx(ch(a, 1) + (ch(b, 1) - ch(a, 1)) * t)
               + hx(ch(a, 2) + (ch(b, 2) - ch(a, 2)) * t);
  }

  // A bar's own colours, lighter and darker: worked out once for each colour, not in every frame.
  var LIGHT = new Map(), DARK = new Map(), GLINT = new Map();
  function tint(kept, color, to, t) {
    var v = kept.get(color); if (!v) kept.set(color, v = hexLerp(color, to, t));
    return v;
  }

  // Charge-arc color ramp (spec §3.3): charge0 → charge1 → charge2 as t goes 0→1.
  function chargeColor(t) {
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    return t <= 0.5 ? hexLerp(COL.charge0, COL.charge1, t * 2)
                    : hexLerp(COL.charge1, COL.charge2, (t - 0.5) * 2);
  }

  /* ── layout rects (single source for draw + hit-tests) ───────────────────── */

  // Bottom-left cluster (single source for HUD + gameButtons):
  //   quest tracker
  //   3×4 weapon/skill pad — row 0 guns, rows 1–2 systems (up to 8 utilities)
  //   SURVEY | SCAN  — equal-size pair on the bottom edge
  var SKILL_SIZE = 36, SKILL_GAP = 5, SKILL_X = 12, SKILL_COLS = 4, SKILL_ROWS = 3;
  var SKILL_MAX = SKILL_COLS * SKILL_ROWS;
  var SKILL_SYSTEM_MAX = SKILL_COLS * (SKILL_ROWS - 1);
  var TOOL_H = 26, CLUSTER_GAP = 8, CLUSTER_PAD = 12, QUEST_H = 40;
  var _skillLayout = [];
  var _skillPadRects = [];
  var _skillSlotN = SKILL_MAX;
  var _weaponSlots = 4;
  function bottomCluster() {
    var size = SKILL_SIZE * k, gap = SKILL_GAP * k, x = SKILL_X * k;
    var gridW = SKILL_COLS * size + (SKILL_COLS - 1) * gap;
    var gridH = SKILL_ROWS * size + (SKILL_ROWS - 1) * gap;
    var btnH = TOOL_H * k, pad = CLUSTER_PAD * k, stackGap = CLUSTER_GAP * k;
    var toolsY = H - pad - btnH;
    var gridY = toolsY - stackGap - gridH;
    var questH = QUEST_H * k;
    var btnW = (gridW - gap) / 2;
    return {
      x: x, gap: gap, size: size, cols: SKILL_COLS, rows: SKILL_ROWS,
      gridW: gridW, gridH: gridH, gridY: gridY,
      survey: { x: x, y: toolsY, w: btnW, h: btnH },
      scan: { x: x + btnW + gap, y: toolsY, w: btnW, h: btnH },
      skillRow: { x: x, y: gridY, w: gridW, h: gridH },
      quest: { x: x, y: gridY - stackGap - questH, w: gridW, h: questH }
    };
  }
  function skillSlotRect(i) {
    var c = bottomCluster();
    var wN = _weaponSlots > 0 ? _weaponSlots : SKILL_COLS;
    var col, row;
    if (i < wN) { col = i; row = 0; }
    else {
      var si = i - wN;
      col = si % SKILL_COLS;
      row = 1 + Math.floor(si / SKILL_COLS);
    }
    return { x: c.x + col * (c.size + c.gap),
             y: c.gridY + row * (c.size + c.gap),
             w: c.size, h: c.size };
  }
  function skillRowRect() { return bottomCluster().skillRow; }

  // Weapon-type indicator badge, upper-right (below the mini-map disc).
  function weaponBadgeRect() {
    var w = 42 * k, h = 18 * k;
    return { x: W - 12 * k - w, y: 174 * k, w: w, h: h };
  }

  // Warp-gate button — station action row (top-left), sits next to DOCK/FUEL.
  // Matches gameButtons().warp layout in game/ui.js (x:164, y:96*k, w:68, h:26).
  function warpRect() { return { x: 164, y: 96 * k, w: 68, h: 26 }; }
  // Same gate as DOCK/FUEL (stationUI / stationActionR) so all three appear together.
  function warpVisible(s) {
    if (!s) return false;
    if (s.stationUI || s.docked) return true;
    var r = 200;
    try { if (typeof CONFIG !== "undefined" && CONFIG.stationActionR != null) r = CONFIG.stationActionR; } catch (e) {}
    return s.stationDist != null && s.stationDist <= r;
  }
  function hitWarpButton(x, y) {
    var r = warpRect();
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  // Hit-test against filled buttons drawn last frame; returns the ForgeEquipment
  // fit-slot index, or −1. Empty-but-available cells are hitSkillPad, not this.
  function hitSkillButton(x, y) {
    for (var i = 0; i < _skillLayout.length; i++) {
      var r = _skillLayout[i].rect;
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return _skillLayout[i].slot;
    }
    return -1;
  }
  function hitSkillPad(x, y) {
    for (var i = 0; i < _skillPadRects.length; i++) {
      var r = _skillPadRects[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
    }
    return false;
  }
  function skillSlotCount(s) {
    var n;
    if (s && s.skillSlots != null) n = s.skillSlots | 0;
    else if (s && s.skills && s.skills.length) n = s.skills.length;
    else n = SKILL_MAX;
    if (n < 0) n = 0;
    if (n > SKILL_MAX) n = SKILL_MAX;
    return n;
  }

  // Route a tap to the skill buttons: if one is hit, fire the onSkillActivate
  // callback (set via initHUD) with the fit-slot index and return it; otherwise −1.
  function skillTap(x, y) {
    var i = hitSkillButton(x, y);
    if (i !== -1 && onSkillActivateCb) onSkillActivateCb(i);
    return i;
  }

  /* ── HUD sections ────────────────────────────────────────────────────────── */

  // A glossy rounded "pill" vital bar: colored underglow, dark track, gradient
  // fill with a top gloss band + bright leading cap, and an optional low-warning
  // pulse ring (pass warnT = s.t to arm it). The caller draws the label.
  function vitalBar(x, y, w, h, ratio, color, warnT) {
    ratio = ratio < 0 ? 0 : (ratio > 1 ? 1 : ratio);
    var r = h / 2;
    // soft colored underglow so a healthy bar reads as "lit"
    ctx.globalAlpha = 0.14;
    rrect(ctx, x - 1.5 * k, y - 1.5 * k, w + 3 * k, h + 3 * k, r + 1.5 * k);
    ctx.fillStyle = color; ctx.fill();
    ctx.globalAlpha = 1;
    // recessed dark track
    rrect(ctx, x, y, w, h, r);
    ctx.fillStyle = "#0c111b"; ctx.fill();
    ctx.strokeStyle = "rgba(233,237,244,0.08)"; ctx.lineWidth = 1; ctx.stroke();
    // gradient fill, clipped so the leading edge keeps a rounded cap
    if (ratio > 0) {
      ctx.save();
      rrect(ctx, x, y, w, h, r); ctx.clip();
      var fw = Math.max(h, w * ratio);
      var g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, tint(LIGHT, color, "#ffffff", 0.30));
      g.addColorStop(0.55, color);
      g.addColorStop(1, tint(DARK, color, "#000000", 0.30));
      ctx.fillStyle = g;
      rrect(ctx, x, y, fw, h, r); ctx.fill();
      // gloss band along the top third
      ctx.globalAlpha = 0.22; ctx.fillStyle = "#ffffff";
      rrect(ctx, x + 1.5 * k, y + 1.2 * k, Math.max(0.1, fw - 3 * k), h * 0.42, r * 0.6); ctx.fill();
      ctx.globalAlpha = 1;
      // bright leading cap
      if (ratio < 0.99) {
        ctx.fillStyle = tint(GLINT, color, "#ffffff", 0.55);
        ctx.fillRect(x + fw - 2 * k, y, 2 * k, h);
      }
      ctx.restore();
    }
    // low-vital warning: a pulsing colored outline (hull <30%, fuel <15%)
    if (warnT != null) {
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(warnT * 6));
      ctx.strokeStyle = color; ctx.lineWidth = 1.5 * k;
      rrect(ctx, x - 1 * k, y - 1 * k, w + 2 * k, h + 2 * k, r + 1 * k); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
    }
  }

  // Vertical sibling of vitalBar: same glossy pill language, but the fill grows
  // bottom-up like a gauge. Four of these in a row replace four full-width
  // horizontal bars, which freed the whole top band for the match card.
  function vitalBarV(x, y, w, h, ratio, color, warnT) {
    ratio = ratio < 0 ? 0 : (ratio > 1 ? 1 : ratio);
    var r = w / 2;
    ctx.globalAlpha = 0.14;
    rrect(ctx, x - 1.5 * k, y - 1.5 * k, w + 3 * k, h + 3 * k, r + 1.5 * k);
    ctx.fillStyle = color; ctx.fill();
    ctx.globalAlpha = 1;
    rrect(ctx, x, y, w, h, r);
    ctx.fillStyle = "#0c111b"; ctx.fill();
    ctx.strokeStyle = "rgba(233,237,244,0.08)"; ctx.lineWidth = 1; ctx.stroke();
    if (ratio > 0) {
      ctx.save();
      rrect(ctx, x, y, w, h, r); ctx.clip();
      var fh = Math.max(w, h * ratio);
      var fy = y + h - fh;                       // grows up from the bottom
      var g = ctx.createLinearGradient(x, fy, x + w, fy);
      g.addColorStop(0, tint(LIGHT, color, "#ffffff", 0.30));
      g.addColorStop(0.55, color);
      g.addColorStop(1, tint(DARK, color, "#000000", 0.30));
      ctx.fillStyle = g;
      rrect(ctx, x, fy, w, fh, r); ctx.fill();
      // gloss band down the left third
      ctx.globalAlpha = 0.22; ctx.fillStyle = "#ffffff";
      rrect(ctx, x + 1.2 * k, fy + 1.5 * k, w * 0.42, Math.max(0.1, fh - 3 * k), r * 0.6); ctx.fill();
      ctx.globalAlpha = 1;
      // bright cap at the top of the fill
      if (ratio < 0.99) {
        ctx.fillStyle = tint(GLINT, color, "#ffffff", 0.55);
        ctx.fillRect(x, fy, w, 2 * k);
      }
      ctx.restore();
    }
    if (warnT != null) {
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(warnT * 6));
      ctx.strokeStyle = color; ctx.lineWidth = 1.5 * k;
      rrect(ctx, x - 1 * k, y - 1 * k, w + 2 * k, h + 2 * k, r + 1 * k); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
    }
  }

  // Geometry of the vertical vitals cluster (top-left). Exported via
  // vitalsRect() so the flight HUD can lay the match card beside it.
  // Pitch (w + gap = 30) is sized for a FIVE-character readout: "99999" at the
  // 7.5 value font measures ~24px, leaving ~6px between neighbouring columns.
  // Late-game hulls can exceed that, so vitalNum() folds anything past 5 digits
  // into k / M notation — the column can never be overrun.
  var VIT = { x0: 12, w: 18, gap: 12, top: 17, h: 42 };
  function vitalNum(v) {
    v = Math.round(v || 0);
    if (v >= 1000000) return Math.round(v / 100000) / 10 + "M";   // 1.2M
    if (v >= 100000) return Math.round(v / 1000) + "k";           // 123k
    return String(v);
  }
  function vitalsRect() {
    var pitch = (VIT.w + VIT.gap) * k;
    return { x: VIT.x0 * k, y: 5 * k,
             w: pitch * 4 - VIT.gap * k, h: (VIT.top + VIT.h + 11) * k };
  }

  function drawTopStrip(s) {
    var hp = s.hp || {}, t = s.t || 0;
    // soft panel: opaque at the top, fading to nothing — no hard bottom edge
    var pg = ctx.createLinearGradient(0, 0, 0, 82 * k);
    pg.addColorStop(0, "rgba(10,13,21,0.94)");
    pg.addColorStop(0.6, "rgba(10,13,21,0.72)");
    pg.addColorStop(1, "rgba(10,13,21,0)");
    ctx.fillStyle = pg;
    ctx.fillRect(0, 0, W, 84 * k);

    // ── vitals: four vertical gauges in one narrow left cluster ──────────────
    // Was four 132k-wide horizontal pills + 100k of "SHD 50/100" labels, which
    // ate the entire top band. Vertical bars carry the same read (fraction at a
    // glance, colour-coded, warn pulse) in ~110k instead of ~245k. The bar shows
    // the fraction, so only the CURRENT value is printed under it — cur/max at
    // this column width would collide with the neighbouring gauge.
    var fuel = s.fuel || 0, fuelMax = s.fuelMax || 1, fr = fuel / fuelMax;
    var fuelCol = s.solar ? COL.charge2 : (fr < 0.25 ? COL.fuelLow : COL.fuel);
    var cols = [
      { cur: hp.shield || 0, max: hp.shieldMax || 1, col: COL.shield, tag: "SHD" },
      { cur: hp.armor || 0,  max: hp.armorMax || 1,  col: COL.armor,  tag: "ARM" },
      { cur: hp.hull || 0,   max: hp.hullMax || 1,   col: COL.hull,   tag: "HULL" },
      { cur: fuel,           max: fuelMax,           col: fuelCol,    tag: "FUEL", fuel: true }
    ];
    var vx0 = VIT.x0 * k, vw = VIT.w * k, vgap = VIT.gap * k;
    var vTop = VIT.top * k, vH = VIT.h * k;
    for (var i = 0; i < cols.length; i++) {
      var c = cols[i], cx = vx0 + i * (vw + vgap);
      var ratio = c.max > 0 ? c.cur / c.max : 0;
      var warn = c.fuel ? (ratio < 0.15 && !s.solar) : (c.tag === "HULL" && ratio < 0.30);
      vitalBarV(cx, vTop, vw, vH, ratio, c.col, warn ? t : null);
      var lit = hexLerp(c.col, "#ffffff", 0.5);
      // tag above
      ctx.fillStyle = warn ? c.col : lit;
      ctx.font = font(7, true);
      ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.fillText(c.tag, cx + vw / 2, vTop - 4 * k);
      // current value below (max is what the gauge itself is showing)
      ctx.fillStyle = lit;
      ctx.font = font(7.5, true);
      ctx.textBaseline = "top";
      ctx.fillText(vitalNum(c.cur), cx + vw / 2, vTop + vH + 4 * k);
    }
    ctx.textAlign = "left"; ctx.textBaseline = "middle";

    // ── nav cluster, top-right: credits chip + base / region / coord ──
    var rx = W - 12 * k;
    ctx.font = font(11, true);
    var credTxt = (s.credits != null ? Math.round(s.credits) : 0) + "cr";
    var cw = ctx.measureText(credTxt).width + 24 * k;
    rrect(ctx, rx - cw, 6 * k, cw, 20 * k, 6 * k);
    ctx.fillStyle = "rgba(20,28,42,0.72)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,210,74,0.35)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = COL.rUnique;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText("◇", rx - cw + 8 * k, 16.5 * k);
    ctx.fillStyle = COL.ink;
    ctx.textAlign = "right";
    ctx.fillText(credTxt, rx - 8 * k, 16.5 * k);
    // base distance · region · coordinates
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "right";
    ctx.fillStyle = COL.dim; ctx.font = font(9.5, false);
    if (!s.arena) ctx.fillText("base " + (s.dist != null ? Math.round(s.dist) : 0) + "m", rx, 39 * k);
    if (s.region != null) { ctx.fillStyle = COL.accent || "#57d1c9"; ctx.font = font(10, true);
      ctx.fillText("R-" + s.region, rx, 53 * k); }
    if (s.coord) { ctx.fillStyle = COL.dim; ctx.font = font(8.5, false);
      ctx.fillText(s.coord.x + ", " + s.coord.y, rx, 65 * k); }
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }

  function drawMinimap(s) {
    var mm = s.minimap || {};
    var R = 44 * k, cx = W - 58 * k, cy = 118 * k;
    var range = mm.range || 1000;
    var kMap = R / range;
    var ship = mm.ship || { x: 0, y: 0 };

    // recessed radar dish: radial gradient for depth (lighter toward the top)
    var mg = ctx.createRadialGradient(cx, cy - R * 0.35, R * 0.15, cx, cy, R);
    mg.addColorStop(0, "rgba(18,27,42,0.94)");
    mg.addColorStop(1, "rgba(8,11,19,0.94)");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = mg;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    (mm.planets || []).forEach(function (p) {
      ctx.beginPath();
      ctx.arc(cx + (p.x - ship.x) * kMap, cy + (p.y - ship.y) * kMap,
              Math.max(3, (p.r || 0) * kMap), 0, Math.PI * 2);
      ctx.fillStyle = p.mid || COL.dim;
      ctx.fill();
    });

    (mm.rocks || []).forEach(function (r) {
      ctx.fillStyle = r.color || COL.dim;
      ctx.fillRect(cx + (r.x - ship.x) * kMap - 1.5 * k, cy + (r.y - ship.y) * kMap - 1.5 * k, 3 * k, 3 * k);
    });
    // outposts: bright diamonds in owner color; rim-clamped when out of range so
    // the settled world is always visible on the dial (§living-world markers)
    (mm.outposts || []).forEach(function (o) {
      var dx = o.x - ship.x, dy = o.y - ship.y, d = Math.sqrt(dx * dx + dy * dy);
      var px, py;
      if (d * kMap <= R - 6 * k) { px = cx + dx * kMap; py = cy + dy * kMap; }
      else { var a = Math.atan2(dy, dx); px = cx + Math.cos(a) * (R - 6 * k); py = cy + Math.sin(a) * (R - 6 * k); }
      var r0 = (o.owned ? 4.5 : 3.5) * k;
      if (o.attacked) r0 *= 1 + 0.3 * Math.sin((s.t || 0) * 6);
      ctx.fillStyle = o.attacked ? "#ff5060" : (o.color || COL.dim);
      ctx.beginPath();
      ctx.moveTo(px, py - r0); ctx.lineTo(px + r0, py); ctx.lineTo(px, py + r0); ctx.lineTo(px - r0, py);
      ctx.closePath(); ctx.fill();
      if (o.owned) { ctx.strokeStyle = "#e8fdf9"; ctx.lineWidth = 1 * k; ctx.stroke(); }
    });
    // Identified heavy-body sites: hollow hexes, rim-clamped like the outposts.
    (mm.sites || []).forEach(function (t) {
      var dx = t.x - ship.x, dy = t.y - ship.y, d = Math.sqrt(dx * dx + dy * dy);
      var px, py;
      if (d * kMap <= R - 6 * k) { px = cx + dx * kMap; py = cy + dy * kMap; }
      else { var a = Math.atan2(dy, dx); px = cx + Math.cos(a) * (R - 6 * k); py = cy + Math.sin(a) * (R - 6 * k); }
      var r0 = 3.2 * k;
      ctx.strokeStyle = t.fortified ? "#ff9a3c" : (t.color || COL.dim);
      ctx.lineWidth = 1.2 * k;
      ctx.beginPath();
      for (var hi = 0; hi < 6; hi++) {
        var ha = hi * Math.PI / 3;
        if (hi === 0) ctx.moveTo(px + Math.cos(ha) * r0, py + Math.sin(ha) * r0);
        else ctx.lineTo(px + Math.cos(ha) * r0, py + Math.sin(ha) * r0);
      }
      ctx.closePath(); ctx.stroke();
      ctx.lineWidth = 1;
    });
    // Survey contacts: unlabelled returns on the dial after a region SURVEY.
    // Brighter + slightly larger so POIs read as the point of the sweep.
    (mm.contacts || []).forEach(function (c) {
      var dx = c.x - ship.x, dy = c.y - ship.y, d = Math.sqrt(dx * dx + dy * dy);
      var px, py;
      if (d * kMap <= R - 6 * k) { px = cx + dx * kMap; py = cy + dy * kMap; }
      else { var a = Math.atan2(dy, dx); px = cx + Math.cos(a) * (R - 6 * k); py = cy + Math.sin(a) * (R - 6 * k); }
      var pulse = 0.72 + 0.28 * Math.sin((s.t || 0) * 2.6 + px);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = c.cls === "hostile" ? "#ff8a8a" : c.cls === "signal" ? "#7fdfff" : "#c8d8e8";
      ctx.font = "bold " + Math.max(9, 10 * k) + "px monospace";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(c.cls === "hostile" ? "△" : c.cls === "signal" ? "⌁" : "◌", px, py);
      // soft ping ring so contacts pop on the radar dish
      ctx.strokeStyle = ctx.fillStyle;
      ctx.globalAlpha = 0.35 * pulse;
      ctx.lineWidth = 1 * k;
      ctx.beginPath(); ctx.arc(px, py, 5.5 * k, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    });
    ctx.restore();

    // Station dot; clamped to the rim with an outward chevron when off-range (§3.2).
    if (mm.station) {
      var dx = mm.station.x - ship.x, dy = mm.station.y - ship.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      ctx.fillStyle = COL.charge0;
      if (d * kMap <= R - 4 * k) {
        ctx.beginPath();
        ctx.arc(cx + dx * kMap, cy + dy * kMap, 2.5 * k, 0, Math.PI * 2);
        ctx.fill();
      } else {
        var a = Math.atan2(dy, dx), rr = R - 5 * k;
        var sx = cx + Math.cos(a) * rr, sy = cy + Math.sin(a) * rr;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = COL.charge0;
        ctx.lineWidth = 1.5 * k;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a - 0.5) * 4 * k, sy + Math.sin(a - 0.5) * 4 * k);
        ctx.lineTo(sx + Math.cos(a) * 6 * k, sy + Math.sin(a) * 6 * k);
        ctx.lineTo(sx + Math.cos(a + 0.5) * 4 * k, sy + Math.sin(a + 0.5) * 4 * k);
        ctx.stroke();
      }
    }

    // Discovered stations as larger dots: home (id 0) blue, others green when
    // friendly / red when hostile rep; undiscovered stations are not shown (§build).
    (mm.stations || []).forEach(function (st) {
      if (!st.discovered) return;
      var sdx = st.x - ship.x, sdy = st.y - ship.y;
      var sd = Math.sqrt(sdx * sdx + sdy * sdy);
      var col = (st.home || st.id === 0) ? COL.charge0 : ((st.rep == null || st.rep >= 0) ? COL.fuel : COL.hull);
      var pxx, pyy;
      if (sd * kMap <= R - 4 * k) { pxx = cx + sdx * kMap; pyy = cy + sdy * kMap; }
      else { var sa = Math.atan2(sdy, sdx), rr2 = R - 5 * k; pxx = cx + Math.cos(sa) * rr2; pyy = cy + Math.sin(sa) * rr2; }
      ctx.beginPath();
      ctx.arc(pxx, pyy, 3.5 * k, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });

    // Ship: always dead-center.
    ctx.beginPath();
    ctx.arc(cx, cy, 2 * k, 0, Math.PI * 2);
    ctx.fillStyle = COL.ink;
    ctx.fill();

    // radar rim: soft teal glow ring + a crisp inner ring + a faint mid ring and
    // cardinal ticks for a "dish" read
    ctx.globalAlpha = 0.28;
    ctx.beginPath(); ctx.arc(cx, cy, R + 2 * k, 0, Math.PI * 2);
    ctx.strokeStyle = "#57d1c9"; ctx.lineWidth = 3 * k; ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(150,196,214,0.65)"; ctx.lineWidth = 1.2 * k; ctx.stroke();
    ctx.globalAlpha = 0.16; ctx.strokeStyle = "#8fb6c8"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.58, 0, Math.PI * 2); ctx.stroke();
    for (var ti = 0; ti < 4; ti++) {
      var ta = ti * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ta) * (R - 4 * k), cy + Math.sin(ta) * (R - 4 * k));
      ctx.lineTo(cx + Math.cos(ta) * R, cy + Math.sin(ta) * R);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (s.arena) return;   // no galaxy map there
    // MAP affordance: the whole dish is the galaxy-map button (see
    // gameButtons().map in game/ui.js), so it carries a small badge on the
    // lower-right rim instead of costing a separate button in the tool row.
    var bx = cx + R * 0.72, by = cy + R * 0.72, br = 11 * k;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(12,18,30,0.92)"; ctx.fill();
    ctx.strokeStyle = "rgba(143,208,255,0.75)"; ctx.lineWidth = 1.2 * k; ctx.stroke();
    ctx.fillStyle = "#8fd0ff";
    ctx.font = "bold " + Math.max(8, 10 * k) + "px monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("◈", bx, by + 0.5 * k);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }

  // Bounding box of the mini-map dish — doubles as the MAP button hit-box.
  function minimapRect() {
    var R = 44 * k, cx = W - 58 * k, cy = 118 * k;
    return { x: cx - R, y: cy - R, w: R * 2, h: R * 2 };
  }

  // Category badge: a filled colored disc with the 2-char category code in white.
  function drawBadge(item, cx, cy, rad) {
    var b = catBadge(item);
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = b.col;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold " + Math.max(6, Math.round(rad * 0.95)) + "px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.txt, cx, cy);
  }

  // One left-column skill button (V3 drawSkills port): dark rounded tile, rarity-colored
  // border (bright when active / dim when idle), a centered category badge, a type tag
  // top-left (LAS/CAN/MSL/HULL+/SHLD+/FUEL+), a status dot bottom-right (green when
  // firing), and a radial cooldown sweep that grows as the cooldown drains.
  function drawSkillButton(rect, entry) {
    var r = rect, item = entry.item, active = !!entry.active;
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    var rar = RARITY[item.tier] || COL.dim;

    rrect(ctx, r.x, r.y, r.w, r.h, 10 * k);
    ctx.fillStyle = active ? "#123028" : "#141d2b";
    ctx.fill();
    ctx.globalAlpha = active ? 1 : 0.55;
    ctx.strokeStyle = rar;
    ctx.lineWidth = active ? 2 * k : 1.5 * k;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;

    // centered category badge
    ctx.globalAlpha = active ? 1 : 0.85;
    drawBadge(item, cx, cy + 4 * k, r.w * 0.23);
    ctx.globalAlpha = 1;

    // radial cooldown sweep (active + cooling only)
    var total = entry.cooldownTotal || 0, rem = entry.cooldownRemaining || 0;
    if (active && total > 0 && rem > 0) {
      var frac = rem / total; frac = frac < 0 ? 0 : (frac > 1 ? 1 : frac);
      ctx.strokeStyle = rar;
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.arc(cx, cy + 1 * k, r.w * 0.40, -Math.PI / 2, -Math.PI / 2 + (1 - frac) * Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    // type tag, top-left
    ctx.fillStyle = active ? "#dffdf8" : "#8fa0b6";
    ctx.font = font(8, true);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(skillTag(item), r.x + 4 * k, r.y + 11 * k);

    // Charge pips (EMP / torpedo) bottom-left
    var maxCh = item.skill && item.skill.charges;
    if (maxCh != null) {
      var cur = item.charges != null ? item.charges : maxCh;
      for (var ci = 0; ci < maxCh; ci++) {
        ctx.beginPath();
        ctx.arc(r.x + 6 * k + ci * 6 * k, r.y + r.h - 6 * k, 2.2 * k, 0, Math.PI * 2);
        ctx.fillStyle = ci < cur ? "#ffd24a" : "#2a3544";
        ctx.fill();
      }
    }

    // status dot, bottom-right (green = active/firing, grey = idle)
    ctx.beginPath();
    ctx.arc(r.x + r.w - 7 * k, r.y + r.h - 7 * k, 3 * k, 0, Math.PI * 2);
    ctx.fillStyle = active ? COL.fuel : "#5a7590";
    ctx.fill();
  }

  function drawEmptySkillSlot(rect) {
    rrect(ctx, rect.x, rect.y, rect.w, rect.h, 8 * k);
    ctx.fillStyle = "rgba(20,29,43,0.55)";
    ctx.fill();
    ctx.strokeStyle = "#2a3544";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // 3×4 pad: draw only this hull's slots. Empty fitted cells keep the reserved
  // look; slots past the hull's rack are omitted (not drawn, not hittable).
  function drawSkillButtons(s) {
    _skillLayout = [];
    _skillPadRects = [];
    var list = s.skills || [];
    var n = skillSlotCount(s);
    var wN = (s && s.weaponSlots != null) ? (s.weaponSlots | 0) : Math.min(SKILL_COLS, n);
    if (wN < 0) wN = 0;
    if (wN > SKILL_COLS) wN = SKILL_COLS;
    var sN = (s && s.systemSlots != null) ? (s.systemSlots | 0) : Math.max(0, n - wN);
    if (sN > SKILL_SYSTEM_MAX) sN = SKILL_SYSTEM_MAX;
    _weaponSlots = wN || SKILL_COLS;
    _skillSlotN = wN + sN;
    var total = wN + sN;
    for (var i = 0; i < total; i++) {
      var rect = skillSlotRect(i);
      _skillPadRects.push(rect);
      var entry = list[i];
      if (entry && entry.item) {
        drawSkillButton(rect, entry);
        _skillLayout.push({ slot: i, rect: rect });
      } else {
        drawEmptySkillSlot(rect);
      }
    }
  }

  // Weapon-type indicator (top-right): L/C/M glyph, with ammo count for missiles.
  function drawWeaponIndicator(s) {
    var w = s.weapon;
    if (!w || !w.type) return;
    var r = weaponBadgeRect();
    rrect(ctx, r.x, r.y, r.w, r.h, 4 * k);
    ctx.fillStyle = COL.slot;
    ctx.fill();
    ctx.strokeStyle = COL.rElite;
    ctx.lineWidth = 1;
    ctx.stroke();
    var letter = WEAPON_LETTER[w.type] || "?";
    var label = letter + (w.type === "missile" && w.ammo != null ? String(w.ammo) : "");
    ctx.fillStyle = COL.ink;
    ctx.font = font(11, true);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, r.x + 6 * k, r.y + r.h / 2);
  }

  /* In-flight projectile renderer (spec §projectile): laser = thin cyan beam,
   * cannon = grey slug, missile = orange triangle. Takes an explicit ctx so the
   * game can draw projectiles into the world layer independent of the HUD. */
  function drawProjectile(c, proj) {
    c = c || ctx;
    if (!c || !proj) return;
    if (proj.type === "laser") {
      var from = proj.from || { x: proj.x, y: proj.y };
      var to = proj.to || { x: proj.tx, y: proj.ty };
      if (!from || !to || to.x == null) return;
      c.strokeStyle = COL.shield; // cyan beam
      c.lineWidth = Math.max(1, 1.5 * k);
      c.beginPath();
      c.moveTo(from.x, from.y);
      c.lineTo(to.x, to.y);
      c.stroke();
      c.lineWidth = 1;
    } else if (proj.type === "cannon") {
      c.fillStyle = "#c8d0da"; // grey slug
      c.beginPath();
      c.arc(proj.x || 0, proj.y || 0, Math.max(2, 3 * k), 0, Math.PI * 2);
      c.fill();
    } else if (proj.type === "missile") {
      // Orange triangle, rotated to its heading — computed without translate/rotate
      // so any minimal 2D context can draw it.
      var a = proj.angle != null ? proj.angle : 0;
      var ca = Math.cos(a), sa = Math.sin(a), sz = Math.max(3, 5 * k);
      var px = proj.x || 0, py = proj.y || 0;
      function pt(dx, dy) { return { x: px + dx * ca - dy * sa, y: py + dx * sa + dy * ca }; }
      var p1 = pt(sz, 0), p2 = pt(-sz * 0.7, sz * 0.6), p3 = pt(-sz * 0.7, -sz * 0.6);
      c.fillStyle = COL.charge1; // orange
      c.beginPath();
      c.moveTo(p1.x, p1.y);
      c.lineTo(p2.x, p2.y);
      c.lineTo(p3.x, p3.y);
      c.closePath();
      c.fill();
    }
  }

  // Warp-gate button (station row, next to FUEL) — visible near/at a station.
  function drawWarpButton(s) {
    if (!warpVisible(s)) return;
    var r = warpRect();
    rrect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fillStyle = "rgba(20,29,43,0.92)";
    ctx.fill();
    ctx.strokeStyle = COL.charge0;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = COL.ink;
    ctx.font = font(10, true);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("WARP", r.x + r.w / 2, r.y + r.h / 2);
  }

  // Subtle purple (or cloud-colored) screen-border tint while inside a nebula.
  function drawNebulaBorder(s) {
    if (!s.inNebula) return;
    var rgb = NEBULA_TINT[s.nebulaColor] || NEBULA_TINT.purple;
    ctx.strokeStyle = "rgba(" + rgb + ",0.15)";
    ctx.lineWidth = 12 * k;
    ctx.strokeRect(6 * k, 6 * k, W - 12 * k, H - 12 * k);
    ctx.lineWidth = 1;
  }

  // Proximity label for the nearest station: "UNKNOWN SIGNAL" while undiscovered,
  // its name once discovered, with a small chevron pointing toward it (angle in rad).
  function drawProximity(s) {
    var p = s.proximity;
    if (!p) return;
    var label = p.discovered ? (p.name || "STATION") : "UNKNOWN SIGNAL";
    var col = p.discovered ? COL.dim : COL.rUnique;
    var cx = W / 2, cy = 150 * k, a = p.angle || 0;
    // Direction pointer above the text.
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5 * k;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12 * k);
    ctx.lineTo(cx + Math.cos(a) * 9 * k, cy - 12 * k + Math.sin(a) * 9 * k);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = col;
    ctx.font = font(9, true);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, cx, cy);
  }

  // Reputation pip near the cargo indicator: green good, yellow neutral, red bad.
  function drawRepPip(s) {
    if (s.reputation == null) return;
    var rep = s.reputation;
    var col = rep > 0 ? COL.fuel : (rep < 0 ? COL.fuelLow : COL.rUnique);
    var pipx = W - 12 * k - 60 * k - 6 * k, pipy = 47 * k;
    ctx.beginPath();
    ctx.arc(pipx, pipy, 3 * k, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  }

  // forceHud toasts are rare. Keep them OFF the top vitals (shield/armor/fuel) —
  // mid-screen lower third, same band as combat telegraphs.
  function drawToasts(s) {
    var list = (s.toasts || []).filter(function (t) { return t.forceHud; });
    list.forEach(function (t, i) {
      var alpha = Math.max(0, 1 - (t.age || 0) / 3);
      if (alpha <= 0) return;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = t.col || COL.rUnique;
      ctx.font = font(11, true);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t.text, W / 2, H * 0.38 + i * 16 * k);
      ctx.globalAlpha = 1;
    });
  }

  function drawFlash(s) {
    var f = s.flash || {};
    // Hull hit: full-screen red wash; shield-only hit: thin cyan rim (spec §3.6).
    if (f.hull > 0) {
      ctx.fillStyle = "rgba(255,80,96," + (0.35 * Math.min(1, f.hull)).toFixed(3) + ")";
      ctx.fillRect(0, 0, W, H);
    }
    if (f.shield > 0) {
      ctx.strokeStyle = "rgba(74,210,255," + (0.6 * Math.min(1, f.shield)).toFixed(3) + ")";
      ctx.lineWidth = 6 * k;
      ctx.strokeRect(3 * k, 3 * k, W - 6 * k, H - 6 * k);
      ctx.lineWidth = 1;
    }
  }

  function drawGameOver() {
    ctx.fillStyle = "rgba(5,7,13,0.8)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = COL.hull;
    ctx.font = font(24, true);
    ctx.fillText("HULL BREACH", W / 2, H / 2 - 14 * k);
    ctx.fillStyle = COL.dim;
    ctx.font = font(11, false);
    ctx.fillText("press R to restart", W / 2, H / 2 + 14 * k);
  }

  function drawBuffStrip(s) {
    var buffs = s.buffs;
    if (!buffs) return;
    var chips = [];
    if (buffs.burn && buffs.burn.t > 0) chips.push({ t: "BURN", c: "#ff9a3c" });
    if (buffs.evade && buffs.evade.t > 0) chips.push({ t: "EVADE", c: "#7fdfff" });
    if (buffs.hardener && buffs.hardener.t > 0) chips.push({ t: "HARD", c: "#4ad2ff" });
    if (buffs.overload && buffs.overload.t > 0) chips.push({ t: "OVLD", c: "#ff6b6b" });
    if (buffs.painter && buffs.painter.t > 0) chips.push({ t: "PAINT", c: "#ffd24a" });
    if (s.brownout) chips.push({ t: "BROWNOUT", c: "#ff9a3c" });
    if (!chips.length) return;
    var bc = bottomCluster();
    var x = bc.x, y = bc.gridY - 16 * k, h = 12 * k;
    ctx.font = font(8, true);
    ctx.textBaseline = "middle";
    for (var i = 0; i < chips.length; i++) {
      var label = chips[i].t;
      var tw = ctx.measureText(label).width + 10 * k;
      rrect(ctx, x, y, tw, h, 3 * k);
      ctx.fillStyle = "rgba(12,18,30,0.88)";
      ctx.fill();
      ctx.strokeStyle = chips[i].c;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = chips[i].c;
      ctx.textAlign = "left";
      ctx.fillText(label, x + 5 * k, y + h / 2 + 0.5 * k);
      x += tw + 4 * k;
    }
  }

  function drawHUD(state) {
    if (!ctx) return; // headless / not initialized — draw is a no-op
    var s = state || {};
    drawTopStrip(s);
    drawRepPip(s);
    drawMinimap(s);
    drawWeaponIndicator(s);
    drawProximity(s);
    drawWarpButton(s);
    drawSkillButtons(s);
    drawBuffStrip(s);
    drawToasts(s);
    drawNebulaBorder(s);
    drawFlash(s);
    if (s.gameOver) drawGameOver();
  }

  function getState() { return { W: W, H: H, k: k, bound: !!ctx }; }

  /* ── selfTest ────────────────────────────────────────────────────────────── */

  function makeStubCtx(ops) {
    var names = ["save", "restore", "beginPath", "closePath", "moveTo", "lineTo",
      "arc", "arcTo", "rect", "fill", "stroke", "fillRect", "strokeRect",
      "clearRect", "fillText", "strokeText", "clip"];
    var c = {};
    names.forEach(function (n) {
      c[n] = function () { ops.push([n, Array.prototype.slice.call(arguments)]); };
    });
    // richer 2D-context methods the HUD uses (gradients / text metrics / dashes):
    // return inert stand-ins so drawHUD renders headless without a real canvas.
    c.createLinearGradient = function () { ops.push(["createLinearGradient", []]); return { addColorStop: function () {} }; };
    c.createRadialGradient = function () { ops.push(["createRadialGradient", []]); return { addColorStop: function () {} }; };
    c.measureText = function (txt) { return { width: String(txt == null ? "" : txt).length * 6 }; };
    c.setLineDash = function () {};
    return c;
  }

  function selfTest() {
    var fails = [];
    function check(cond, msg) { if (!cond) fails.push("FAIL: " + msg); }

    var savedCanvas = canvas, savedCtx = ctx, savedW = W, savedH = H, savedK = k, savedCb = onSkillActivateCb;
    try {
      var ops = [];
      var stubCanvas = { width: 390, height: 700 };
      initHUD(stubCanvas, makeStubCtx(ops));
      check(k === 1, "k should be 1 at 390x700, got " + k);

      var state = {
        hp: { shield: 50, shieldMax: 100, armor: 60, armorMax: 80, hull: 10, hullMax: 60 },
        fuel: 30, fuelMax: 100, cargo: 5, cargoMax: 12, credits: 1234, dist: 250,
        thrustMode: "wasd",
        slots: [
          { item: { cat: "mining", tier: "rare" }, active: true },
          { item: { cat: "shield", tier: "elite" } },
          null, null
        ],
        minimap: {
          ship: { x: 0, y: 0 },
          station: { x: 5000, y: 0 },              // off-range → rim chevron path
          planets: [{ x: 100, y: 100, r: 40, mid: "#886644" }],
          rocks: [{ x: -200, y: 50, color: "#aa8855" }],
          range: 900
        },
        toasts: [{ text: "+1 Shield Booster", age: 0.5, forceHud: true }],
        flash: { hull: 0.5, shield: 0.3 },
        t: 1.25
      };
      drawHUD(state);

      var texts = ops.filter(function (o) { return o[0] === "fillText"; })
                     .map(function (o) { return String(o[1][0]); });
      // Vertical gauges: tag above the bar, current value below it (the bar
      // itself carries the fraction, so cur/max is no longer printed).
      ["SHD", "ARM", "HULL", "FUEL", "50", "60", "10", "30", "1234cr",
       "base 250m", "+1 Shield Booster"
      ].forEach(function (want) {
        check(texts.indexOf(want) !== -1, "expected HUD text '" + want + "' not drawn");
      });
      check(ops.some(function (o) { return o[0] === "arc"; }), "minimap arcs not drawn");
      check(ops.some(function (o) { return o[0] === "clip"; }), "minimap should clip its contents");

      // Game-over overlay.
      ops.length = 0;
      drawHUD({ gameOver: true });
      var goTexts = ops.filter(function (o) { return o[0] === "fillText"; })
                       .map(function (o) { return String(o[1][0]); });
      check(goTexts.indexOf("HULL BREACH") !== -1, "game-over text missing");

      // Charge color ramp endpoints + midpoints are valid hex (spec §3.3).
      check(chargeColor(0) === COL.charge0, "chargeColor(0) should be " + COL.charge0 + ", got " + chargeColor(0));
      check(chargeColor(0.5) === COL.charge1, "chargeColor(0.5) should be " + COL.charge1);
      check(chargeColor(1) === COL.charge2, "chargeColor(1) should be " + COL.charge2);
      check(/^#[0-9a-f]{6}$/.test(chargeColor(0.25)), "chargeColor(0.25) not a hex color: " + chargeColor(0.25));
      check(chargeColor(-1) === COL.charge0 && chargeColor(2) === COL.charge2, "chargeColor should clamp t");

      // Resize doubles k; layout rects scale with it.
      resizeHUD({ width: 780, height: 1400 });
      check(k === 2, "k should be 2 at 780x1400, got " + k);

      // ── skill buttons, weapon indicator, projectiles ──────────────────────────
      var activated = [];
      initHUD(stubCanvas, makeStubCtx(ops), { onSkillActivate: function (i) { activated.push(i); } });
      check(k === 1, "re-init should reset k to 1");
      ops.length = 0;
      var skState = {
        hp: { shield: 50, shieldMax: 100, armor: 60, armorMax: 80, hull: 40, hullMax: 60 },
        fuel: 80, fuelMax: 100, cargo: 2, cargoMax: 10, credits: 10, dist: 0, thrustMode: "vector",
        skills: [
          { item: { cat: "shield", tier: "rare" }, active: true, cooldownRemaining: 1500, cooldownTotal: 3000 },
          { item: { cat: "fuel", tier: "normal" }, active: false, cooldownRemaining: 0, cooldownTotal: 8000 }
        ],
        skillSlots: 8,
        weapon: { type: "missile", ammo: 20 },
        minimap: { ship: { x: 0, y: 0 }, range: 900 },
        t: 0.5
      };
      drawHUD(skState); // cooldown arc + skill tiles + weapon badge — must not throw
      check(ops.some(function (o) { return o[0] === "arc"; }), "skill cooldown arc should render an arc");
      var skTexts = ops.filter(function (o) { return o[0] === "fillText"; }).map(function (o) { return String(o[1][0]); });
      check(skTexts.indexOf("M20") !== -1, "weapon indicator should show missile 'M20'");
      check(skTexts.indexOf("SH") !== -1, "active skill glyph SH should draw");

      // 2×4 pad: slot 1 is same row as 0; slot 4 is the cell below 0.
      var sb0 = skillSlotRect(0), sb1 = skillSlotRect(1), sb4 = skillSlotRect(4);
      check(hitSkillButton(sb0.x + sb0.w / 2, sb0.y + sb0.h / 2) === 0, "skill button 0 center should hit fit-slot 0");
      check(hitSkillButton(sb1.x + sb1.w / 2, sb1.y + sb1.h / 2) === 1, "skill button 1 center should hit fit-slot 1");
      check(Math.abs(sb0.y - sb1.y) < 0.5, "slots 0 and 1 should share a row");
      check(sb1.x > sb0.x, "slot 1 should sit to the right of slot 0");
      check(sb4.y > sb0.y && Math.abs(sb4.x - sb0.x) < 0.5, "slot 4 should sit under slot 0");
      check(hitSkillButton(5, 5) === -1, "top-left corner should miss skill buttons");
      var bc = bottomCluster();
      check(Math.abs(bc.survey.y - bc.scan.y) < 0.5, "SURVEY and SCAN should share a baseline");
      check(Math.abs(bc.survey.w - bc.scan.w) < 0.5, "SURVEY and SCAN should be equal width");
      check(bc.scan.x > bc.survey.x, "SCAN should sit to the right of SURVEY");
      check(bc.skillRow.y + bc.skillRow.h <= bc.survey.y + 0.5, "2×4 pad should sit above SURVEY/SCAN");
      check(bc.quest.y + bc.quest.h <= bc.skillRow.y + 0.5, "quest box should sit above the 2×4 pad");

      // skillTap fires the onSkillActivate callback with the tapped fit-slot index.
      skillTap(sb1.x + sb1.w / 2, sb1.y + sb1.h / 2);
      check(activated.length === 1 && activated[0] === 1, "skillTap should fire onSkillActivate(1), got " + JSON.stringify(activated));

      // Hulls with fewer than 8 slots omit the extra cells.
      ops.length = 0;
      var threeSlot = {
        hp: skState.hp, fuel: 80, fuelMax: 100, credits: 10, dist: 0,
        skills: [
          { item: { cat: "shield", tier: "rare" }, active: true, cooldownRemaining: 0, cooldownTotal: 3000 },
          { item: null },
          { item: null }
        ],
        skillSlots: 3,
        minimap: { ship: { x: 0, y: 0 }, range: 900 }, t: 0.5
      };
      drawHUD(threeSlot);
      var t0 = skillSlotRect(0), t2 = skillSlotRect(2), t4 = skillSlotRect(4);
      check(hitSkillButton(t0.x + t0.w / 2, t0.y + t0.h / 2) === 0, "3-slot hull: filled slot 0 still hits");
      check(hitSkillPad(t2.x + t2.w / 2, t2.y + t2.h / 2) === true, "3-slot hull: empty fitted slot 2 is on the pad");
      check(hitSkillPad(t4.x + t4.w / 2, t4.y + t4.h / 2) === false, "3-slot hull: slot 4 is not drawn");
      check(hitSkillButton(t4.x + t4.w / 2, t4.y + t4.h / 2) === -1, "3-slot hull: slot 4 is not activatable");

      // drawProjectile renders all three shot types without throwing.
      var pOps = [];
      drawProjectile(makeStubCtx(pOps), { type: "laser", from: { x: 0, y: 0 }, to: { x: 50, y: 50 } });
      drawProjectile(makeStubCtx(pOps), { type: "cannon", x: 20, y: 20 });
      drawProjectile(makeStubCtx(pOps), { type: "missile", x: 30, y: 30, angle: 1.2 });
      check(pOps.some(function (o) { return o[0] === "stroke"; }), "laser projectile should stroke a beam");
      check(pOps.filter(function (o) { return o[0] === "fill"; }).length >= 2, "cannon + missile projectiles should fill");

      // ── world / station HUD additions: warp button, nebula tint, proximity, rep, map ──
      resizeHUD(stubCanvas);                 // back to k=1
      ops.length = 0;
      var worldState = {
        hp: { shield: 50, shieldMax: 100, armor: 60, armorMax: 80, hull: 40, hullMax: 60 },
        fuel: 80, fuelMax: 100, cargo: 2, cargoMax: 12, credits: 500, dist: 90, thrustMode: "vector",
        docked: false, stationDist: 120,      // within 200 → warp button shows
        inNebula: true, nebulaColor: "purple",
        proximity: { name: "Outpost Kira", discovered: false, angle: 0.6 },
        reputation: 0,
        minimap: {
          ship: { x: 0, y: 0 }, range: 900,
          stations: [
            { x: 0, y: 0, id: 0, discovered: true, home: true, rep: 0 },
            { x: 300, y: 100, id: 1, discovered: true, rep: 5 },
            { x: -200, y: 50, id: 2, discovered: true, rep: -3 },
            { x: 9000, y: 0, id: 3, discovered: true, rep: 0 },  // off-range → clamped to rim
            { x: 400, y: 400, id: 4, discovered: false, rep: 0 } // hidden → skipped
          ]
        },
        t: 0.5
      };
      drawHUD(worldState);
      var wTexts = ops.filter(function (o) { return o[0] === "fillText"; }).map(function (o) { return String(o[1][0]); });
      check(wTexts.indexOf("WARP") !== -1, "warp button should show within 200 units of a station");
      check(wTexts.indexOf("UNKNOWN SIGNAL") !== -1, "undiscovered proximity should read UNKNOWN SIGNAL");
      check(ops.some(function (o) { return o[0] === "strokeRect" && Math.round(o[1][2]) === 378; }), "nebula border tint strokeRect expected");
      // hitWarpButton at button center (k=1): warpRect x=164,y=96,w=68,h=26 → center (198,109).
      check(hitWarpButton(198, 109) === true, "hitWarpButton should hit the warp button center");
      check(hitWarpButton(300, 300) === false, "hitWarpButton should miss away from the button");

      // Discovered proximity shows the station name; friendly rep pip must not throw.
      ops.length = 0;
      worldState.proximity = { name: "Depot Vance", discovered: true, angle: 0 };
      worldState.reputation = 5;
      drawHUD(worldState);
      var wTexts2 = ops.filter(function (o) { return o[0] === "fillText"; }).map(function (o) { return String(o[1][0]); });
      check(wTexts2.indexOf("Depot Vance") !== -1, "discovered proximity should show the station name");

      // Warp button hides when far from any station and not docked.
      ops.length = 0;
      worldState.docked = false; worldState.stationDist = 900;
      drawHUD(worldState);
      var wTexts3 = ops.filter(function (o) { return o[0] === "fillText"; }).map(function (o) { return String(o[1][0]); });
      check(wTexts3.indexOf("WARP") === -1, "warp button should hide when far from any station");

      // Empty state and unbound ctx must not throw.
      resizeHUD(stubCanvas);
      drawHUD({});
      ctx = null;
      drawHUD(state); // no-op, must not throw
      drawProjectile(null, { type: "laser", from: { x: 0, y: 0 }, to: { x: 1, y: 1 } }); // no ctx → no-op
    } catch (e) {
      fails.push("FAIL: selfTest threw: " + (e && e.message));
    } finally {
      canvas = savedCanvas; ctx = savedCtx; W = savedW; H = savedH; k = savedK; onSkillActivateCb = savedCb;
    }
    return fails;
  }

  /* ── export ──────────────────────────────────────────────────────────────── */

  var Api = {
    initHUD: initHUD,
    drawHUD: drawHUD,
    resizeHUD: resizeHUD,
    chargeColor: chargeColor,
    hitSkillButton: hitSkillButton,
    hitWarpButton: hitWarpButton,
    skillSlotRect: skillSlotRect,
    skillRowRect: skillRowRect,
    bottomCluster: bottomCluster,
    skillTap: skillTap,
    hitSkillPad: hitSkillPad,
    vitalsRect: vitalsRect,
    minimapRect: minimapRect,
    drawProjectile: drawProjectile,
    COL: COL,
    getState: getState,
    selfTest: selfTest
  };

  root.ForgeHUD = Api;
  if (typeof module !== "undefined" && module.exports) module.exports = Api;
})(typeof globalThis !== "undefined" ? globalThis : this);
