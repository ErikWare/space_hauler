// What the game does not have yet (backlog/v1.1.0-world-builder.md): prices, draws and yields of the world builder, tried by run.js.
// SH-112 and SH-114 take these rows over into src/content/ and delete them here; run.js then reads them from the game like everything else.
//   draw: power · gold, wood, stone: the price · staff: settlers who work there · homes: settlers who live there · most: so many in one area · luxury: bought for its looks, may earn little
const THINGS = {
  sprinkler:  { name: 'Sprinkler, 8 beds',          draw: 1 },   // price: today's, from the game
  irrigation: { name: 'Irrigation, 48 beds',        draw: 4,  gold: 1500,  wood: 20,  stone: 10 },
  collector:  { name: 'Collector, 48 beds',         draw: 4,  gold: 2500,  wood: 15,  stone: 20 },
  barn:       { name: 'Barn, 4 animals with it',    draw: 10, gold: 6000,  wood: 60,  stone: 20 },
  cottage:    { name: 'Cottage',                    draw: 3,  gold: 2000,  wood: 30,  stone: 15, homes: 2 },
  shop:       { name: 'Shop with a kitchen',        draw: 6,  gold: 6000,  wood: 40,  stone: 30, staff: 2 },
  workshop:   { name: 'Workshop',                   draw: 6,  gold: 4000,  wood: 40,  stone: 40, staff: 2 },
  townhouse:  { name: 'Town house, 3 floors',       draw: 9,  gold: 9000,  wood: 60,  stone: 80, homes: 6 },
  market:     { name: 'Market hall',                draw: 12, gold: 15000, wood: 80,  stone: 100, staff: 4 },
  inn:        { name: 'Inn',                        draw: 12, gold: 14000, wood: 100, stone: 80, staff: 3 },
  villa:      { name: 'Villa, gardens, fountain',   draw: 18, gold: 60000, wood: 100, stone: 160, luxury: 1 },
  landmark:   { name: 'Landmark',                   draw: 30, gold: 120000, wood: 150, stone: 400, most: 1, luxury: 1 },
};
const LAND = {
  sites: 3, power: 20,                                // stations in an area, power of each
  station: n => ({ gold: 2500 + 1500 * n, wood: 20, stone: 20 }),   // the n-th in its area, from 0
  deed: n => ({ gold: Math.round(10 * 1.22 ** n) * 500 }),   // when n areas are owned already
  back: { gold: 0.5, wood: 1, stone: 1 },             // tearing down
  store: 3,                                           // days of work an area keeps
  workDay: 20,                                        // minutes of play in a day of work, on the ground or in flight; sleeping does not move it
  field: 48,                                          // beds; a machine gives the crop's own number, without the extra for care by hand
  dung: 3,                                            // fields a barn dungs: one crop more from every bed
  cooks: 2,                                           // fields whose crop a shop turns into dishes, at the recipe's gain
  sells: 3,                                           // fields whose crop a market sells at the price of another world
  makes: { wood: 16, stone: 8 },                      // a workshop's grove and quarry, a day
  rent: 20,                                           // a settler, a day
  guests: { inn: 10, pay: 90, wild: 4, work: 2, villa: 8, landmark: 20 },   // an inn's beds, what a guest leaves; who comes a day: anyway, for each shop, workshop or market, for a villa, for a landmark
  home: 4,                                            // power the old station at home has left for new things
  areas: 24,                                          // wild areas that can be claimed, all six worlds together
};
module.exports = { THINGS, LAND };
