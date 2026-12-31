// neighbours.js — what the people of the worlds say about the player: data only. overworld.js finds out what is new (notice) and who says it.
//
//   PLACES    the nine places in life, in the order of a world's people
//   SHARED    { kind: what stands in the Friends tab once it was talked about }. The kinds of news: overworld.js, notice()
//   WORLDS    { world: { place: {
//     news    { kind: [line, ...] }: what this person notices, the first kind before the second. Told the first time it is the first line, then the next
//     greet   [line, ...], dock hand only: called over on landing when there is nothing new
//     first   the same on the very first landing
//     now     [[n, job, line], ...]: line n of their small talk (CONTENT in overworld.js) once that job is done
//   } } }
// In a line: {v} the name of what is new (the ship, the station, the animal, the building, who the job was for), and of goods from another
// world {goods}, {Goods} and the world they are {from}.
// How they talk: they are glad, or they are busy. Nobody asks where the player was, blames, warns, hurries, or speaks of money after a lost ship.
const NEIGHBOURS = {
  PLACES: ['farmer', 'smith', 'trader', 'leader', 'child', 'elder', 'dock', 'grower', 'wanderer'],
  SHARED: {
    lost: 'the ship you lost', hurt: 'the day you came in full of holes', ship: 'your {v}', level: 'pilot level {v}', sector: 'the sector you cleared', outpost: 'the outpost you won',
    station: 'your trip to {v}', deep: 'how far out you have been', cargo: 'the {goods} from {from}', away: 'your long flight', order: 'the order you filled', job: 'what you did for {v}',
    harvest: 'your first harvest', house: 'your bigger house', animal: '{v} in your barn', town: 'the {v}', ring: 'the ring from {v}',
  },
  WORLDS: {
    mira: {
      dock: {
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
    // The other worlds so far: their dock hand, a line a thing, and small talk that a job has changed.
    cinder: {
      dock: {
        first: 'First time on Cinder? Boots on, and walk like you mean it.', greet: ['Plates are hot. You are welcome all the same.', 'Good landing. The ash hardly moved.', 'Down safe. The forge heard you, I think.'],
        news: {
          lost: ['You are standing on my pad. That is all I wanted to see today.'], hurt: ['Seen worse go into the forge and come out singing. Leave her here.'], ship: ['A {v}. She will look good in this light.'], cargo: ['{Goods}, uncooked! Quick, before the plates get them.'],
          away: ['Your spot is still warm. Everything is, here, but yours I looked after.'], sector: ['The foundry blew the whistle for you. A whole sector. They never blow it.'], deep: ['That soot is not ours. You have been a long way out.'], station: ['{v}! They get our beams there. Did you see any? Were they straight?'],
        },
      },
      wanderer: { now: [[1, 'c_beams', 'New beams under the bridge. Ashra stands on it now and looks pleased.']] },
    },
    sorn: {
      dock: {
        first: 'Welcome to Sorn. The sand gets in everything. You will like it.', greet: ['Set down like a feather. The dunes did not even look up.', 'Pad is swept. That is the third time today.', 'Good wind for landing. Come into the shade.'],
        news: {
          lost: ['Sit in the shade. Drink something. You are here, and that is the good news.'], hurt: ['Half of Sorn is built out of ships like that. Yours I will mend.'], ship: ['A {v}! No sand in her yet. Let me enjoy that for a moment.'], cargo: ['{Goods} from {from}! Zafira will hear of it before you reach the gate.'],
          away: ['The dunes moved. Your place did not. I saw to it.'], sector: ['The caravans have a new song. You are in the second verse.'], deep: ['There is dust on you older than our sea. Where does one find that?'], station: ['{v}. The caravans talk about it at night. Now I know somebody who was there.'],
        },
      },
    },
    dusk: {
      dock: {
        first: 'First time on Dusk? Small steps. The plates are friendlier than they look.', greet: ['Lamps saw you first, then I did. Welcome.', 'Clean landing. Not a crack in the ice.', 'Come in out of the dark. The stove is lit.'],
        news: {
          lost: ['You are cold, and you are here. The second one matters. There is tea.'], hurt: ['She came in sparking. Pretty, over the snow. I will close her up tonight.'], ship: ['A {v}. I will warm her lines myself, the first night.'], cargo: ['{Goods}! Something from {from}, out here. Rurik will want to hold them.'],
          away: ['I left the pad lamps on. No reason. They look nice.'], sector: ['A whole sector gone quiet. Warden Vale read it out twice.'], deep: ['You have been where it is darker than here. I did not know there was such a place.'], station: ['You saw {v}? I hear they have daylight there. What do they do with it all?'],
        },
      },
    },
    vesper: {
      dock: {
        first: 'Welcome to Vesper. If something green holds on to your boot, just ask it nicely.', greet: ['Pad is clear. The vines and I had words.', 'Good landing. The canopy closed right behind you.', 'Down in one piece, and dry. That is rare here.'],
        news: {
          lost: ['You walked off that pad on your own feet. Best thing I saw all week.'], hurt: ['A vine has started on that hole already. I will be quicker than the vine.'], ship: ['A {v}! The whole garrison found a reason to walk past.'], cargo: ['{Goods} from {from}! Mirela is already on her way. I can hear the coins.'],
          away: ['The jungle tried to have your pad. I said it was taken.'], sector: ['The garrison stood up for you. A whole sector. Even the captain smiled, nearly.'], deep: ['Nothing grows on that hull. You have been very far out.'], station: ['{v}! Do they have trees there? No? What do they listen to at night?'],
        },
      },
    },
    selene: {
      dock: {
        first: 'First time on Selene? Take small steps. The big ones go further than you think.', greet: ['Soft landing. Hardly any dust. Thank you for that.', 'Seals are green. Welcome in.', 'Dust is down, lights are up. Come on in.'],
        news: {
          lost: ['Vitals good. Pilot good. That is the whole list. Welcome in.'], hurt: ['I count eleven holes, and one pilot. The pilot is the part we cannot print.'], ship: ['A {v}. I have cleaned my visor to look at her.'], cargo: ['{Goods} from {from}! Fresh! Okoro is going to need to sit down.'],
          away: ['Your footprints are still by the pad. They keep, up here.'], sector: ['We watched the sector go quiet on the big screen. Somebody cheered. It was me.'], deep: ['Your log goes off the end of our chart. We are printing a longer one.'], station: ['{v}! We can see it from the dome on a good night. Now I will wave.'],
        },
      },
    },
  },
};
