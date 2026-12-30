/*=== HARNESS:CONTENT:STATIONS ===============================================*/
// The stations of the game, one row each, in id order. A row's id is its position and is written into saves: never renumber.
// A new row goes at the end and needs a territory (game/regions.js), a model and a fixer. It also moves the ore fields and
// outposts of every running game, since the world is laid out around the stations (tests/check_saves.js shows it). Data only.
//   faction   whose station it is: founder, lamps, store, territory (game/regions.js); not who holds the territory now
//   place     { planet }: beside that planet of CONFIG.solarPlanets; { territory, angleDeg, dist }: alone in deep space, seen from the sun
//   model     its own model in game/station_rig.js; drawn from SH-41 stage 2 on, until then see GAME.stationSkin
//   fixer     key of the person who gives its ten jobs (game/station_merc.js)
const STATION_TABLE = [
  { id: 0, name: "Homeport Mira",       faction: "krag", place: { planet: "Mira" },      model: "station_krag",        fixer: "fixer_brek" },
  { id: 1, name: "Vesper Station",      faction: "vex",  place: { planet: "Vesper" },    model: "station_vex_vesper",  fixer: "fixer_june" },
  { id: 2, name: "Cinder Station",      faction: "vex",  place: { planet: "Cinder" },    model: "station_vex_cinder",  fixer: "fixer_sol" },
  { id: 3, name: "Arix Station",        faction: "vex",  place: { planet: "Arix" },      model: "station_vex_arix",    fixer: "fixer_kith" },
  { id: 4, name: "Dusk Station",        faction: "krag", place: { planet: "Dusk" },      model: "station_krag_dusk",   fixer: "fixer_yara" },
  { id: 5, name: "Sorn Station",        faction: "krag", place: { planet: "Sorn" },      model: "station_krag_sorn",   fixer: "fixer_toll" },
  { id: 6, name: "Halveth Station",     faction: "nox",  place: { planet: "Halveth" },   model: "station_nox_halveth", fixer: "fixer_niv" },
  { id: 7, name: "Nox Prime Station",   faction: "nox",  place: { planet: "Nox Prime" }, model: "station_nox_prime",   fixer: "fixer_qen" },
  { id: 8, name: "Wrecker's Anchorage", faction: "krag", place: { territory: "Ashfield",   angleDeg: 125, dist: 38000 }, model: "station_krag_wreck", fixer: "fixer_gash" },
  { id: 9, name: "Shrine Terminus",     faction: "nox",  place: { territory: "Pale March", angleDeg: 205, dist: 60000 }, model: "station_nox_shrine", fixer: "fixer_sil" },
];
