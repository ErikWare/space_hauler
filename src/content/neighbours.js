// neighbours.js — what the people of the worlds say about the player: data only. overworld.js finds out what is new (notice) and who says it.
//
//   PLACES    the nine places in life, in the order of a world's people
//   SHARED    { kind: what stands in the Friends tab once it was talked about }. The kinds of news: overworld.js, notice()
//   WORLDS    { world: { place: {
//     news    { kind: [line, ...] }: what this person notices, the first kind before the second. Told the first time it is the first line, then the next
//     greet   [line, ...], dock hand only: called over on landing when there is nothing new
//     first   the same on the very first landing
//     keepsake [what it is, line, ...]: given once somebody is like family; only one of a kind, and no use but to be looked at
//     gives   [at ♥, at ♥♥, at ♥♥♥]: what they say when they begin to give it; what it does is the same on every world, in overworld.js. The elder's: story
//     story   [[line, ...], ...], elder only: the first at ♥, the second at ♥♥; {v}: the place the map opens round
//     now     [[n, job, line], ...]: line n of their small talk (CONTENT in overworld.js) once that job is done
//   } } }
//   KNOWN     the child's words when nothing is left to be shown
//   RECALLS   before small talk now and then, at ♥: {v}, something shared (SHARED)
//   THANKS    [for what they like, for a crop from another world]
//   HOME      { place: [of the newest thing in the player's house, the same if it is one they love to see there, if it is what they gave] }, once for each, at ♥♥♥
//   ASKS      { place: { ask, answers: [[choice, what they say to it, what they say of it on another day], ...] } }, once, at ♥♥
// In a line: {v} the name of what is new (the ship, the station, the animal, the building, who the job was for), and of goods from another
// world {goods}, {Goods} and the world they are {from}.
// How they talk: they are glad, or they are busy. Nobody asks where the player was, blames, warns, hurries, or speaks of money after a lost ship.
const NEIGHBOURS = {
  PLACES: ['farmer', 'smith', 'trader', 'leader', 'child', 'elder', 'dock', 'grower', 'wanderer'],
  SHARED: {
    lost: 'the ship you lost', hurt: 'the day you came in full of holes', ship: 'your {v}', level: 'pilot level {v}', sector: 'the sector you cleared', outpost: 'the outpost you won',
    station: 'your trip to {v}', deep: 'how far out you have been', cargo: 'the {goods} from {from}', away: 'your long flight', order: 'the order you filled', job: 'what you did for {v}',
    harvest: 'your first harvest', house: 'your bigger house', animal: '{v} in your barn', town: 'the {v}', ring: 'the ring from {v}', gift: 'what you brought', taste: 'a taste of {from}',
  },
  THANKS: [['For me? You remembered.', 'My favourite. How did you know? I must have said it a hundred times.', 'I will make it last. No, I will not. Thank you.'], ['{Goods}, from {from}! I have never held one. Thank you.', 'All the way from {from}? I am going to smell it for a while first.', 'So this is {from}. It tastes like somewhere I would like to go.']],
  KNOWN: 'I wanted to show you something, but you have found them all! You are the best finder.',
  RECALLS: 'Somebody asked me about {v} today. ',
  HOME: {
    farmer: ['I went past with the cart and saw {v} through your window. It looks like somebody lives there now.', 'You have {v}! That is my favourite corner of any house. Yours is a proper home now.', 'I saw where you put {v}. I walked home a little slower after that.'],
    smith: ['Saw {v} at yours. Good choice. Stands straight.', 'You got {v}. Now that is a room I would sit down in.', 'So you put up {v}. Hm. Good. Looks better there than on my bench.'],
    trader: ['I hear you have something new: {v}. Tell me what you paid. No, do not. I will only suffer.', 'You bought {v}? Excellent taste. I would have charged you more.', 'You really put up {v}. I was sure you would spend it. I am glad I was wrong.'],
    leader: ['People are talking about {v} in your house. Kindly, for once.', 'I noticed {v} at your place. A house with that in it means to stay.', 'You found a place for {v}. My mother would have liked that.'],
    child: ['I looked in your window and I saw {v}! Can I come in and see it properly?', 'You have {v}! That is the BEST thing in any house. I am coming over.', 'You put up {v}! I told everybody. I told the goat too.'],
    elder: ['Somebody told me about {v}. One thing at a time, that is how a house learns your name.', 'So you have {v} now. Good. Every house needs something that waits for you.', 'I am told {v} is where you can see it. Then it is where it should be.'],
    dock: ['I brought a parcel to your door and saw {v}. Nice. She has a pad, and you have a home.', 'You have {v} now? Then I know where I am having my break.', 'You put {v} where people can see it. I did not expect that. Thank you.'],
    grower: ['I saw {v} from the lane. It suits the light in there.', 'You have {v}! I could look at that all afternoon.', 'I saw that you kept {v}. Then I will keep growing them.'],
    wanderer: ['Passed your place. Saw {v}. Nearly stopped walking.', 'You have {v}. If I ever stay anywhere, it will be somewhere with that.', 'You kept {v}. It has come a long way to stand still.'],
  },
  ASKS: {
    farmer: { ask: 'Tell me something. When you were small, what grew where you lived?', answers: [['Nothing. It was all metal.', 'Then every leaf here is a present. Good.', 'I planted one more row today. For somebody who grew up with metal.'], ['One plant, in a tin.', 'One is plenty, if you talk to it.', 'I have a plant in a tin now. I thought of yours.'], ['Everything. It never stopped.', 'So you know what weeds are. I am sorry.', 'Weeds again. You would have felt right at home.']] },
    smith: { ask: 'Been wondering. What is the first thing you ever fixed?', answers: [['A toy.', 'Best kind of work. Somebody was happy.', 'Fixed a toy today. Thought of you.'], ['An engine.', 'Hm. And it ran? Good.', 'Heard an engine cough today. You would have known why.'], ['I mostly break things.', 'Somebody has to. Keeps me in bread.', 'Broke a hammer today. You would have been proud.']] },
    trader: { ask: 'Off the books: what would you never sell?', answers: [['My ship.', 'I will stop making offers, then. For a week.', 'I turned down an offer for your ship today. You are welcome.'], ['A letter from home.', 'Quite right. No price on those.', 'I got a letter today. I put it where you would put yours.'], ['Make me an offer.', 'Ha! I knew I liked you.', 'I told my supplier "make me an offer". I learned that from you.']] },
    leader: { ask: 'If this town named something after you, what should it be?', answers: [['A bench.', 'Modest. Useful. I like it.', 'I tried out some benches today. For the naming.'], ['A bridge.', 'We only have a few. I will see what falls down.', 'I looked at the bridge and said your name. It fits.'], ['A soup.', 'That is the best answer anybody has given me.', 'Your soup is on the list for the next town meeting. First item.']] },
    child: { ask: 'What are you scared of? You have to say. I will say too.', answers: [['The dark.', 'Me too! But only the corners.', 'I left my lamp on for you, in case it is dark up there.'], ['Nothing.', 'NOTHING? Not even geese?', 'I met a goose. I was nearly not scared. Like you.'], ['Geese.', 'Everybody should be. They know things.', 'No geese today. I checked, for both of us.']] },
    elder: { ask: 'Indulge me. What do you listen for, when it is quiet up there?', answers: [['The engine.', 'Yes. You hear it before you know you hear it.', 'It was quiet last night. I listened for your engine.'], ['My own thoughts.', 'Good company, if you are kind to them.', 'I had a thought last night that would have suited you.'], ['Somebody calling.', 'We do call. It just takes a while to get up there.', 'I called up to you last night. Only good evening. Nothing important.']] },
    dock: { ask: 'You never told me. Does she have a name, your ship? One you use when nobody listens?', answers: [['She does.', 'I will not ask. I will only polish quietly.', 'I said good morning to her. I did not use the name.'], ['Not yet.', 'No rush. She will tell you.', 'She still has not told you her name? She hums a bit on Tuesdays.'], ['I call her names. Several.', 'Ha! She has heard worse from me.', 'I heard what you called her on the way down. She took it well.']] },
    grower: { ask: 'May I ask? Which do you like better, planting or picking?', answers: [['Planting.', 'Yes. Everything is still possible then.', 'I planted something today and thought: this is the part you like.'], ['Picking.', 'Honest! The basket is the best part.', 'I left the lowest branch full. For somebody who likes picking.'], ['Watching.', 'Oh, you are one of us.', 'I watched a bud for an hour today. You would have stayed for two.']] },
    wanderer: { ask: 'So. If you had one free day and no ship, which way would you walk?', answers: [['Uphill.', 'Good view, bad knees. I respect it.', 'I went uphill today. Your way. My knees say hello.'], ['Along the water.', 'Best way there is. It never asks where you are going.', 'I walked along the water today and left you half of the view.'], ['Nowhere. I would sit.', 'That is the longest walk of all.', 'I sat today, like you said. Got further than I thought.']] },
  },
  WORLDS: {
    mira: {
      dock: {
        keepsake: ['the scorched bolt', 'I pulled this out of your ship, the first bad night. I put a frame on it.', 'It belongs in your house, not in my drawer. You are family now. That is how it is.'],
        gives: ['I gave your ship a polish. No reason. She looked like she wanted one.', 'Come down any time, there is a hot cup waiting. You will walk faster for it, all day.'],
        first: 'First time down? Watch the third plate, it wobbles.',
        greet: ['There she is. And there you are. Good.', 'Smooth as butter. Pad is yours.', 'Plates are swept. Mind the third one.', 'I heard you before I saw you. Good engine, that.', 'Welcome down. Kettle is on, if you want it.'],
        news: {
          lost: ['You are down, and you are walking. That is the part I check first.', 'Ships I can get. Pilots are harder. Good to see you.', 'I swept the pad for you. It felt like the thing to do.'],
          hurt: ['That is a lot of new holes. Leave her with me. Go and eat something.', 'Whatever that was, it knew your name. I will have her whole again.', 'I can see daylight through that wing. Pretty, in a way. I have her now.'],
          ship: ['Well, look at that. A {v}, on my pad.', 'A {v}! Give me a minute, I just want to walk round her.', 'New ship, same pilot. I moved the cones for you.'],
          cargo: ['{Goods}! Tessa pays double.', 'I can smell {goods} from here. Tessa will come running.', '{Goods}, all the way from {from}. The whole pad smells of it.'],
          away: ['There you are. I kept your spot clear.', 'Long flight? The pad is where you left it. So is the kettle.', 'Your lamp has been on every night. Pip insisted.'],
          sector: ['A whole sector quiet. I had it on the radio, and I turned it up.', 'Haulers came through singing. That was your doing, they say.', 'Another sector clear. I am running out of flags to put up.'],
          deep: ['There is dust on her I have never seen before. How far out does that lie?', 'Star charts stop where you have been. I looked.', 'That paint has been somewhere cold and far. Suits her.'],
          station: ['You have been to {v}? I only know it from the crates.', 'Is it true you can see the rings from {v}? Tell me later.', 'A stamp from {v} on the papers. That one goes on my wall.'],
        },
      },
      farmer: {
        keepsake: ['Mara\'s quilt', 'I had some evenings, and some wool. It has carrots on it. Do not laugh.', 'It is for cold nights. You are one of ours, and ours do not get cold.'],
        gives: ['I make more Fertilizer than I need. Some mornings there will be one at your door.', 'When you land, I will have watered for you. Eight beds, no more. My back has opinions.'],
        news: {
          away: ['Beds are fine. Beds are patient. Look at the tomatoes.', 'Nothing here minds waiting. I went by your fence now and then, just to look.'],
          harvest: ['Your first harvest! Hold on to one of them. I still have mine, in a jar.', 'That came out of your own ground. Good, isn\'t it?'],
          hurt: ['Rook told me about your ship. Sit in the sun a while. It works on carrots.', 'You came in smoking and still walked over to say hello. I like that.'],
          animal: ['I met {v} over the fence. Good eyes. Likes having the ears rubbed.', 'So {v} is yours! We have already had a talk, over the gate.'],
          order: ['I heard you filled an order. Somebody is eating well tonight.', 'Another order out of your beds. The soil is showing off for you.'],
          house: ['More house! Now you need something on the windowsill. Herbs, I would say.', 'I can see your new roof from my kitchen. It suits the hill.'],
          lost: ['Come here. You are in one piece, and there is bread.', 'Ships come and go. I put an extra plate out, just in case.'],
          cargo: ['{Goods} from {from}! I tried to grow those once. They laughed at me.', 'Let me hold one. So that is what grows on {from}.'],
        },
      },
      smith: {
        keepsake: ['Bram\'s iron rose', 'Made this. Took nine tries. The other eight are doorstops.', 'Hang it somewhere. Family gets the good one.'],
        gives: ['Friends pay 10% less gold at this forge. Do not argue.', '20% less gold from now on. I said do not argue.'],
        now: [[0, 'q_stone', 'Forge is warm now. Sit if you like.']],
        news: {
          hurt: ['Saw your hull. Honest dents, those. You brought her home on it.', 'Rook gave me a plate of yours to flatten. I kept the bolt. Nice bolt.'],
          ship: ['A {v}. I went down to look at the welds. Somebody cared.', 'Heard the new engine. Lower note. Better note.'],
          lost: ['Metal is only metal. Glad it was not you.', 'Sat by the forge until Rook said you were down safe. Forge needed it anyway.'],
          house: ['Hung a door that size once. Yours hangs better.', 'Walked past your house. Knocked on a beam. Good beam.'],
          deep: ['There is iron out there that rings different. Bring me a pebble some day.', 'That far out? Hm. I have never been past the bridge.'],
          outpost: ['An outpost of your own. Who does the hinges?', 'They told me you hold another outpost. That is a lot of doors to oil.'],
          ring: ['Let me see that ring from {v}. No seam. No hammer mark. I will be up all night.', 'Another ring. Whoever made those did not use a forge. I have questions.'],
          job: ['{v} told me what you did. Good work gets round.', 'You helped {v} out. People here remember that. I do.'],
        },
      },
      trader: {
        keepsake: ['Tessa\'s first coin', 'The first coin I ever earned. I have been offered silly money for it.', 'It is not for sale. So I am giving it to you. Do not tell anyone I did that.'],
        gives: ['You get the friend price now. 10% better, buying and selling.', 'Make that 20%. I am going to regret this.', '30%. Nobody else gets that. Nobody.'],
        news: {
          cargo: ['{Goods}! Nobody here has had those in months. Double, and I am still smiling.', '{Goods} from {from}? Put the crate down gently. I pay double.'],
          order: ['You filled that order before I could. I am impressed, and a little annoyed.', 'Orders out on time. You are giving this town ideas.'],
          ship: ['How much fits into a {v}? Purely out of interest.', 'I saw the {v} come in and started clearing shelves.'],
          station: ['You were at {v}? What do they charge for seeds? No, do not tell me. Yes, tell me.', 'I buy crates from {v}, and I have never seen it. What is it like?'],
          away: ['I kept the good seeds under the counter for you.', 'Prices went up, prices came down. You missed nothing at all.'],
          outpost: ['Your own outpost! That is a shop with a view, if you ask me.', 'Another outpost with your flag on it. My suppliers sleep better.'],
          level: ['They say you fly like level {v} now. I say you always did.', 'Pilot level {v}? I am putting that in my window. "They shop here."'],
          sector: ['A quiet sector means fresh crates by the week\'s end. Thank you for the crates.', 'My haulers took the short way home. They said to say hello.'],
        },
      },
      leader: {
        keepsake: ['the old key to the town', 'It opens nothing. We never had a gate. My mother was mayor, and she gave it to me.', 'It goes to somebody the town could not do without. Hold out your hand.'],
        gives: ['If an order on the board does not suit you, swap it. Once a day. I will look the other way.', 'Good work should pay. My jobs pay you half as much again from now on.'],
        news: {
          sector: ['I read it out in the square. A whole sector. People clapped, and then they had soup.', 'Another sector clear. I had a speech ready. It is mostly thank you.'],
          job: ['{v} has not stopped talking about what you did.', 'I wrote it in the town book: "Helped {v}." It is a good page.'],
          town: ['I walked past the {v} four times this morning, pretending to be busy.', 'People keep stopping to look at the {v}. You did that.'],
          outpost: ['An outpost with a Mira flag on it. The oldest haulers would not have believed me.', 'You hold another outpost. If you ever need a bad speech for it, call me.'],
          order: ['An order filled, and not one letter of complaint. I framed the silence.', 'That order went out with our name on it. Yours too.'],
          house: ['That is a proper house now. The hill looks lived in.', 'I signed the papers for your new rooms. Best part of my day.'],
          lost: ['We lit the lamp by the bridge until you were down. Welcome home.', 'You are here. The rest is paper, and paper is my job.'],
          level: ['Pilot level {v}, I hear. I was sick on the only flight I ever took.', 'Level {v}! The school wants you to come and talk. No hurry at all.'],
        },
      },
      child: {
        keepsake: ['Pip\'s drawing of you', 'It is you and me and your ship! The big one is the ship. The very big one is me.', 'You have to hang it up. It is a rule for families.'],
        gives: ['I want to show you something! I found it and did not touch it. I put it on your map. It is a secret, so shh.', 'I found another one! It is on your map. I walked round it four times.'],
        now: [[3, 'q_core_mira', 'You were INSIDE the big ship by the lake! I would not have been scared either.']],
        news: {
          ship: ['It is BIGGER! Does it have a name? Can I choose it?', 'A {v}! I drew it already. The wings are a bit wrong.'],
          hurt: ['There is a HOLE in your ship! Can I put my hand through?', 'Your ship has more scars than Bram. Bram says so too.'],
          animal: ['{v} let me say hello! I think we are best friends now.', 'I told {v} a secret. {v} did not tell anyone.'],
          station: ['You went to {v}? Do they have wells? Do they have anybody my size?', '{v}! I am going there when I am eight. I have a list.'],
          ring: ['A magic ring! From {v}! It is not magic? Are you sure?', 'You have a new ring! Does this one do anything if I say please?'],
          deep: ['How dark is it out there? Darker than under my bed?', 'I looked for you with Wen\'s telescope. I saw a dot. I waved at it.'],
          sector: ['You chased them ALL away? The whole sector? I am telling everybody.', 'I am playing sector today. I am you. Bram is the bad ones.'],
          cargo: ['What is that? {Goods}? Can I have one? Can I have half of one?', '{Goods} from {from}! They look like something with a face.'],
        },
      },
      elder: {
        story: [['The first night down here there was no pad and no town. Eleven of us, and one pot.', 'Somebody walked off to look for water and found {v} instead. We ate late that night, and nobody minded. I will show you where it is.'], ['There was a pilot who only ever landed in the rain. She said it washed the stars off.', 'She used to sit by {v} until she was dry. Go and see it some time. Take your time about it.']],
        keepsake: ['Wen\'s clock', 'It came down with the first haulers. It has been wrong ever since. Kindly wrong, never early.', 'I would like to know it ticking in your house. Mine is quiet enough for one who has a family next door.'],
        news: {
          lost: ['I lost two. You sit down, you have soup, you get another.', 'My first one is still up there somewhere. I say good night to her. You will, too.'],
          ring: ['The ring of {v}. My grandmother had a song about it. I only know the end.', 'Another one found. They waited a long time for somebody with your patience.'],
          away: ['Time runs differently up there. Down here the soup is still warm.', 'I told your story while you flew. It got a little better each night.'],
          hurt: ['I have come in like that. Hands shake for an hour, and then you are hungry.', 'She held together for you. They do that when they like you.'],
          harvest: ['Your first harvest. The first haulers danced on theirs. Bad for the carrots, good for the haulers.', 'So it grows for you. I thought it would.'],
          station: ['{v}. When I was there it was one lamp and a man named Otto.', 'You have seen {v} now. It sits with you afterwards, doesn\'t it?'],
          house: ['A house grows round a person like a shell. Yours is coming along.', 'More rooms. Leave one empty for a while. It is good for thinking.'],
          level: ['Level {v}. We had no levels. We had back or not back. I like yours better.', 'They have a number for how you fly now. {v}, is it? I would have said "well".'],
        },
      },
      grower: {
        keepsake: ['Lina\'s pressed flower', 'The first flower that ever opened in my orchard. I pressed it the day it fell.', 'I always wondered who I was saving it for. It was you.'],
        gives: ['I kept a seed back for you. There is one every day you come by.', 'Two seeds a day now. I grew too many. On purpose.'],
        news: {
          cargo: ['{Goods}! Look at the colour of them. {from} must smell wonderful.', 'Could I keep one seed from the {goods}? Just to look at.'],
          harvest: ['I saw your first harvest go by. You carried it like glass.', 'Your first ones are in! The second lot always tastes braver.'],
          away: ['The orchard was quiet. It is a good sort of quiet when somebody comes back into it.', 'Everything grew a little while you flew. You can catch up on it slowly.'],
          animal: ['{v} looked at my berry rows for a long time. We came to an understanding.', 'I put some clippings by your fence. {v} has manners.'],
          town: ['The {v}. I plant a little something beside whatever is new.', 'I went the long way round today, just to pass the {v}.'],
          ship: ['Your {v} blew all the petals off the third row. It looked like snow.', 'The bees went to look at your {v}. They are back. They approve.'],
          order: ['Your order went past my gate. It smelled of rain.', 'Somebody far away is unpacking your crate about now. I like to think of that.'],
          lost: ['I left some berries at your door. That is all. Just berries.', 'I was glad to hear your steps on the path.'],
        },
      },
      wanderer: {
        keepsake: ['Juno\'s spoon', 'You remember the spoon. I found it on the longest walk I ever took.', 'I would like it to stay in one place now. Your place. I can visit it.'],
        gives: ['I find more than I can carry. Some mornings I will leave two of something at your door.', 'There was ore up there too. I will put one with the rest for you.'],
        now: [[1, 'q_wood', 'Bridge does not creak any more. I will have to find something new to complain about.']],
        news: {
          job: ['So you helped {v}. Now I am the only one round here with nothing done.', 'I watched you work for {v}. Very tiring. I had to sit down.'],
          station: ['{v}? I walked there once. No, I did not. But I could have.', 'What do they fish for at {v}? Nothing? I would fit right in.'],
          deep: ['You go out further than I walk. And I walk a lot.', 'Is there an edge out there? Do not tell me. I like not knowing.'],
          away: ['I sat on your fence for a bit. It is a good fence. Take your time.', 'You and me both. Going away is easy. This bit is the nice bit.'],
          hurt: ['Saw the smoke, thought it was a cloud. Good cloud. Glad it was you.', 'Your ship looks like my boots. I trust my boots.'],
          ring: ['They found that ring at the end of a very long walk, I bet. {v}, was it?', 'I looked for a ring once. Found a spoon. Still have the spoon.'],
          cargo: ['{Goods} from {from}. I would trade you a fish. If I had a fish.', 'You brought {from} home in a box. That is one way to travel.'],
          town: ['I inspected the {v}. Leaning is a kind of inspecting.', 'I had a complaint ready about the {v}. Then I had a look. Never mind.'],
        },
      },
    },
    cinder: {
      dock: {
        keepsake: ['the glass boot nail', 'It came out of my boot, melted into a drop. Look, there is a bubble in it.', 'A pad hand gives that away once. You are family. Take it.'],
        first: 'First time on Cinder? Boots on, and walk like you mean it.',
        greet: ['Plates are hot. You are welcome all the same.', 'Good landing. The ash hardly moved.', 'Down safe. The forge heard you, I think.'],
        gives: ['I scrubbed the soot off your ship. It took all night, and she glows like a coal.', 'There is a hot cup on the plates when you land. They keep it hot by themselves. You will walk faster all day.'],
        news: {
          lost: ['You are standing on my pad. That is all I wanted to see today.', 'Two boots on hot plates, and both of them yours. Best sound there is.', 'I kept the pad lights red for you. Red is friendly here.'],
          hurt: ['Seen worse go into the forge and come out singing. Leave her here.', 'She is still smoking. So is everything here. She fits right in.', 'Vorn wants a look at those dents. I said there is a queue, and I am the queue.'],
          ship: ['A {v}. She will look good in this light.', 'A {v}! Hold still, both of you. I want to see this with the soot off.', 'Let me hear that engine again. A {v}. Oh, that is lovely.'],
          cargo: ['{Goods}, uncooked! Quick, before the plates get them.', '{Goods} from {from}! Walk on, walk on, the pad is toasting the crate.', 'I can smell {goods} right through the soot. That takes some doing.'],
          away: ['Your spot is still warm. Everything is, here, but yours I looked after.', 'I brushed the ash off your step. It was something to do.', 'The pad missed your boots. It told me so, in creaks.'],
          sector: ['The foundry blew the whistle for you. A whole sector. They never blow it.', 'A whole sector, and you land as if you had been to the well.', 'They stamped your name into a beam tonight. Spelled right, too.'],
          deep: ['That soot is not ours. You have been a long way out.', 'There is frost in that seam. Frost, on Cinder! I touched it twice.', 'How dark is it that far out? Here even midnight is orange.'],
          station: ['{v}! They get our beams there. Did you see any? Were they straight?', 'So you saw {v}. Is their pad warm? No? Poor things.', '{v}! Stood on a pad that does not cook your supper, did you? Fancy.'],
        },
      },
      farmer: {
        keepsake: ['Sable\'s stew ladle', 'This ladle has fed every crew in the foundry. It is bent from all the second helpings.', 'I have a new one. The new one has no stories. Family gets the one with the stories.'],
        gives: ['Ash, berries and a secret: my Fertilizer. Some mornings there will be one at your door.', 'Before you land I go down your dry beds with the can. Eight of them. Then the stew needs me.'],
        news: {
          away: ['I kept the pot going. It got better every day, like most stubborn things.', 'There is a little ash on your beds. That is only the ground saying hello.'],
          harvest: ['Your first harvest! I hope it fought you the whole way up. That is the taste.', 'The first ones out of black ground! Eat one raw. Cry a little. Everybody does.'],
          hurt: ['Brannoc says you came in trailing smoke. Sit. I have stew that is worse than that.', 'Half your hull is gone and you are still hungry. That is a very good sign.'],
          animal: ['{v} leaned on my fence. The fence is now a gate. I do not mind.', 'I gave {v} a pepper. We looked at each other for a while. {v} won.'],
          order: ['Your order went out past my kitchen. Somebody far off is going to sweat and smile.', 'Another crate gone, and all of it grown in ash. Let them try that on Mira.'],
          house: ['More rooms! Then you have space for a bigger pot. I will find you one.', 'I heard hammering and brought stew. You had finished. I ate it on your step.'],
          lost: ['First you, then a bowl, then another bowl. We can talk about ships some other year.', 'I made too much tonight. I always do, when I want somebody to come in.'],
          cargo: ['{Goods} from {from}? How polite that smells. Let me put it near a fire.', 'Give me some {goods} and one hour. {from} would not recognise it.'],
        },
      },
      smith: {
        keepsake: ['the ringing stone', 'First black stone I ever knocked on that answered. It has hung on that cord since.', 'Knock on it when the house is quiet. That is me, saying I am up too.'],
        gives: ['You get 10% off the gold here. I would say why, but the fire is loud.', 'Make it 20%. You listen when a thing rings. Not many do.'],
        news: {
          hurt: ['Knocked on your hull. She still rings. Cracked things do not ring.', 'Took one dent out. Left one in. A ship needs something to remember.'],
          ship: ['A {v}. Put my ear to her. Good steel. Somebody took their time.', 'Heard a {v} come down. I put the hammer down to listen. That is rare.'],
          lost: ['Iron I can pour again. Good that you walked in here yourself.', 'Kept the fire high that night. You can see it from a long way up.'],
          house: ['I made the nails for your new room. You will never see them. That is a good nail.', 'Stood in front of your place. Tapped the wall. Solid. Went back to work.'],
          deep: ['How does it sound out there? Like nothing at all? I would miss the hammer.', 'Brannoc gave me some dust off your hull. Put it in the fire. It burned green.'],
          outpost: ['An outpost. Send me the hinges when they squeal. They always squeal.', 'Another outpost. I know the sound of that plate. We rolled it here.'],
          ring: ['Held the ring from {v} in the fire. It did not get warm. I think of little else.', 'Dropped that ring from {v} on the anvil. The anvil rang. The ring did not.'],
          job: ['{v} came by to tell me what you did. Stayed an hour. Talked the whole hour.', 'You did {v} a good turn. Word is like heat. It gets into every room.'],
        },
      },
      trader: {
        keepsake: ['Kesh\'s little scale', 'I learned to weigh on this. It has never told a lie, not even a kind one.', 'I put you on one side, and everything I sell on the other. So. It is yours.'],
        gives: ['A friend gets 10% better, both ways. It is on the board. Small letters, but honest.', 'Now 20%. I did the sum three times, and it still comes out that I like you.', '30%. The scale says I am mad. The scale is not invited to dinner.'],
        news: {
          cargo: ['{Goods}, and not a speck of soot anywhere! I pay double before that changes.', 'From {from}? Put the crate on the scale. Double, and the scale does not lie.'],
          order: ['That order left on time and at full weight. I checked. I check everything.', 'You filled an order and nobody has complained. I looked in the letter box twice.'],
          ship: ['A {v}! I measured the hold from my door, with one eye shut. Very nice.', 'I gave your {v} a wipe. The soot was back before I was.'],
          station: ['{v}? Are their scales honest? You can tell by how fast they put the lid on.', 'So you have seen {v}. I send them glass. They send me thanks.'],
          away: ['I kept your shelf as it was. I dusted it. I dusted it nine times.', 'Same prices, same soot, same Kesh. We can go on right where we stopped.'],
          outpost: ['An outpost! I have already drawn a small shop into one corner of it.', 'You hold another one? My haulers wave at it now. I told them to.'],
          level: ['Pilot level {v}. I weighed it in my hand. A good, honest weight.', 'I said level {v} to a supplier today. The supplier sat up straight.'],
          sector: ['My crates came in early, and none of them had holes. I hardly knew what to say.', 'Nobody takes the long way round any more. They all fly through your sector.'],
        },
      },
      leader: {
        keepsake: ['the old foundry whistle', 'This called the first shift on Cinder, and every shift for thirty years.', 'It calls people home. That is its whole work. So hang it where home is.'],
        gives: ['If an order does not suit you, exchange it. One a day. I have drawn up a form for it.', 'From today my jobs pay you half as much again. I had it cast in iron, over the door.'],
        news: {
          sector: ['I had the whistle blown for your sector. The shift stopped. Nobody asked for the time back.', 'Report: one sector, quiet. Remark of the Overseer: well done. I do not write remarks.'],
          job: ['{v} put your name in the shift report. In the good column. It is a short column.', 'I am told you helped {v}. A foundry stands because everybody holds up one beam.'],
          town: ['I inspected the {v}. I found nothing to note, so I stood there and enjoyed it.', 'The crews go home the long way now, past the {v}. I have allowed it.'],
          outpost: ['An outpost of yours, on beams of ours. I have seen worse partnerships.', 'Another outpost. Soon there are more pins than map. I have ordered a second map.'],
          order: ['Order filled, to the day and to the crate. I read that line aloud at shift change.', 'The belt has its goods, and Cinder has a good name. You did both with one crate.'],
          house: ['More rooms for you. I signed for the beams, and I picked the straight ones.', 'A house that grows is somebody who stays. I have noted it, in ink.'],
          lost: ['All hands accounted for. It was the only line I was waiting to write.', 'The foundry can make another hull. It was never going to make another you.'],
          level: ['Pilot level {v}. We have a board for such things. I had it polished.', 'Level {v}. When I was made Overseer they gave me a chair. You got the sky. Fair.'],
        },
      },
      child: {
        keepsake: ['Tik\'s bottled breath', 'It is my longest one! Sixty one seconds! I blew it all in there and shut the lid!', 'If you ever run out of air, you can have it. Only then! Family is allowed.'],
        gives: ['I know where something is! I held it in like a breath, but now I have to tell. It is on your map!', 'I found one more! I did not touch it, it was too hot! Or I was. It is on your map!'],
        news: {
          ship: ['A {v}! I held my breath until it was down! I went a bit purple!', 'It is so SHINY! Can I put a hand on it? One finger? Just my nose?'],
          hurt: ['Your ship has burnt bits! Like toast! Did it go PSSSH, or more like KRRRK?', 'I counted the holes! I ran out of fingers, so I used Dree\'s fingers too!'],
          animal: ['{v} sneezed and a spark came out! A real one! I am in love!', 'Can {v} hold their breath? I can! We are going to have a contest.'],
          station: ['{v}? Is there lava? There is NO lava? What do people look at all day?', 'When I go to {v} I will hold my breath the WHOLE way. I am practising.'],
          ring: ['A ring from {v}! Was it under the ground? Was it hot? Was it hotter than HERE?', 'Another ring! If you get all of them, do you turn into something?'],
          deep: ['Is it true there is no air out there? I could do forty seconds. Maybe forty one!', 'I looked up last night, and one of the stars was you! I picked the orange one.'],
          sector: ['You beat the WHOLE sector? I blew the foundry whistle! Nearly! Ashra was quicker.', 'Everybody is playing you today! I had to be a pirate. I was a very good pirate.'],
          cargo: ['{Goods}! Is that the kind that pops if you hold it over the lava? Can we find out?', 'You brought {goods} from {from}! I am going to lick one. Just to know!'],
        },
      },
      elder: {
        story: [['When the cone was still warm we slept in shifts, so that somebody could always hear it breathe.', 'I was the one who walked out and saw {v} first. I thought it was a dream. It is still there. Give me your map.'], ['My brother tamed a fire once. He fed it one stick a day and it followed him about.', 'It went to sleep beside {v}. I never had the heart to look. You might.']],
        keepsake: ['Moro\'s first shovel', 'With this I found the first roof of the town. I had been standing on it all morning.', 'It has done its digging. Let it lean somewhere warm, with somebody who knows my name.'],
        news: {
          lost: ['We lost a whole street to the ash once. We had supper all the same, and built another.', 'Sit by the warm wall. I sat there too, the year I lost mine. It is a good wall.'],
          ring: ['The ring of {v}. When we dug, we found a mould for such a thing. We never knew what for.', 'They hid those rings well. People only hide what they hope somebody will find.'],
          away: ['The ash keeps its own calendar. By that one you were gone for one good nap.', 'I kept an eye on the sky for you. It is no work. I look at it anyway.'],
          hurt: ['An eggshell cracks, and what was in it walks about. I always liked that. Good evening.', 'You smell of burnt wire. My whole youth smelled like that. I am almost homesick.'],
          harvest: ['Your first harvest. Ours was one pepper, and nine people had a slice.', 'It came up through the ash for you. It does not do that for everybody.'],
          station: ['{v}. I was there when they still counted the air. Did they give you a window?', '{v}! I left a hat there once. If it still hangs on the hook, let it. It likes the view.'],
          house: ['We slept nine to a room, and knew who snored. You have a room for every mood now.', 'More rooms. Let the ash settle on them once. After that they are yours.'],
          level: ['Level {v}. In my day you were a pilot if you came down where you had meant to.', 'They count it, do they? {v}. I only ever counted who was in for supper.'],
        },
      },
      grower: {
        keepsake: ['a lantern gourd', 'I grew this one for two summers and dried it for a third. There is a small light in it.', 'It is the mildest thing I ever made here. I would like it to shine for you.'],
        gives: ['I put a gourd seed aside for you every day. It is no trouble. They make so many.', 'Two seeds a day from now on. One to plant, and one to have in your pocket.'],
        news: {
          cargo: ['{Goods} from {from}. How gentle that smells. Let me have some under my glass.', 'I held some {goods} up to the light. Everything looks kind in ember light.'],
          harvest: ['Your first harvest. I heard Sable shout about it from the other street.', 'The first ones never look like the picture. I think they look better.'],
          away: ['The gourds have turned a little since you flew. They follow the warm side.', 'It was quiet under the glass. I told the gourds about your ship. They swelled.'],
          animal: ['{v} breathed on my glass and it made a cloud. I have not wiped it off.', 'I thought {v} would be wild, like all things here. {v} is as mild as a gourd.'],
          town: ['I set two gourds beside the {v}. Everything new likes some company.', 'I walk slower past the {v}. There is not much on Cinder one walks slowly past.'],
          ship: ['Your {v} made all my panes hum at once. It was one note. A kind one.', 'I saw the {v} through the glass, all bent and golden. I waved to it.'],
          order: ['I tucked some straw into your order as it came by. It had a long way to go.', 'I looked into your crate. It all grew up beside a fire, and none of it is bitter.'],
          lost: ['I have a chair under the glass, where it is not too hot. It is yours today.', 'I cut a gourd for you. It is the sweet part, from the middle.'],
        },
      },
      wanderer: {
        keepsake: ['the glass fish', 'There. I caught it. In the lava, on a line, ten years ago. Now you have seen it.', 'You believed me before you saw it. That is why it is yours and not theirs.'],
        gives: ['The river throws me more than I can carry. Some mornings I will leave two of something at your door.', 'Pulled up some ore as well. Real ore, ask anybody. One goes with the rest, for you.'],
        now: [[1, 'c_beams', 'New beams under the bridge. Ashra stands on it now and looks pleased.']],
        news: {
          job: ['You helped {v}, and now there is whistling all day. It scares the fish. I like it.', 'I told everybody how you helped {v}. They believed me. That was new.'],
          station: ['{v}! I caught a bottle from there once, in the lava. Nobody believes me.', 'Do they fish at {v}? Tell them about glass. Tell them Dree sent you.'],
          deep: ['That far out? And nobody believes you? Sit down. Welcome to the club.', 'I bet there is something big out there that got off the hook. There always is.'],
          away: ['I caught three while you flew. This big. No, bigger. Ask the lava.', 'I kept your half of the bridge rail warm. It was warm already, but I kept it.'],
          hurt: ['Looks like something bit your ship. Something THIS big? I believe you.', 'I saw your hull. I have a net like that. It still catches things.'],
          ring: ['A ring, from {v}? Ten years I fish for a thing like that, and you go down and get it.', 'Rings now! The best I ever pulled up was half a glass boot. The left half.'],
          cargo: ['{Goods} from {from}. I wonder what would bite on that. I have a theory.', 'You fished {goods} out of the sky. That is how I am going to tell it.'],
          town: ['I said the {v} would never happen. Now I say it was my idea.', 'I took my rod for a walk past the {v} today. We were both impressed.'],
        },
      },
    },
    sorn: {
      dock: {
        keepsake: ['Tarq\'s jar of first sand', 'The sand of the very first day I swept this pad. I kept it, so I would know when I was done.', 'I am never going to be done. So it is yours. Family looks after that sort of thing.'],
        first: 'Welcome to Sorn. The sand gets in everything. You will like it.',
        greet: ['Set down like a feather. The dunes did not even look up.', 'Pad is swept. That is the third time today.', 'Good wind for landing. Come into the shade.'],
        gives: ['I swept your ship. All of her. There was a whole small dune in the left wing.', 'Mint tea, in the shade, whenever you land. You will go faster for it all day. I have seen it.'],
        news: {
          lost: ['Sit in the shade. Drink something. You are here, and that is the good news.', 'No sand in your eyes? Then it is only me. Good. You are down.', 'I swept a path from the pad to the shade. It is for you. Take it slowly.'],
          hurt: ['Half of Sorn is built out of ships like that. Yours I will mend.', 'The wind plays three notes on her. I will close two and keep the pretty one.', 'That is a good ship. She kept all the holes on her own side.'],
          ship: ['A {v}! No sand in her yet. Let me enjoy that for a moment.', 'A {v}. The dunes will want a look at her. I shall sweep them back.', 'So that is a {v}. I swept twice for her. She did not say anything.'],
          cargo: ['{Goods} from {from}! Zafira will hear of it before you reach the gate.', '{Goods}! Into the shade with it. The shade is the good end of the pad.', 'You carried {goods} through all that, and the sand did not get any.'],
          away: ['The dunes moved. Your place did not. I saw to it.', 'Four new dunes. I gave one of them your name. It does not stay put either.', 'I swept every day. It is a way of looking up.'],
          sector: ['The caravans have a new song. You are in the second verse.', 'It is so quiet out there now, they say, you could hear a broom.', 'The riders filled my jar to the brim for that sector. Here, that is a medal.'],
          deep: ['There is dust on you older than our sea. Where does one find that?', 'She smells of cold. Real cold. Stand there a moment, would you? Lovely.', 'What do they sweep, out where there is nothing? Nothing? Sounds restful.'],
          station: ['{v}. The caravans talk about it at night. Now I know somebody who was there.', 'Who sweeps the pad at {v}? You looked, I hope. I would have.', '{v}! Somebody there has a broom, too. I think of them now and then.'],
        },
      },
      farmer: {
        keepsake: ['Nadia\'s blue cup', 'In the dry year we all drank from this, one mouthful each. Nobody ever cheated.', 'Whoever drinks from it belongs to us. You may also just look at it.'],
        gives: ['I mix Fertilizer in the cool of the evening, and I mix too much. Some mornings one will be at your door.', 'Dry beds bother me. When you land, up to eight of yours will have had their water.'],
        news: {
          away: ['Your beds are where you left them. A bed has more patience than a well.', 'I looked over your fence at dawn, and once more at dusk. It is a nice walk.'],
          harvest: ['Your first harvest, out of sand. Put one in the shade and look at it for a while.', 'So the ground here likes you. It took two years before it liked me.'],
          hurt: ['Water first. Then you can tell me. No, water first.', 'Tarq says she is more wind than ship. Sit down. The shade is deep just here.'],
          animal: ['{v} drank half a trough, and thanked me with a very long look.', '{v} knows where the shade will be before the sun does. I follow {v} now.'],
          order: ['You sent an order out of a desert. Say that aloud once. It sounds good.', 'Most of that crate was water, if you think about it. Well carried.'],
          house: ['More walls, more shade. That is how we measure a house here.', 'A new room! Sleep in whichever one the noon cannot find.'],
          lost: ['The sand gets everything here, sooner or later. It did not get you. Drink this.', 'I filled the big jug for you. Drink it all. Then I will fill it again.'],
          cargo: ['{Goods} from {from}. Just think how much rain went into that.', 'Let me smell the {goods}. Yes. That is what a wet morning is like.'],
        },
      },
      smith: {
        keepsake: ['Gorm\'s old hand', 'My first metal hand. It only ever did one thing well, and that was waving.', 'Put it where it can wave at whoever comes in. Family gets a wave.'],
        gives: ['10% less gold for you at the forge. Shake on it. Other hand. That one pinches.', '20% off now. I would give you an arm as well, but you have seen what they are like.'],
        news: {
          hurt: ['Your ship lost some pieces? So did I. We both got better ones.', 'Found a bit of your hull by the road. Can I keep it? My wall needs a patch.'],
          ship: ['A {v}. Good parts. I mean, good ship. That is habit.', 'I shook hands with your {v}. With the metal hand. It seemed polite.'],
          lost: ['She is parts now. Parts are never the end of it. You are whole, that is the thing.', 'I drank one to her with the good hand, and one to you with the better one.'],
          house: ['If your new wall squeaks, it was a hatch once. Be nice to it.', 'Your place has fewer bits of wreck in it than mine. I can help with that.'],
          deep: ['Out there the wrecks just float? No sand on them? That is a shop without walls.', 'My arm gets cold when you fly that far. The metal one. Explain that.'],
          outpost: ['An outpost! Is any of it loose? I am only asking.', 'You hold another one. I sent them a bag of bolts. Every place is short of bolts.'],
          ring: ['The ring from {v} fits no finger of mine. And I have two kinds.', 'I held that ring to the grinder. The grinder stopped. Never saw it do that.'],
          job: ['{v} says you were a great help. Nobody says that about my help.', 'You did a job for {v}? The town runs smoother. I can hear it in the bolts.'],
        },
      },
      trader: {
        keepsake: ['a caravan bell', 'From the first animal I ever led over the dunes. She had terrible manners.', 'When the last bell comes in, everybody is home. Hang it up. Then we always are.'],
        gives: ['For you, 10% better, and no haggling. I will miss the haggling. We can pretend.', '20%! My grandmother is turning in her grave. She is also smiling.', '30%! There. Now take it and go, before I weep on the merchandise.'],
        news: {
          cargo: ['{Goods}! From {from}! I dreamed of this, and in the dream I paid double. So.', 'Do not unwrap the {goods} in the sun! In here. Slowly. Double, yes, double.'],
          order: ['You filled an order right under my nose. I bow. Not low, but I bow.', 'Your order crossed the dunes by night, with bells on. I could not sleep for pride.'],
          ship: ['A {v}! I knew a prince with less. The prince also flew worse.', 'Walk once round the {v} with me. Slowly. People are watching. Good.'],
          station: ['{v}! I have a cousin there. I have a cousin everywhere, but that one is real.', 'And did they haggle at {v}, or did they simply name a price? Barbarians.'],
          away: ['I told six travellers you were my best customer. Five of them bought something.', 'Come in, come in! That is still your cushion. Nobody else may sit there.'],
          outpost: ['An outpost is only an inn that has not met its cook yet. Think about it.', 'Another outpost! Your name is on my map so often, it looks like a pattern.'],
          level: ['Level {v}! I told the caravan I taught you. Please do not correct me.', 'Level {v}, they say. I say: the kind of pilot one names a carpet after.'],
          sector: ['The caravans fly with all their lamps lit now, singing badly. Your doing!', 'That sector was a wall. Now it is a door, and I have so much to carry through it.'],
        },
      },
      leader: {
        keepsake: ['the marshal\'s spare star', 'They gave me two, in case I lost one. I never did. So this one has been waiting.', 'You do not have to arrest anybody. It only means that all of Sorn stands behind you.'],
        gives: ['An order is an order. But you may trade one in, once a day. Marshal\'s word.', 'My jobs pay you half as much again from here on. I pay for quiet, and you bring it.'],
        news: {
          sector: ['One sector, no more trouble in it. I could not have put it shorter myself.', 'Another quiet sector. If you keep this up, I will have to learn the guitar.'],
          job: ['{v} gave a statement about you. All of it good. I had to sharpen the pencil.', 'Heard about {v}. I have a list of people who make trouble. I took a new sheet for you.'],
          town: ['Somebody stood staring at the {v} for an hour. I let them off. It was me.', 'No incidents at the {v}. One old man smiled. I made a note.'],
          outpost: ['You hold an outpost now. If it gives you any lip, send it to me.', 'Another outpost. Hang a hat inside the door. Then everybody knows it is taken.'],
          order: ['An order out of Sorn, and it got there whole. That is how a town gets a good name.', 'Delivered, signed, and nobody arrested. That is my whole idea of trade.'],
          house: ['I walked past your house on patrol. Bigger inside, I hear. Nothing suspicious.', 'You keep adding rooms. Good. People who mean to run off do not do that.'],
          lost: ['I have closed the case of the missing pilot. Found: here. Condition: standing.', 'My hat is off to you. It does not come off for much. The wind, mostly.'],
          level: ['Pilot level {v}. I tried flying once. The fence still shows where.', 'Level {v}. I would not want to have to chase you. I do not say that to many.'],
        },
      },
      child: {
        keepsake: ['Bo\'s best kite', 'This one went the highest of all! It came back with a bit of cloud on it! It dried.', 'It is for your wall, for days with no wind. Then it can rest, and be with family.'],
        gives: ['My kite saw something! Kites see a lot! It told me where, and I put it on your map!', 'My kite found ANOTHER one! We have a system now! Look at your map!'],
        news: {
          ship: ['A {v}! Can it pull a kite? A REALLY big kite? With me on it?', 'Your new ship made a wind, and my kite went up by itself! Do it again!'],
          hurt: ['Your ship has holes like my kite! You need paper and glue! I have both!', 'Was it a monster or was it rocks? If it was rocks, say monster.'],
          animal: ['{v} let me sit on top! I could see over everything! I saw my own house!', 'I told {v} about the sea. {v} looked right at where it was. I think {v} KNOWS.'],
          station: ['Is there wind at {v}? No WIND? Then how do the kites stay up?', '{v}! I drew it on my kite, so the kite can say it has been there.'],
          ring: ['Is that the ring from {v}? I looked through it! It was all the same, but ROUND!', 'Another ring! Can my kite have one for its tail? When you have too many?'],
          deep: ['If I had a very, very long string, could my kite go out as far as you?', 'Is there sand out there? There is sand EVERYWHERE, so I think there is.'],
          sector: ['You made the whole sector be nice? Did you shout? Reyes never shouts. She just looks.', 'We played sector in the sand, and I won, because I was you!'],
          cargo: ['I looked in your crate! {Goods}! And sand! There is sand in EVERYTHING here!', 'From {from}! In a BOX! Can you bring some of their weather, too?'],
        },
      },
      elder: {
        story: [['My grandmother remembered the sea. She said it left politely, a step a year.', 'The last of it was seen near {v}. I will mark it for you. Take a shell, if there is one.'], ['A caravan got lost here for a whole summer, and nobody in it was sorry.', 'They made their camp at {v}. They say the kettle is still warm. It is not. But go and look.']],
        keepsake: ['Hessa\'s sea shell', 'Hold it to your ear. That is the sea that was here. She left it so we could ask after her.', 'I have listened every night of my life. I know it by heart now. You take a turn.'],
        news: {
          lost: ['The sea left us her ships, too. They lie very peacefully. Come, sit, have some fruit.', 'When the water went, my people stood about for a day. Then somebody planted something.'],
          ring: ['The ring of {v}. My grandmother wore a shell on a string, and swore it was one of those.', 'Another ring. They are like waves. One is never all of it.'],
          away: ['You were out with the tide. I know there is no tide. It is a way of saying it.', 'I ate the cactus fruit I had put by for you. Then I picked you a better one.'],
          hurt: ['That ship shows her ribs now, like the old bones on the flats. Handsome, I think.', 'A scratched hull is like a coast. One could tell stories all the way along it.'],
          harvest: ['Your first harvest. We had fish here once, and now we have you. I call that fair.', 'Taste it slowly. There is a little salt in it. That is the sea, saying well done.'],
          station: ['So you know {v} now. I knew a sailor who only saw its harbour, and still told the tale for years.', 'Did {v} smell of anything? A place ought to. Ours still smells of low water.'],
          house: ['In one of your rooms you will hear the sea. It takes some years. Leave a chair there.', 'My mother said a house is a boat that likes where it is. Yours must like it here.'],
          level: ['Level {v}. We judged a sailor by how well the others slept. We sleep very well.', '{v}? Is that high? It sounds high. I will tell the others it is high.'],
        },
      },
      grower: {
        keepsake: ['Sumi\'s little cactus', 'It grew in the shadow of a big one and never asked for anything. I know how that is.', 'It needs a spoon of water a month, and somebody to say good evening to. That is you.'],
        gives: ['I found one dune bean too many in my pocket. It seems to happen every day. It is yours.', 'It is two beans too many now. I have stopped pretending. They are for you.'],
        news: {
          cargo: ['{Goods} from {from}. I think the roots are short there. They have it easy.', 'May I bury a bit of the {goods}? Just to see what the sand makes of it.'],
          harvest: ['I saw your first harvest. I did not want to disturb. I stood behind a cactus and was glad.', 'What you picked was twice as long under the ground. Nobody sees that part. I do.'],
          away: ['The grove had one flower. It lasted a night. I can tell you about it, if you like.', 'Nothing hurries in the sand. You are just in time for whatever it is.'],
          animal: ['{v} eats cactus with the spines on, and looks at me as if I were the odd one.', '{v} and I stood in the grove this morning. We did not say much. It was a good talk.'],
          town: ['It is a little louder by the {v} now. I went anyway. It was nice. Then I went home.', 'I left a small cactus by the {v}. If anybody asks, it grew there.'],
          ship: ['Your {v} landed and all the beans shook. They like a surprise now and then.', 'I have never seen a thing as big as that {v} sit down so gently.'],
          order: ['I saw your crate go. I thought: there goes a bit of our cool sand, out into the world.', 'Your crate stood by my grove a minute. A lizard sat on it, as proud as if it had packed it.'],
          lost: ['I did not know what to say, so I brought fruit. The spines are off.', 'A cactus can lose all it has above the ground, and it comes up again. I thought of you.'],
        },
      },
      wanderer: {
        keepsake: ['Ravel\'s walking stick', 'It has walked every dune twice. It used to be longer. So did the dunes.', 'I walk lighter without it. And now there is a door I know, because my stick is there.'],
        gives: ['The dunes give me things, and I have no pockets. Some mornings two of something will be at your door.', 'A dune moved over, and there was ore. I will put one with the rest, for you.'],
        news: {
          job: ['{v} smiles these days. I asked the dunes why. The dunes said your name.', 'You carry things for {v}. I carry nothing. Between us it evens out.'],
          station: ['{v}. Does it stay where it is? Strange habit, for a place.', 'You have stood in {v}. I have only stood in its light. It is good light.'],
          deep: ['Past the last light? Good. I always wondered who makes the tracks out there.', 'The further one goes, the quieter one talks. I notice it in you. It suits you.'],
          away: ['I walked a circle while you flew. It came out as a spiral. I was thinking.', 'The wind took your footprints by evening. I made you some new ones, to the door.'],
          hurt: ['A dune loses one side every day. By night it has another. So will she.', 'The desert chews on things it likes. Space does too, it seems.'],
          ring: ['A ring from {v}. Like a good walk. You end where you began, only different.', 'Another ring. I drew one in the sand beside it. Mine was gone first.'],
          cargo: ['{Goods} from {from}. That crate has seen more sky than I have. I raised my hat.', 'You walk in with {from} under your arm. I once carried a dune home. In both boots.'],
          town: ['I came in from the sand and there was the {v}. So I went out and came in again.', 'The dunes asked about the {v}. I said: that one stays. They did not understand.'],
        },
      },
    },
    dusk: {
      dock: {
        keepsake: ['the first pad lamp', 'The lamp I had out for you the first time you landed. I changed the wick. Nothing else.', 'Put it in your window. Then I can see from here that my family is home.'],
        first: 'First time on Dusk? Small steps. The plates are friendlier than they look.',
        greet: ['Lamps saw you first, then I did. Welcome.', 'Clean landing. Not a crack in the ice.', 'Come in out of the dark. The stove is lit.'],
        gives: ['I rubbed the frost off your ship and then I kept rubbing. You can see the lamps in her now.', 'Tea with too much sugar, each time you land. You will walk faster, and it keeps till bedtime.'],
        news: {
          lost: ['You are cold, and you are here. The second one matters. There is tea.'],
          hurt: ['She came in sparking. Pretty, over the snow. I will close her up tonight.'],
          ship: ['A {v}. I will warm her lines myself, the first night.'],
          cargo: ['{Goods}! Something from {from}, out here. Rurik will want to hold them.'],
          away: ['I left the pad lamps on. No reason. They look nice.'],
          sector: ['A whole sector gone quiet. Warden Vale read it out twice.'],
          deep: ['You have been where it is darker than here. I did not know there was such a place.'],
          station: ['You saw {v}? I hear they have daylight there. What do they do with it all?'],
        },
      },
      farmer: {
        gives: ['When I cannot sleep I make Fertilizer. The nights are long. Some mornings one will be at your door.', 'When you land, I will have watered your dry beds. Up to eight. Then I lie down again.'],
      },
      smith: {
        gives: ['My forge takes 10% less gold from you. And come closer to the fire. The fire is for everybody.', '20% less. Thirty years, and I never said that to anybody. Did it sound right?'],
      },
      trader: {
        gives: ['10% better, for you. It will not last. I say that about everything. It will last.', '20% now. I have a soft spot, somewhere under the furs. You found it.', '30%. If the stove hears of this, it will want a discount too.'],
      },
      leader: {
        gives: ['If an order does not suit you, I give you another for it. One a day. The night is long enough.', 'My jobs pay you half as much again now. You do them as if the lamps were yours. They are.'],
      },
      child: {
        gives: ['The motes showed me something! I went right up to it and did NOT dig! It is on your map!', 'My sled went too far, and there was ANOTHER one! It is on your map! Do not tell Vale!'],
      },
      elder: {
        story: [['We were nine lanterns in the snow, that first winter. We counted them every evening, out loud.', 'One stood by {v}, all by itself, and it never went out. Here, I will put it on your map.'], ['There was a man who taught the wind a tune. It only learned the first half.', 'You can hear it by {v} on a still night. He would be pleased if you hummed the rest.']],
      },
      grower: {
        gives: ['Every day one turnip seed jumps out of the tray. I think it wants to go with you.', 'Two of them a day now. The seeds have been talking. They all want to live at yours.'],
      },
      wanderer: {
        gives: ['At night one finds things, more than one can carry. Some mornings I will leave two of them at your door.', 'There was ore under the snow, still warm. I will leave one with the rest.'],
      },
    },
    vesper: {
      dock: {
        keepsake: ['Cal\'s braided vine', 'It grew round your landing leg one night. I did not cut it. I braided it.', 'It still flowers, once a year. It has chosen its family, and so have I.'],
        first: 'Welcome to Vesper. If something green holds on to your boot, just ask it nicely.',
        greet: ['Pad is clear. The vines and I had words.', 'Good landing. The canopy closed right behind you.', 'Down in one piece, and dry. That is rare here.'],
        gives: ['I polished your ship. I also had to peel her. She had started to flower.', 'Hot leaf tea when you land. I do not know which leaf, but you will walk faster all day.'],
        news: {
          lost: ['You walked off that pad on your own feet. Best thing I saw all week.'],
          hurt: ['A vine has started on that hole already. I will be quicker than the vine.'],
          ship: ['A {v}! The whole garrison found a reason to walk past.'],
          cargo: ['{Goods} from {from}! Mirela is already on her way. I can hear the coins.'],
          away: ['The jungle tried to have your pad. I said it was taken.'],
          sector: ['The garrison stood up for you. A whole sector. Even the captain smiled, nearly.'],
          deep: ['Nothing grows on that hull. You have been very far out.'],
          station: ['{v}! Do they have trees there? No? What do they listen to at night?'],
        },
      },
      farmer: {
        gives: ['Everything rots so nicely here. I have Fertilizer for ten. Some mornings one will be at your door.', 'When you land I will have looked for dry beds, up to eight. There never are any. I look anyway.'],
      },
      smith: {
        gives: ['Took 10% of the gold off, for you. Clean cut. You will not feel a thing.', '20% off. Same blade, deeper cut. I measured twice for you.'],
      },
      trader: {
        gives: ['For you, 10% better. The fortress does not know. I am the fortress.', '20%. I took a wall down for that. A small one. An inner one.', '30%. There are no walls left. Buy something, I feel a draught.'],
      },
      leader: {
        gives: ['You may exchange one order a day. I shall be facing the jungle while you do it.', 'Half as much again for every job you do for me. That is an order. My favourite so far.'],
      },
      child: {
        gives: ['I followed a vine to its end, and there was something there! I measured how far! It is on your map!', 'Another secret! Forty nine hands from the last tree! It is on your map, very exactly!'],
      },
      elder: {
        story: [['The crystals hummed before we came. We thought it was the ship. We took the ship apart. It was not the ship.', 'It was loudest by {v}. I will draw it on your map. Stand still when you get there.'], ['A tree here let me sleep in it once, for a week. I never learned its name, and it never asked for mine.', 'It showed me the way to {v}. I will show you.']],
      },
      grower: {
        gives: ['A grape seed for you, every day you pass. I would only spit it out otherwise.', 'Two seeds a day now. One from the left vine, one from the right. It keeps the peace.'],
      },
      wanderer: {
        gives: ['I pick things up on patrol, more than I need. Some mornings there will be two of a thing at your door.', 'There is ore on the far bank. Nobody there wants it. One goes with the rest, for you.'],
      },
    },
    selene: {
      dock: {
        keepsake: ['a footprint in glass', 'Your first step on my pad. I poured glass into it before the dust could move.', 'They keep for ever, up here. So does family. Here.'],
        first: 'First time on Selene? Take small steps. The big ones go further than you think.',
        greet: ['Soft landing. Hardly any dust. Thank you for that.', 'Seals are green. Welcome in.', 'Dust is down, lights are up. Come on in.'],
        gives: ['I vacuumed your ship. Then I buffed her. There was time. There is always time up here.', 'There is cocoa in the lock when you land. In a real cup. You will walk faster all day, so hold on.'],
        news: {
          lost: ['Vitals good. Pilot good. That is the whole list. Welcome in.'],
          hurt: ['I count eleven holes, and one pilot. The pilot is the part we cannot print.'],
          ship: ['A {v}. I have cleaned my visor to look at her.'],
          cargo: ['{Goods} from {from}! Fresh! Okoro is going to need to sit down.'],
          away: ['Your footprints are still by the pad. They keep, up here.'],
          sector: ['We watched the sector go quiet on the big screen. Somebody cheered. It was me.'],
          deep: ['Your log goes off the end of our chart. We are printing a longer one.'],
          station: ['{v}! We can see it from the dome on a good night. Now I will wave.'],
        },
      },
      farmer: {
        gives: ['Nothing is wasted up here, so there is Fertilizer. Some mornings one will be at your door.', 'I set up a pump. When you land, up to eight of your dry beds are wet. It is a small pump.'],
      },
      smith: {
        gives: ['10% off the gold. I drilled a small hole in the price. Some ran out.', '20%. Went deeper. There was still something there. With friends there usually is.'],
      },
      trader: {
        gives: ['10% better, for friends. I moved a comma. Nobody reads the commas.', '20%. The freighter has sent me a question about it. I have sent a question back.', '30%. It comes out of my own pocket. My suit has eleven. I had to look for it.'],
      },
      leader: {
        gives: ['One order a day may be exchanged. There was a vote. I was the vote.', 'From now on my jobs pay you half as much again. I checked twice. The dome still holds.'],
      },
      child: {
        gives: ['I jumped really high and saw something behind a rock! It is on your map! Nobody else knows!', 'I jumped even HIGHER and there was one more! It is on your map! My knees are fine!'],
      },
      elder: {
        story: [['Three tents and a drill, and the first thing we built was a table. You need somewhere to put your elbows.', 'The evening it was done we walked out to {v} and sat down in the dust, all three of us. I will mark it for you.'], ['We had one record and no player. So one of us sang it. Every evening, scratches and all.', 'He sang best out by {v}. No air, no sound. We clapped anyway. Go and see it.']],
      },
      grower: {
        gives: ['I dropped a dome berry seed. It is still falling. Catch it, it is yours. One every day.', 'I drop two now. On purpose. I like to watch you catch them.'],
      },
      wanderer: {
        gives: ['I bring home samples and run out of shelf. Some mornings there will be two of a kind at your door.', 'The far crater has ore. I logged it all, and pocketed one. It goes with the rest, for you.'],
      },
    },
  },
};
