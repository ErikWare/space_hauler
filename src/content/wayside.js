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
      name: 'The Snoring Vent', who: { name: 'Berit', look: 'way_berit', keeper: 1 },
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
  sorn: {
    inn: {
      name: 'The Last Kettle', who: { name: 'Samira', look: 'way_samira', keeper: 1 },
      looks: { rest: ['Guest bed', 'Clean sheets, and a bowl of water by the pillow. Out here that is what luxury looks like.'] },
      tales: [[['In, in, before the sand follows you! A bowl costs one story. What did you see out there?', [['A ship standing on its nose', 'And she did not fall over? My grandfather swore she leans a little more each year. Sit, eat.'], ['Lights under the dunes', 'You too! Everybody says it is the heat. At midnight, I ask you? Here, the thick part of the soup.'], ['Sand. A lot of it', 'Ha! An honest traveller. That one is on the house. They are all on the house, but this one more.']]]]],
      after: 'One bowl a day, or the caravans get nothing. If the wind has not moved me by tomorrow, knock again.',
    },
    hut: {
      name: 'A hermit’s dome', who: { name: 'Idris', look: 'way_idris' },
      looks: { read: ['Shelf', 'Jars of sand, forty shades of it, each with the name of a dune.'], rest: ['Cot', 'A mat and a folded sail. It smells of salt, and the sea is nowhere near.'] },
      tales: [
        [['A guest! I keep a riddle for guests. I walk all day over the dunes and leave no track.', [['The wind', 'The wind moves half the dune along! Look again.', { no: 1 }], ['The shadow of a cloud', 'A cloud’s shadow. You have waited for one too, I see. Take these, they need less rain than most.'], ['A lizard', 'A lizard signs its name at every step. Try again, the tea is still hot.', { no: 1 }]]]],
        [['Sit in the shade. My riddle: I am full of holes, and I hold the water of a whole town.', [['A sponge', 'Where would a sponge come from, out here? Try again.', { no: 1 }], ['A net', 'A net holds fish, and we have none of those. Try again.', { no: 1 }], ['A melon field', 'Ha, a field full of holes, and a melon in each! Take these for yours.']]]],
        [['Before you drink, the riddle. The older I am, the smaller I get, and I was a mountain once.', [['Sand', 'Sand! You are sitting on a mountain range. Take these, plant them in it.'], ['A grandfather', 'I will let that pass. Once more.', { no: 1 }], ['A candle', 'A mountain of wax? Try again, there is no hurry here.', { no: 1 }]]]],
      ],
      gift: { seeds: { melon: 3 } },
    },
    mill: {
      name: 'The old sail mill',
      looks: { pet: ['The miller’s cat', 'Sand-coloured, and warm as a stone. She stayed when the wind and the miller went.'] },
      tales: [[['Dry beans still lie on the stone, enough for a sack of meal. It would take three turns.', [['Lean on the bar']]], ['Sand grinds, something creaks high up in the sails, and the stone moves. The cat sits up.', [['Once more']]], ['The wind has found the sails again. Now it runs by itself.', [['The last turn', 'Three good turns. In the bin under the stone lie seed beans, dry as ever, enough for a few beds. The cat has gone back to sleep.']]]]],
      gift: { seeds: { bean: 4 } }, after: 'The stone is still warm, and swept clean of sand. There is nothing left to grind today.',
    },
    camp: {
      name: 'A caravan’s camp', who: { name: 'Jamal', look: 'sorn_hand1' },
      tales: [[['The caravan went ahead, I am the one who trades. One swap a day, so I still have a cart tomorrow. What have you got?', [['6 wood for a crystal', 'Wood! There is none for two days’ ride. Here, dug out of a ship, they say.', { need: { wood: 6 }, give: { crystal: 1 } }], ['5 stone for 2 ore', 'Good flat ones, for under the wheels. The sand eats wheels. Mind your toes.', { need: { stone: 5 }, give: { ore: 2 } }], ['Just some shade', 'Shade costs nothing, that is the law of the road. And take some cactus fruit, I cannot look at it any more.', { give: { berry: 2 } }]]]]],
      after: 'One swap a day. But the shade is still free, sit down.',
    },
    tower: {
      tales: [[['A caravan tower, half fallen. The stairs hold. From a hole in the wall an owl looks at you, not at all surprised.', [['Climb up', 'From the top you see it all: every way, every dune, and how the wind has combed them.']]]]],
    },
    shrine: {
      tales: [[['Sand has filled the bowl up to its rim, and three small lamps stand cold.', [['Brush off the sand']]], ['Under it a ring is cut, with a gap at the top, and a wave beneath. Water-glyphs.', [['Light the lamps']]], ['One, two, three. Far below something turns, like a wheel under the ground.', [['Sit for a while', 'When you get up your feet feel light. In the bowl lies a crystal that was not there before.']]]]],
    },
  },
  // It is quiet out there on Selene. Whoever lives in it is glad of a voice.
  selene: {
    inn: {
      name: 'The Second Helmet', who: { name: 'Marit', look: 'way_marit', keeper: 1 },
      looks: { rest: ['Guest bunk', 'A round window over the pillow, and all the stars in it. The blind is broken. Nobody wants it mended.'] },
      tales: [[['Helmet on the hook, there is air in here! A bowl costs one story. What did you see out there?', [['Tracks that were not mine', 'With a ring in them? I used to sweep them off my step. Then I left a bowl out, and in the morning it was washed. Sit, eat.'], ['The first rocket', 'My great-grandmother was the seventh down the ladder. She always said she was the first who fell. Here, the big bowl.'], ['Dust', 'Ha! And you brought some along. Never mind, it is good for the floor. Double helping.']]]]],
      after: 'One bowl a day, that is the rule of the house. Take the blue helmet if yours is still damp.',
    },
    hut: {
      name: 'A star counter’s hut', who: { name: 'Oren', look: 'way_oren' },
      looks: { read: ['Shelf', 'Forty notebooks, all numbers. The last page says: lost count, begin again. It has a small smile drawn beside it.'], rest: ['Cot', 'A sleeping bag under the glass. The pillow lies at the end from which one sees more.'] },
      tales: [
        [['Four thousand and six, four thousand and... a visitor! Then a riddle, and I begin again later. I have been to every night, and never once to a day.', [['The moon', 'You are standing on it, and it is noon. Again!', { no: 1 }], ['A star', 'They are there at noon as well, one only has to look from here. Again!', { no: 1 }], ['The dark', 'The dark! It never gets to stay for breakfast. Take these, they do not mind it.']]]],
        [['Sit, but softly, the glass hums. My riddle: you leave me behind with every step, and I stay for a million years.', [['A footprint', 'A footprint. Only here, mind you! Anywhere else the wind would have an opinion. Take these for your beds.'], ['The way', 'Ways come along with you, a little. Try again.', { no: 1 }], ['Your breath', 'It stays in the helmet, I hope. Try again.', { no: 1 }]]]],
        [['Shh. Now you can speak. What says nothing at all, and breaks as soon as you name it?', [['A crystal', 'They ring all day long. Again, we have time.', { no: 1 }], ['Silence', 'Silence! And I have so much of it here, you may break some. Take these as well.'], ['A bell jar', 'Only if you drop it. Again, we have time.', { no: 1 }]]]],
      ],
      gift: { seeds: { sprout: 3 } }, after: 'That was my riddle for today. One, two, three, four...',
    },
    mill: {
      name: 'The old drill', thing: 'Millstone',
      looks: { pet: ['The driller’s cat', 'Grey as the ground outside. It has a very small helmet, and does not care for it.'] },
      tales: [[['They drilled for water and brought up only dust. So they ground lunar tubers here instead. A few still lie on the stone.', [['Lean on the bar']]], ['Something grates, far down, and the wheel on the roof shudders. The cat lifts its head.', [['Once more']]], ['Now it turns almost by itself. Things are light on Selene, once they move.', [['The last turn', 'Three good turns. In the bin under the stone lie seed tubers, clean and cold, enough for a few beds. The cat has gone back to sleep.']]]]],
      gift: { seeds: { tuber: 4 } }, after: 'The stone has stopped, as slowly as things stop here. There is nothing left to grind today.',
    },
    camp: {
      tales: [[['Everything on this cart was swapped for something else. One swap a day, that keeps it fun! What have you got?', [['6 wood for a crystal', 'Wood! From a tree that never had a leaf. They pay well for it at the domes. Here, listen, it rings.', { need: { wood: 6 }, give: { crystal: 1 } }], ['5 stone for 2 ore', 'Good grey ones. I put them on the cart so that it does not float away. That was a joke. Mostly.', { need: { stone: 5 }, give: { ore: 2 } }], ['Just a cup of tea', 'It boils quickly up here, that is the best thing about it. Take some berries too, nobody leaves with empty hands.', { give: { berry: 2 } }]]]]],
      after: 'One swap a day, or I would have nothing left by noon. The kettle is on, help yourself.',
    },
    tower: {
      tales: [[['Half of the stairs still hold. There is no owl here. In the hole in the wall sits a small round robot, and blinks at you twice.', [['Climb up', 'From the top you see all of this land: every way, every ring, and your own tracks right across it.']]]]],
    },
    shrine: {
      tales: [[['Dust lies on the stones, as fine as flour, and three small lamps stand cold.', [['Brush off the dust']]], ['Under it a ring is cut, with a gap at the top. Beside it, in the dust, are the same tracks as by your pad.', [['Light the lamps']]], ['One, two, three. It cannot get any quieter here, and still it does.', [['Sit for a while', 'When you get up your feet feel light, even for Selene. In the bowl lies a crystal that was not there before.']]]]],
    },
  },
  // Nobody is in a hurry on Dusk, and nobody lets a guest stand in the snow.
  dusk: {
    inn: {
      name: 'The Warm Stone', who: { name: 'Solveig', look: 'dusk_elder', keeper: 1 }, looks: { rest: ['Guest bed', 'Three furs deep. A small brass lantern hangs over it, turned low, so nobody wakes up in the dark.'] },
      tales: [[['Boots off, hands to the stove. The soup is leek and it is always leek. How was the road?', [['Dark', 'It is. That is why there is a pot on. Dark goes better with something hot in it.'], ['Slippery', 'Ha! Everybody finds the lake once. You will have it in the knees tomorrow, not today.'], ['I followed the lanterns', 'Good. Then you will always end up at somebody’s stove. This time it is mine.']]]]],
      after: 'One bowl a day, or there is none for whoever comes next. Mind the step, it freezes.',
    },
    hut: {
      name: 'An ice fisher’s hut', who: { name: 'Eskil', look: 'dusk_miner' }, looks: { read: ['Shelf', 'Hooks, sorted by size. He says he has never caught anything and does not want to.'], rest: ['Cot', 'Reindeer fur and a book with a hole in the middle. The hole is fish-shaped.'] },
      tales: [
        [['Sit, the ice is holding. I have a riddle while we wait. I build a bridge every winter and never lift a hand.', [['The frost', 'The frost! It took me two winters on this very stool. Take these, they like it cold.'], ['A carpenter', 'He would freeze his fingers. Try again, the fish are not coming either.', { no: 1 }], ['The snow', 'Close, but snow only covers. Try again, there is no hurry on the ice.', { no: 1 }]]]],
        [['Quiet, something is moving down there. Until it is gone, a riddle. The more of them burn, the less there is of it.', [['The dark', 'The dark, yes! That is why they light all of them, every evening. Take these with you.'], ['The wood', 'True, and sad. But I meant something you cannot pick up. Try again.', { no: 1 }], ['The oil', 'Do not remind me. Try again, there is no hurry on the ice.', { no: 1 }]]]],
        [['A guest! Then the riddle is yours. I fall all winter and never get hurt.', [['The snow', 'The snow! Softest thing there is, until you have to shovel it. Here, for your beds.'], ['Me, on the lake', 'You get up again, that counts for something. Try again.', { no: 1 }], ['The night', 'Falls once a day and lies there. Try again, there is no hurry on the ice.', { no: 1 }]]]],
      ],
      gift: { seeds: { leek: 3 } }, after: 'No more riddles today, or the fish learn them. Come back when the hole has frozen over.',
    },
    mill: {
      name: 'The snowed-in mill', looks: { pet: ['The mill cat', 'White, and only seen when she opens her eyes. She pushes her cold nose into your hand and goes back to sleep.'] },
      tales: [[['Frost has grown over the millstone like fur. Under it lies a last handful of turnip seed, still in its husks.', [['Breathe on the bar and push']]], ['The ice cracks, long and low, and the stone lets go. Snow slides off the roof outside.', [['Once more']]], ['It runs by itself now. The husks fly off, it sounds like rain, which nobody here has heard in years.', [['The last turn', 'Three good turns. In the bin lies clean seed, round as buttons, enough for a few beds. The cat has moved onto the warm stone.']]]]],
      gift: { seeds: { turnip: 4 } }, after: 'The stone is still warm and the cat lies on it. That is all it will do today.',
    },
    camp: {
      name: 'A sled trader’s camp', who: { name: 'Runa', look: 'dusk_trader' },
      tales: [[['Everything on the sled is for swapping. One swap a day, the dog gets impatient. What have you got?', [['6 wood for a crystal', 'Wood! You are a good one. The crystal shines at night, put it by the door. Saves a lantern.', { need: { wood: 6 }, give: { crystal: 1 } }], ['5 stone for 2 ore', 'Warm them in the fire and they keep a sled bed hot till morning. Ore I have plenty of. Take two.', { need: { stone: 5 }, give: { ore: 2 } }], ['Just warm my hands', 'Then warm them. And take a few frost berries. Nobody leaves my fire with cold hands or empty ones.', { give: { berry: 2 } }]]]]],
      after: 'One swap a day, that is the deal I have with the dog. The fire is for everybody.',
    },
    tower: {
      name: 'An old watch-post', thing: 'The snow owl',
      tales: [[['They kept a light up here once, against the long night. Now a white owl sits where the lamp was and looks down at you.', [['Climb up', 'She moves over a little. From up here you see every lantern on this land, and the dark places between them.']]]]],
      after: 'The owl has closed one eye. You remember where the lanterns stand.',
    },
    shrine: {
      name: 'Three cold lanterns', thing: 'The lantern stones',
      tales: [[['Three small lanterns stand in the snow, and nobody has been here for a long time.', [['Brush off the snow']]], ['Names are cut into the stone below, seven of them, and a ring with a gap. Somebody left a wick and some oil.', [['Light them']]], ['One, two, three. The motes come closer, as if they knew the light.', [['Stay for a while', 'When you get up you are not cold any more. In the snow, where nothing was, lies a crystal.']]]]],
      after: 'Three lights in the snow. Whoever comes by tonight will not feel alone.',
    },
  },
  // On Vesper everything grows overnight, the houses along the way too, or so they say.
  vesper: {
    inn: {
      name: 'The Leaf and Kettle', who: { name: 'Marisol', look: 'way_marisol', keeper: 1 }, looks: { rest: ['Guest bed', 'A hammock, and a leaf over it as wide as a sail. When it rains it sounds like applause.'] },
      tales: [[['Shake yourself off at the door, please, all of it. A bowl costs one story. What did you see out there?', [['A tree one can walk into', 'And did you climb it? All the way? Then sit by the stove, your knees will want it.'], ['Crystals that hum', 'They do that before rain. They do that after rain as well. So mostly they hum. Here, corn soup.'], ['Rain', 'Ha! No, really? Where? Two bowls for whoever makes me laugh before noon.']]]]],
      after: 'One bowl a day. If the vines have taken the door by tomorrow, use the window.',
    },
    hut: {
      name: 'A hermit’s seed pod', who: { name: 'Bastian', look: 'way_bastian' }, looks: { read: ['Shelf', 'Pressed leaves, hundreds. Under each a date, and the word “taller”.'], rest: ['Cot', 'Woven out of living root. It has grown a pillow by itself.'] },
      tales: [
        [['Quiet, it is listening. A riddle, then you may speak. I fall all day and never hurt myself.', [['The rain', 'The rain! It is falling right now, you might say it helped. Take these.'], ['A leaf', 'A leaf falls once. Try again.', { no: 1 }], ['The night', 'It falls once a day, and softly. Try again, there is no hurry here.', { no: 1 }]]]],
        [['A guest, how nice. My riddle: I have a ring for every birthday and never wear one.', [['A jeweller', 'Out here? Who would buy? Try again.', { no: 1 }], ['A tree', 'A tree. You have been inside one, have you not? I can smell it. Take these.'], ['The Wardens', 'Theirs have a gap in them. Clever, but no.', { no: 1 }]]]],
        [['Sit on the root, not that one, it is ticklish. What sings without a mouth and stops when you sing along?', [['A kettle', 'Mine does not stop for anybody. Again.', { no: 1 }], ['The crystals', 'You noticed! Most people never sing along, they are too shy. Take these.'], ['A frog', 'A frog has a great deal of mouth. Again.', { no: 1 }]]]],
      ],
      gift: { seeds: { glowfruit: 3 } }, after: 'That was the riddle for today. The next one is still growing.',
    },
    mill: {
      name: 'The old leaf mill', looks: { pet: ['The miller’s cat', 'Green at the paws, from sleeping in moss. She lets you scratch one ear, then the other.'] },
      tales: [[['A few cobs of crystal corn still lie on the stone. It would take three turns to grind them.', [['Lean on the bar']]], ['Vines tear, softly. Somewhere above you a leaf begins to turn. The cat opens one eye.', [['Once more']]], ['Now the leaves have found the wind, and it runs by itself.', [['The last turn', 'Three good turns. In the bin under the stone lies seed corn, dry as ever, enough for a few beds. The cat gets the crumbs.']]]]],
      gift: { seeds: { corn: 4 } }, after: 'The stone is still warm, and swept clean. There is nothing left to grind today.',
    },
    camp: {
      name: 'A gatherer’s camp', who: { name: 'Teo', look: 'vesper_hand1' },
      tales: [[['Everything rots here but the smile of a trader! One swap a day. What have you got?', [['6 wood for a crystal', 'Dry! Actually dry! How did you do that? Here, this one hums a little.', { need: { wood: 6 }, give: { crystal: 1 } }], ['5 stone for 2 ore', 'Something heavy, so the tent stays when the moss moves. Mind your toes.', { need: { stone: 5 }, give: { ore: 2 } }], ['Just a dry spot', 'Under the big leaf, there. And have some berries, they glow in the dark. So will you.', { give: { berry: 2 } }]]]]],
      after: 'One swap a day. The dry spot is free, for as long as it lasts.',
    },
    tower: { tales: [[['Roots hold up what is left of this tower. From a hole in the wall an owl looks at you, not at all surprised.', [['Climb up', 'From the top you see over the leaves: every path, every pool, and mist where the ways are wet.']]]]] },
    shrine: { tales: [[['Vines have grown over the stones, and three small lamps stand cold.', [['Lift the vines aside']]], ['Under them a ring is cut, with a gap at the top, and beside it an ear.', [['Light the lamps']]], ['One, two, three. All over the wood the crystals stop humming, as if to hear better.', [['Sit for a while', 'When you get up your feet feel light. In the bowl lies a crystal that was not there before.']]]]] },
  },
};
if (typeof module !== 'undefined' && module.exports) module.exports = WAYSIDE;
