// build_screen.js — how the build screen of claimed land looks: the power there is, what can be built, and the land with the thing in hand
// laid over it. It only draws; overworld.js holds what is chosen, says what a tap does and owns the buttons.
//
//   panel(g, m, kit)   the bars above and the panel below; returns { list, panel, scroll }: where the list is, what the panel covers, how far the list could go
//     m     W, H, title, gold, power { have, used }, stations [built, all], tabs [[id, name, run]], tab, scroll,
//           rows [{ name, draw, cost [[text, enough], ...], the gold first, short: of power, on, run }], say, bad, keys [[text, run, colour]]
//     kit   pill, button (a drawn target that takes taps), target (one that is not drawn) and wrap, as the rest of the hud has them
//   land(g, m)         over the land, in its picture: grid, a Path2D · tiles, one too · ok · edge: a chosen thing's tiles · name, at { x, y }, size
const BuildScreen = (() => {
  'use strict';
  const ROW = 44, GOLD = '#ffd98a', PALE = '#f0eadb', DIM = '#9aa7b8', RED = '#ff8a6a', GREEN = '#9fd36a', FONT = 'px sans-serif';
  function put(g, text, x, y, col, px, align = 'left') { g.font = px + FONT; g.textAlign = align; g.fillStyle = col; g.fillText(text, x, y); }
  function panel(g, m, kit) {
    const { W, H } = m, bx = 8, bw = W - 16, x0 = bx + 12, x1 = bx + bw - 12, lines = (g.font = 13 + FONT, kit.wrap(g, m.say, bw - 24).slice(0, 2)), show = Math.min(m.rows.length, H < 500 ? 1.5 : 3) * ROW, high = 12 + 44 + 6 + show + 46 + 52, by = H - 8 - high;
    // above: where one is, and the power as a bar
    kit.pill(g, 12, 12, Math.min(W - 188, 190), 28, m.title, GOLD, 'left');
    g.fillStyle = 'rgba(16,20,28,0.78)'; g.beginPath(); g.roundRect(12, 46, W - 24, 30, 12); g.fill(); const { have, used } = m.power, note = used + ' / ' + have, more = 'stations ' + m.stations.join('/'); put(g, '⚡', 22, 66, GOLD, 'bold 14');
    put(g, more, W - 24, 66, DIM, 12, 'right'); const mw = g.measureText(more).width; put(g, note, W - 36 - mw, 66, used > have ? RED : PALE, 'bold 13', 'right'); const gx = 42, gw = W - 36 - mw - g.measureText(note).width - 12 - gx;
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.roundRect(gx, 55, gw, 12, 6); g.fill(); if (used) { g.fillStyle = used === have ? '#ffb45e' : GREEN; g.beginPath(); g.roundRect(gx, 55, Math.max(12, gw * Math.min(1, used / have)), 12, 6); g.fill(); }
    // below: the kinds of things, what each costs, what is wrong, and what to do
    g.fillStyle = 'rgba(14,18,26,0.94)'; g.beginPath(); g.roundRect(bx, by, bw, high, 14); g.fill(); g.strokeStyle = 'rgba(255,220,150,0.35)'; g.lineWidth = 1.5; g.stroke();
    let y = by + 8; const tw = (bw - 24) / Math.max(m.tabs.length, 4); m.tabs.forEach(([id, name, run], i) => kit.button(g, { x: x0 + i * tw, y, w: tw - 6, h: 44, run }, name, m.tab === id ? GOLD : DIM)); y += 50;
    const list = { x: bx, y, w: bw, h: show }, roof = m.rows.length * ROW - show, scroll = Math.max(0, Math.min(roof, m.scroll)); g.save(); g.beginPath(); g.rect(bx, y, bw, show); g.clip();
    m.rows.forEach((r, i) => {
      const v = y + i * ROW - scroll, t0 = Math.max(y, v), t1 = Math.min(y + show, v + ROW); if (t1 <= t0) return; kit.target({ x: bx, y: t0, w: bw, h: t1 - t0, run: r.run }); if (r.on) { g.fillStyle = 'rgba(255,217,138,0.14)'; g.beginPath(); g.roundRect(bx + 4, v + 2, bw - 8, ROW - 4, 9); g.fill(); }
      put(g, r.name, x0, v + 27, r.on ? GOLD : PALE, 'bold 13'); if (r.draw) put(g, (r.draw > 0 ? '⚡ ' : '⚡ +') + Math.abs(r.draw), x0 + 96, v + 27, r.short ? RED : r.draw < 0 ? GREEN : PALE, 'bold 13');
      let x = x0 + 208; r.cost.forEach(([text, enough], k) => { put(g, text, k ? x : x0 + 196, v + 27, enough ? k ? DIM : PALE : RED, k ? 12 : 13, k ? 'left' : 'right'); if (k) x += g.measureText(text).width + 10; });
    });
    g.restore(); if (roof > 0) { g.fillStyle = 'rgba(255,217,138,0.5)'; g.beginPath(); g.roundRect(bx + bw - 6, y + scroll / (show + roof) * show, 3, show * show / (show + roof), 2); g.fill(); }
    y += show + 6; lines.forEach((l, i) => put(g, l, x0, y + 14 + i * 17, m.bad ? '#ffb45e' : PALE, 13)); y += 40; const kw = (bw - 24 + 6) / m.keys.length; m.keys.forEach(([text, run, col], i) => kit.button(g, { x: x0 + i * kw, y, w: kw - 6, h: 44, run }, text, col));
    return { list, panel: { x: bx, y: by, w: bw, h: high }, scroll };
  }
  function land(g, m) {
    g.strokeStyle = 'rgba(255,246,214,0.22)'; g.lineWidth = 1.2; g.stroke(m.grid); if (m.edge) { g.fillStyle = 'rgba(255,217,138,0.28)'; g.fill(m.edge); g.strokeStyle = GOLD; g.lineWidth = 3; g.stroke(m.edge); } if (!m.tiles) return;
    const [r, l] = m.ok ? ['120,220,110', '#b6f09a'] : ['255,86,60', '#ffb09a']; g.fillStyle = 'rgba(' + r + ',0.34)'; g.fill(m.tiles); if (m.picture) { g.globalAlpha = 0.72; m.picture(g); g.globalAlpha = 1; } g.setLineDash([9, 6]); g.strokeStyle = l; g.lineWidth = 2.5; g.stroke(m.tiles); g.setLineDash([]);
    g.font = 'bold ' + 14 * m.size + FONT; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 4 * m.size; g.strokeStyle = 'rgba(10,14,20,0.85)'; g.strokeText(m.name, m.at.x, m.at.y); g.fillStyle = l; g.fillText(m.name, m.at.x, m.at.y);
  }
  return { panel, land };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = BuildScreen;
