// buildings.js: what a player can put up on claimed land: prices, power, yields, limits. Data only; a new thing is a new row.
// The rules are in game/land_build.js, the plan in backlog/v1.1.0-world-builder.md; tools/world_sim tries the numbers.
//   draw: power, by what the thing costs the phone; 0: none, and then small: counts against LAND.small, or a limit of its own
//   gold, wood, stone, ore, crystal: the price · staff: settlers who work there · homes: settlers who live there · most: so many in one area · luxury: bought for its looks, may earn little
// What can be built today also has
//   tab: where the build screen lists it · piece: its model in game/land_pieces.js · and what it does:
//   digs: beds, so many each way · waters: beds, so many tiles each way · gathers: brings the ripe crop of so many beds, up to `reach` tiles away, to a store
//   stores: keeps what is gathered · herd: animals that live there · grows: nights until it is a tree · about: said when the hero looks at it
const BUILDINGS = {
  TABS: { farm: 'Farm', homes: 'Homes', trade: 'Trade', luxury: 'Luxury', power: 'Power' },
  THINGS: {
    sprinkler:  { name: 'Sprinkler, 8 beds',          draw: 1,  gold: 300,   ore: 6,    crystal: 3, tab: 'farm', piece: 'sprinkler', waters: 1 },
    beds:       { name: 'Beds, 3 by 3',               draw: 0,  tab: 'farm', digs: 3, most: 336 },   // 336: seven fields, more than 60 power can gather
    irrigation: { name: 'Irrigation, 48 beds',        draw: 4,  gold: 1500,  wood: 20,  stone: 10 },
    collector:  { name: 'Collector, 48 beds',         draw: 4,  gold: 2500,  wood: 15,  stone: 20, tab: 'farm', piece: 'collector', gathers: 48, reach: 6 },
    barn:       { name: 'Barn, 4 animals with it',    draw: 10, gold: 6000,  wood: 60,  stone: 20, tab: 'farm', piece: 'barn', stores: 1, herd: 4, most: 3 },
    fence:      { name: 'Fence',                      draw: 0,  gold: 5,     wood: 1,   tab: 'farm', piece: 'fence', small: 1 },
    seedling:   { name: 'Seedling',                   draw: 0,  gold: 20,    tab: 'farm', piece: 'seedling', small: 1, grows: 4 },
    cottage:    { name: 'Cottage',                    draw: 3,  gold: 2000,  wood: 30,  stone: 15, homes: 2, tab: 'homes', piece: 'house_1', about: 'Swept, aired and empty. Settlers will move in once there is work for them here.' },
    lamp:       { name: 'Lamp',                       draw: 0,  gold: 60,    wood: 2,   tab: 'homes', piece: 'lamp', small: 1 },
    bench:      { name: 'Bench',                      draw: 0,  gold: 40,    wood: 3,   tab: 'homes', piece: 'bench', small: 1 },
    flowers:    { name: 'Flowers',                    draw: 0,  gold: 15,    tab: 'homes', piece: 'wild', small: 1 },
    shop:       { name: 'Shop with a kitchen',        draw: 6,  gold: 6000,  wood: 40,  stone: 30, staff: 2 },
    workshop:   { name: 'Workshop',                   draw: 6,  gold: 4000,  wood: 40,  stone: 40, staff: 2 },
    townhouse:  { name: 'Town house, 3 floors',       draw: 9,  gold: 9000,  wood: 60,  stone: 80, homes: 6 },
    market:     { name: 'Market hall',                draw: 12, gold: 15000, wood: 80,  stone: 100, staff: 4 },
    inn:        { name: 'Inn',                        draw: 12, gold: 14000, wood: 100, stone: 80, staff: 3 },
    villa:      { name: 'Villa, gardens, fountain',   draw: 18, gold: 60000, wood: 100, stone: 160, luxury: 1 },
    landmark:   { name: 'Landmark',                   draw: 30, gold: 120000, wood: 150, stone: 400, most: 1, luxury: 1 },
  },
  LAND: {
    explored: 0.75,                                     // how much of an area must be seen before its deed is sold
    sites: 3, power: 20,                                // stations in an area, power of each
    station: n => ({ gold: 2500 + 1500 * n, wood: 20, stone: 20 }),   // the n-th in its area, from 0
    deed: n => ({ gold: Math.round(10 * 1.22 ** n) * 500 }),   // when n areas are owned already
    back: { gold: 0.5, wood: 1, stone: 1, ore: 1, crystal: 1 },   // tearing down
    small: 80,                                          // small things in an area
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
  },
};
if (typeof module !== 'undefined' && module.exports) module.exports = BUILDINGS;
