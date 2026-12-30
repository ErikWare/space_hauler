/*=== HARNESS:CONTENT:STATIONS ===============================================*/
// The stations of the game, one row each, in id order. A row's id is its position and is written into saves: never renumber.
// A new row goes at the end and needs a territory (game/regions.js), a model and a fixer
// (a row of content/residents.js with its id as station). It also moves the ore fields and
// outposts of every running game, since the world is laid out around the stations (tests/check_saves.js shows it). Data only.
//   faction   whose station it is: founder, lamps, store, territory (game/regions.js); not who holds the territory now
//   place     { planet }: beside that planet of CONFIG.solarPlanets; { territory, angleDeg, dist }: alone in deep space, seen from the sun
//   model     its own model in game/station_rig.js, for good: a new owner changes its lamps only
const STATION_TABLE = [
  { id: 0, name: "Homeport Mira",       faction: "krag", place: { planet: "Mira" },      model: "station_krag" },
  { id: 1, name: "Vesper Station",      faction: "vex",  place: { planet: "Vesper" },    model: "station_vex_vesper" },
  { id: 2, name: "Cinder Station",      faction: "vex",  place: { planet: "Cinder" },    model: "station_vex_cinder" },
  { id: 3, name: "Arix Station",        faction: "vex",  place: { planet: "Arix" },      model: "station_vex_arix" },
  { id: 4, name: "Dusk Station",        faction: "krag", place: { planet: "Dusk" },      model: "station_krag_dusk" },
  { id: 5, name: "Sorn Station",        faction: "krag", place: { planet: "Sorn" },      model: "station_krag_sorn" },
  { id: 6, name: "Halveth Station",     faction: "nox",  place: { planet: "Halveth" },   model: "station_nox_halveth" },
  { id: 7, name: "Nox Prime Station",   faction: "nox",  place: { planet: "Nox Prime" }, model: "station_nox_prime" },
  { id: 8, name: "Wrecker's Anchorage", faction: "krag", place: { territory: "Ashfield",   angleDeg: 125, dist: 38000 }, model: "station_krag_wreck" },
  { id: 9, name: "Shrine Terminus",     faction: "nox",  place: { territory: "Pale March", angleDeg: 205, dist: 60000 }, model: "station_nox_shrine" },
];
