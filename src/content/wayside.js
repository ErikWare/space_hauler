// wayside.js: the buildings met by chance along road and wilds, one row each. Data only: game/land_wilds.js says which stands where on a day,
// game/overworld.js lets one meet and do. Its model is the piece way_<id> of game/land_pieces.js.
//   name       over its door
//   room       the row of content/interiors.js one walks into; without one everything happens before it
//   who        whoever is there: { name, look (CharRig.LOOKS), keeper: 1 behind a counter }; without `who` it is `thing`, and says so itself
//   does       what one does there, as its plate says it: of the building, or of the pieces of its room by their act
//   act        the piece of the room that starts it, where nobody is there to ask
//   looks      { act: [name, text] }: other pieces of its room that have something to say
//   tales      [steps, ...]: one of them by chance. steps: [[text, [[choice, answer, { need, give }], ...]], ...], one after the other. A choice without
//              an answer goes on at once; one with { no: 1 } is answered and asked again. What it needs is taken, what it gives is given
//   gift       at the end: { inv: { good: n }, seeds: { crop: n }, fed: 1 (walks faster for the day, as after a meal), look: 1 (sees the whole area) }
//   after      for the rest of the day
// WAYSIDE_OF[world][id]: what of that row is otherwise on a world: who is there, what they say, what they give.
const WAYSIDE = {
  inn: {
    name: 'The Two Kettles', room: 'inn', who: { name: 'Odda', look: 'way_odda', keeper: 1 }, does: { talk: 'talk' },
    looks: { rest: ['Guest bed', 'Turned down, with a hot stone at the foot of it. Somebody else’s boots stand beside it.'] },
    tales: [[['Sit, sit. A bowl costs one story here, and I have heard all the usual ones. What did you see out there?', [['A tree as old as the town', 'Older, I say! My gran courted under it. Here, mind the bowl, it is hot.'], ['A station that hums at night', 'Hums, does it? In what key? No, eat first. Then sing it to me.'], ['Nothing at all, for miles', 'Ha! That is the best kind. Nobody tells me that one. Double helping.']]]]],
    gift: { fed: 1 }, after: 'One bowl a day, that is the rule of the house. Come by tomorrow, if we are still here!',
  },
  hut: {
    name: 'A hermit’s hut', room: 'hut', who: { name: 'Fenn', look: 'way_fenn' }, does: {},
    looks: { read: ['Shelf', 'Jars of seeds, each with a small drawing instead of a name.'], rest: ['Cot', 'Moss, wool and more moss. It smells of rain.'] },
    tales: [
      [['A visitor! I keep a riddle for visitors. It has a bed and never sleeps, it has a mouth and never eats.', [['The brook', 'The brook! It took me a winter. Take these, they like wet feet.'], ['The town', 'It eats plenty, that one. Listen closer: what do you hear outside?', { no: 1 }], ['Your cat', 'She does both, all day. Try again, there is no hurry here.', { no: 1 }]]]],
      [['Sit. I keep a riddle for visitors. The more you take from it, the bigger it grows.', [['A hole', 'A hole! You have dug one or two, I can tell by the boots. Take these for the next.'], ['A debt', 'Hm! True as well. But mine you can fall into. Try again.', { no: 1 }], ['A loaf', 'I wish it were. Try again, there is no hurry here.', { no: 1 }]]]],
      [['Company! Then you get my riddle. I follow you all day long and am gone when the lamp goes out.', [['My shadow', 'Your shadow! Mine has got rounder over the years. Take these with you.'], ['A dog', 'A good dog stays in the dark too. Try again.', { no: 1 }], ['The wind', 'The wind follows nobody. Try again, there is no hurry here.', { no: 1 }]]]],
    ],
    gift: { seeds: { carrot: 3 } }, after: 'That was my riddle for today. I need the night to think of another.',
  },
  mill: {
    name: 'The old mill', room: 'mill', thing: 'Millstone', does: { grind: 'turn', pet: 'pet' }, act: 'grind',
    looks: { pet: ['The miller’s cat', 'She lets you scratch one ear, then the other. She has looked after the place since the miller left.'] },
    tales: [[['A handful of old grain still lies on the stone. It would take three turns to grind it.', [['Lean on the bar']]], ['It groans, sticks, and gives way. Dust runs down the beams. The cat opens one eye.', [['Once more']]], ['Now it runs by itself, humming. The whole mill smells of bread.', [['The last turn', 'Three good turns. In the bin under the stone lies seed grain, dry as ever, enough for a few beds. The cat gets the crumbs.']]]]],
    gift: { seeds: { grain: 4 } }, after: 'The stone is still warm, and swept clean. There is nothing left to grind today.',
  },
  camp: {
    name: 'A trader’s camp', who: { name: 'Pim', look: 'mira_trader' }, does: { met: 'talk' },
    tales: [[['Everything on this cart was swapped for something else. One swap a day, that keeps it fun! What have you got?', [['6 wood for a crystal', 'Dry wood! You have no idea what a wet night costs. Here, it shines better by the fire.', { need: { wood: 6 }, give: { crystal: 1 } }], ['5 stone for 2 ore', 'Flat ones too. I need them for the wheels. Mind your toes, ore is heavy.', { need: { stone: 5 }, give: { ore: 2 } }], ['Just a cup of tea', 'Then a cup of tea it is, and these berries. Nobody leaves my fire with empty hands.', { give: { berry: 2 } }]]]]],
    gift: {}, after: 'One swap a day, or I would have nothing left by noon. Warm your hands all the same.',
  },
  tower: {
    name: 'A ruined watchtower', thing: 'The owl', does: { met: 'climb' },
    tales: [[['Half of the stairs still hold. From a hole in the wall an owl looks at you, not at all surprised.', [['Climb up', 'From the top you see all of this land, every path and every stream.']]]]],
    gift: { look: 1 }, after: 'The owl has gone back to sleep. You remember the view.',
  },
  shrine: {
    name: 'A forgotten shrine', thing: 'The old stones', does: { met: 'tend' },
    tales: [[['Moss has grown over the stones, and three small lamps stand cold.', [['Brush off the moss']]], ['Under it a ring is cut, with a gap at the top. It is still warm from the sun.', [['Light the lamps']]], ['One, two, three. The leaves go quiet, as if somebody listened.', [['Sit for a while', 'When you get up your feet feel light. In the bowl lies a crystal that was not there before.']]]]],
    gift: { inv: { crystal: 1 }, fed: 1 }, after: 'The three lamps burn. It is good to know them here.',
  },
};
const WAYSIDE_OF = {
  cinder: {
    inn: {
      name: 'The Hot Stone', who: { name: 'Berit', look: 'way_berit', keeper: 1 },
      looks: { rest: ['Guest bed', 'It stands on the warm side of the wall. Nobody has ever asked for a second blanket.'] },
      tales: [[['Boots off, the floor is heated! A bowl costs one story here. What did you see out there?', [['A kiln that burns by itself', 'And has for longer than anybody remembers. My aunt bakes her bread in it, do not tell. Here, eat.'], ['Stone pipes that hum', 'Low, like a cat that is pleased? That means good weather. Take the big spoon.'], ['Smoke, mostly', 'Ha! You looked properly, then. That is what most of it is. Double helping.']]]]],
      after: 'One bowl a day, that is the rule of the house. The pot goes back on the vent for tomorrow.',
    },
    hut: {
      name: 'A glass fisher’s hut', who: { name: 'Osk', look: 'way_osk' },
      looks: { read: ['Shelf', 'Drops of black glass in a row, each with the date it was caught.'], rest: ['Cot', 'A plank, a blanket, and a warm rock at the foot of it.'] },
      tales: [
        [['A visitor! Then you get a riddle. I run all day down the mountain, and when I stop I am the mountain.', [['Lava', 'Lava! You have watched it, then, and not just run from it. Take these, they like it warm.'], ['A goat', 'A goat never stops. Try again.', { no: 1 }], ['The road', 'It would be nice if it ran by itself. Try again, there is no hurry here.', { no: 1 }]]]],
        [['Sit, the rock is warm. My riddle: feed me and I live, give me a drink and I am gone.', [['A pepper plant', 'The other way round! It drinks like a miner. Try again.', { no: 1 }], ['A fire', 'A fire. Around here one has to know that one. Take these for your beds.'], ['Your cooking pot', 'It has survived worse than water. Try again.', { no: 1 }]]]],
        [['Quiet, they bite when it is quiet. While we wait: I am black as night, and still you see your face in me.', [['A cave', 'There you see nothing at all. Again.', { no: 1 }], ['Coffee', 'Hm! Nearly. But mine does not get cold, it is cold. Again.', { no: 1 }], ['Glass from the lava', 'My catch! I knew you were a good one. Take these with you.']]]],
      ],
      gift: { seeds: { pepper: 3 } }, after: 'That was my riddle for today. Now hush, I think I felt a tug.',
    },
    mill: {
      name: 'The old stamp mill', thing: 'Millstone',
      looks: { pet: ['The mill cat', 'Grey with ash, black underneath. She sleeps on the one stone that is always warm.'] },
      tales: [[['Dried gourd still lies on the stone. It would take three turns to grind the seeds out.', [['Lean on the bar']]], ['Rust and ash trickle down. It groans, sticks, and gives way. The cat opens one eye.', [['Once more']]], ['The warm wind has caught the fan outside. Now it runs by itself.', [['The last turn', 'Three good turns. In the bin under the stone lie gourd seeds, clean and dry, enough for a few beds. The cat sneezes, and goes back to sleep.']]]]],
      gift: { seeds: { gourd: 4 } }, after: 'The stone is still warm, but then everything is, here. There is nothing left to grind today.',
    },
    camp: {
      tales: [[['Everything on this cart was swapped for something else. One swap a day, that keeps it fun! What have you got?', [['6 wood for a crystal', 'Wood that is not on fire! You have no idea how rare that is. Here, it shines better by the coals.', { need: { wood: 6 }, give: { crystal: 1 } }], ['5 stone for 2 ore', 'Black ones too, they ring so nicely. I need them for the wheels. Mind your toes, ore is heavy.', { need: { stone: 5 }, give: { ore: 2 } }], ['Just a cup of tea', 'I never had to light a fire for it here. Take these firepods as well, nobody leaves with empty hands.', { give: { berry: 2 } }]]]]],
      after: 'One swap a day, or I would have nothing left by noon. The kettle is on the vent, help yourself.',
    },
    tower: {
      tales: [[['Half of the stairs still hold. From a hole in the wall an owl looks at you. Its feathers are grey with ash, and it does not mind.', [['Climb up', 'From the top you see all of this land: every path, and every thread of fire.']]]]],
    },
    shrine: {
      tales: [[['Ash lies on the stones, thick as a blanket, and three small lamps stand cold.', [['Brush off the ash']]], ['Under it a ring is cut, with a gap at the top. It is warmer than the ground.', [['Light the lamps']]], ['One, two, three. The mountain holds its breath, as if somebody listened.', [['Sit for a while', 'When you get up your feet feel light. In the bowl lies a crystal that was not there before.']]]]],
    },
  },
};
if (typeof module !== 'undefined' && module.exports) module.exports = WAYSIDE;
