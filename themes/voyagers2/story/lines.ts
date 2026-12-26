/**
 * Space Voyagers II: the words. Each cue has variants; a variant is an
 * exchange (one line or several, by different speakers). Capitals, at most
 * 96 characters, three rows of 34 (`tests/voyagers2-story.test.mjs` holds
 * that). Voices: DESIGN.md "Who talks", `nova/docs/story.md` "Voice".
 * Where a cue is said by a seat (`by` in `cues.ts`), give a variant for Rex
 * and one for Nova.
 */
import type { CueId, Exchange } from './cues.ts'

const rex = (text: string, mood?: string) => ({ who: 'rex' as const, text, mood })
const nova = (text: string, mood?: string) => ({ who: 'nova' as const, text, mood })
const mei = (text: string, mood?: string) => ({ who: 'mei' as const, text, mood })
const nonna = (text: string, mood?: string) => ({ who: 'nonna' as const, text, mood })
const dougie = (text: string, mood?: string) => ({ who: 'dougie' as const, text, mood })
const mascot = (text: string, mood = 'rat') => ({ who: 'mascot' as const, text, mood })
const marge = (text: string, mood?: string) => ({ who: 'marge' as const, text, mood })
const ridley = (text: string, mood?: string) => ({ who: 'ridley' as const, text, mood })
const duo = (text: string, mood?: string) => ({ who: 'duo' as const, text, mood })
const parm = (text: string, mood?: string) => ({ who: 'parmesan' as const, text, mood })

export const LINES: Record<CueId, readonly Exchange[]> = {
  launch: [
    [mei('DEEP DISH TO CALZONE. DECK IS CLEAR. PATROL, THREE NAV POINTS. DO NOT EAT THE CARGO.'),
      nonna('AND COME BACK HUNGRY. I MADE TOO MUCH.')],
  ],
  launched: [
    [rex('CALZONE IS AWAY! NOVA, YOU COMFY BACK THERE?'), nova('THERE IS A PEPPERONI IN MY SEAT.', 'eyeroll'), rex('THAT IS MY EMERGENCY PEPPERONI.', 'sheepish')],
    [nova('WE ARE OUT. TRY NOT TO HIT THE OVEN THIS TIME.'), rex('ONE TIME!', 'sheepish')],
  ],
  autopilot: [
    [rex('AUTOPILOT ON. I AM GOING TO CLOSE MY EYES FOR ONE SECOND.'), nova('YOU ARE NOT FLYING. IT IS FINE.')],
    [nova('TAPE IS ROLLING. THE NAVIGATOR HUMS IN B FLAT.'), rex('IT IS PLAYING OUR SONG.', 'cheerful')],
    [rex('YOU KNOW WHAT GOES GREAT WITH SPACE? A MEATBALL SUB.', 'eating'), nova('YOU ARE EATING ONE.', 'eyeroll')],
    [nova('NAV POINT IN THIRTY. HEADPHONES OFF.'), rex('MINE OR YOURS?')],
  ],
  arrive: [
    [mei('CONTACTS AT THE NAV POINT. FRANCHISE. THEY ARE SINGING.', 'excited')],
    [mei('BANDITS AHEAD. THEY HAVE SEEN YOU. THEY ARE WAVING.')],
    [mascot('PIZZA THE HUT, PIZZA THE HUT, NOW ON EVERY ORBIT, WHAT?')],
  ],
  home: [
    [mei('CALZONE, A HOUND IS ON THE DEEP DISH! IT IS LINING UP A TORPEDO ON THE OVEN!', 'excited'),
      nonna('NOBODY TOUCHES MY OVEN.', 'stern')],
  ],
  landing: [
    [mei('CALZONE, YOU ARE CLEARED. MIND THE OVEN DOOR. IT IS HOT.'), nonna('WIPE YOUR FEET.')],
  ],
  won: [
    [nonna('GOOD. NOW YOU EAT.'), mei('DELIVERED. ON TIME. MOSTLY.')],
  ],
  lost: [
    [nonna('YOU CAME HOME. THAT IS SOMETHING. SIT DOWN.', 'stern')],
  ],
  eject: [
    [rex('EJECT! EJECT! GRAB THE PIZZA!', 'worried')],
    [nova('WE ARE DONE. POD. NOW.', 'angry')],
  ],
  carrierLost: [
    [mei('THE DEEP DISH IS HIT BAD! ALL HANDS TO THE PODS!', 'excited')],
  ],
  convoyLost: [
    [mei('WE LOST ONE. SHE IS OUT. CREW IS SAFE.')],
  ],
  'spawn-rat': [
    [mei('THOSE ARE RATS. LIGHT FIGHTERS, SHAPED LIKE A SLICE. FAST, FLIMSY. AIM AT THE DIAMOND.'),
      rex('THEY ARE SHAPED LIKE A SLICE?', 'cheerful')],
  ],
  'spawn-bear': [
    [mei('A BEAR. MEDIUM FIGHTER, TWO MISSILES. WHEN IT LOCKS, THE BACK SEAT DROPS A DECOY.')],
  ],
  'spawn-gorilla': [
    [mei('GORILLA. HEAVY, SLOW, A TAIL GUN. COME AT IT FROM THE SIDE, NOT FROM BEHIND.')],
  ],
  'spawn-hound': [
    [mei('A HOUND. TORPEDO BOMBER. IT GOES FOR THE SHIP, NOT FOR YOU. KILL IT FIRST.', 'excited')],
  ],
  swap: [
    [rex('SWAP! WATCH THE ELBOWS!'), nova('THAT WAS MY FACE.', 'angry')],
    [nova('CHANGING SEATS. DO NOT TOUCH ANYTHING.'), rex('I AM TOUCHING EVERYTHING.', 'sheepish')],
    [rex('YOUR SEAT IS WARM. NICE.'), nova('FLY.', 'eyeroll')],
    [nova('SCOOT.'), rex('SCOOTING.')],
  ],
  behind: [
    [nova('SIX O CLOCK. HE IS MINE.', 'smirk')],
    [nova('ONE ON OUR TAIL. I SEE HIM.')],
    [rex('UH, SOMEBODY IS BEHIND US. WITH A FACE.', 'worried')],
    [rex('BANDIT ON OUR SIX! I GOT HIM. PROBABLY.')],
  ],
  decoy: [
    [nova('DECOY OUT.')],
    [rex('DECOY! GO CHASE THAT, BUDDY!')],
  ],
  missileIn: [
    [nova('MISSILE. HOLD STILL. NO, DO NOT HOLD STILL.', 'angry')],
    [rex('MISSILE! MISSILE! TURN! OR BURN! OR BOTH!', 'worried')],
  ],
  locked: [
    [nova('LOCKED. SAY CHEESE.', 'smirk')],
    [rex('GOT HIS PICTURE! SEND IT!', 'cheerful')],
  ],
  kill: [
    [nova('GOOD.')],
    [nova('THAT IS ONE.', 'smirk')],
    [nova('SCRATCH ONE SINGING ROBOT.', 'smirk')],
    [rex('NICE! THAT IS A SLICE!', 'cheerful')],
    [rex('HIS HEAD CAME OFF! ON A SPRING!', 'cheerful')],
    [rex('EXTRA CRISPY! TELL NONNA!', 'cheerful')],
  ],
  turretKill: [
    [nova('GOT ONE BACK HERE.', 'smirk')],
    [nova('BACK SEAT SENDS ITS REGARDS.', 'smirk')],
    [rex('I GOT ONE! I GOT ONE BACK HERE!', 'cheerful')],
    [rex('NOBODY TAILGATES THE CALZONE!', 'cheerful')],
  ],
  playerTurretKill: [
    [rex('NICE SHOOTING BACK THERE!', 'cheerful')],
    [rex('WHOA! YOU LEFT NOTHING BUT CONFETTI!', 'cheerful')],
    [nova('NOT BAD. FOR A PASSENGER.', 'smirk')],
    [nova('CLEAN SHOT. KEEP THE TAIL CLEAR.', 'smirk')],
  ],
  shieldsDown: [
    [nova('SHIELDS ARE GONE. STOP GETTING SHOT.', 'angry')],
    [rex('SHIELD IS DOWN! I CAN SMELL SPACE!', 'worried')],
  ],
  hurting: [
    [nova('WE ARE LEAKING. FLY LIKE YOU MEAN IT.', 'angry')],
    [rex('THINGS ARE FALLING OFF. IMPORTANT THINGS.', 'worried')],
  ],
  navClear: [
    [nova('CLEAR. AUTO IS LIT.')],
    [rex('ALL CLEAR! AUTO LIGHT IS ON. AUTO LIGHT IS MY FRIEND.')],
  ],
  autoTeach: [
    [mei('SKY IS CLEAR. HIT AUTO AND THE TAPE FLIES YOU TO THE NEXT NAV POINT.')],
  ],
  'order-attack': [
    [mei('NO WINGMEN OUT THERE. JUST YOU TWO AND THE VALVES.')],
  ],
  'order-form': [
    [mei('YOU ARE FLYING SOLO ON THIS ONE, CALZONE.')],
  ],
  'order-wall': [
    [mei('NO WINGMEN ON STATION FOR A SHIELD WALL. HOLD STEADY!')],
  ],
  'order-help': [
    [mei('NO WING ON STATION. YOU HAVE EACH OTHER.', 'excited')],
  ],
  'order-attack-dougie': [
    [dougie('BREAKING! GOING HUNTING!', 'eager')],
    [dougie('FLAMES ON THE MOPED! WATCH THIS!', 'eager')],
  ],
  'order-form-dougie': [
    [dougie('COMING BACK! WAIT FOR ME!', 'eager')],
    [dougie('ON YOUR WING LIKE MELTED CHEESE!', 'eager')],
  ],
  'order-wall-dougie': [
    [dougie('SHIELD WALL! TUCKING IN TIGHT LIKE A GARLIC KNOT!', 'eager')],
    [dougie('MOPED SHIELD WALL! MY FLAMES WILL BLOCK THEM!', 'eager')],
  ],
  'order-help-dougie': [
    [dougie('HANG ON, I AM COMING!', 'eager')],
    [dougie('EYES OFF THE CALZONE, ROBOTS!', 'eager')],
  ],
  'order-attack-marge': [
    [marge('TEN-FOUR, SWEETIE. PUTTING THE HAMMER DOWN.')],
    [marge('BIG RIG ROLLING IN. CLEAR THE LANE.', 'spooky')],
  ],
  'order-form-marge': [
    [marge('TUCKING IN ON YOUR FLANK. CONVOY STYLE.')],
  ],
  'order-wall-marge': [
    [marge('SHIELD WALL UP! NOBODY GETS PAST MY CHROME BUMPER.')],
    [marge('TALL TALE LOCKING FLANKS! LET YOUR VALVES COOL, KIDS.')],
  ],
  'order-help-marge': [
    [marge('NOBODY PICKS ON MY KIDS. TALL TALE INBOUND!')],
  ],
  'order-attack-ridley': [
    [ridley('ENGAGING. STAY OUT OF MY LINE OF FIRE.', 'grim')],
    [ridley('TARGET MARKED. THE CAT APPROVES.')],
  ],
  'order-form-ridley': [
    [ridley('FORMING UP. KEEP IT TIGHT.')],
  ],
  'order-wall-ridley': [
    [ridley('SHIELD WALL FORMATION. BOOSTING YOUR DEFLECTORS.')],
    [ridley('TIGHT ECHELON. SCREENING MISSILES OFF YOUR FLANK.', 'grim')],
  ],
  'order-help-ridley': [
    [ridley('INTERCEPTING YOUR TAIL. HOLD STEADY.', 'grim')],
  ],
  'order-attack-duo': [
    [duo('MY KIND OF ORDER. WATCH A PRO WORK.', 'grin')],
  ],
  'order-form-duo': [
    [duo('FORMATION? FINE. JUST DO NOT SCRATCH MY PAINT.', 'sweat')],
  ],
  'order-wall-duo': [
    [duo('SHIELD WALL? FINE, BUT I AM THE SHINY SIDE.', 'grin')],
  ],
  'order-help-duo': [
    [duo('SAVING YOUR SKINS AGAIN. ADD IT TO THE TAB.', 'grin')],
  ],
  'order-taunt': [
    [nova('HEY, MASCOT. YOUR CRUST IS FROZEN.', 'smirk')],
    [rex('HEY! YOUR PIZZA COMES IN A BOX THAT TASTES BETTER!', 'cheerful')],
    [nova('NICE HAT. DID IT COME WITH THE MEAL?', 'smirk')],
    [rex('HEY TIN CAN! YOUR SAUCE IS KETCHUP AND SADNESS!', 'cheerful')],
  ],
  taunted: [
    [mascot('YOU TAKE THAT BACK! I AM COMING OVER THERE!', 'bear')],
    [mascot('THAT IS IT! NO MORE BIRTHDAY SONG FOR YOU!', 'rat')],
    [mascot('OUR SAUCE IS LEGALLY TOMATO-ADJACENT! EAT LASER!', 'gorilla')],
  ],
  'taunted-parmesan': [
    [parm('HOW DARE YOU MOCK THE ROYAL RECIPE! FACE MY GRATER!', 'angry')],
    [parm('MY CAPE IS DRY-CLEAN ONLY! PREPARE TO BE SHREDDED!', 'angry')],
  ],
  synergyBlitz: [
    [rex('FOCUS BLITZ! EVERYBODY POUR SAUCE ON THAT ONE!', 'cheerful'), nova('CLEAN CALL. LAYING DOWN FIRE.', 'smirk')],
    [nova('FOCUS BLITZ LOCKED. SQUAD ON PRIORITY TARGET.', 'smirk'), rex('IT IS LIKE A GROUP ORDER OF PAIN!', 'cheerful')],
  ],
  synergyWall: [
    [rex('SHIELD WALL LOCKED! SHIELDS SURGING BACK UP!', 'cheerful'), nova('TIGHT FORMATION. GOOD CALL.', 'smirk')],
    [nova('SHIELD WALL STABILIZED. VALVES RECHARGING FAST.', 'smirk'), rex('WE ARE A ROLLING BRICK OVEN!', 'cheerful')],
  ],
  synergyCover: [
    [rex('CLUTCH COVER! THEY PULLED HIM RIGHT OFF OUR TAIL!', 'cheerful'), nova('BREATHING ROOM. BACK ON OFFENSE.', 'smirk')],
    [nova('CLUTCH INTERCEPT. AGGRO PULLED OFF THE CALZONE.', 'smirk'), rex('BUYING THE WHOLE WING GARLIC KNOTS!', 'cheerful')],
  ],
  synergyBait: [
    [rex('BAIT AND SWITCH! HE DROPPED HIS TORPEDO LOCK!', 'cheerful'), nova('HOOK, LINE, AND CHEESY CRUST.', 'smirk')],
    [nova('LOCK BROKEN. HE TOOK THE BAIT LIKE AN AMATEUR.', 'smirk'), rex('MY TRASH TALK IS CERTIFIED LETHAL!', 'cheerful')],
  ],
  bondBanter: [
    [rex('IF WE NAME THE NOSE GUNS, CAN LEFT BE GARLIC AND RIGHT BE BASIL?', 'cheerful'), nova('I AM NOT SIGNING THAT FORM.', 'eyeroll')],
    [nova('I KEPT A WARM SLICE ON THE VALVE BANK FOR YOU.', 'smirk'), rex('NOVA! YOU DO CARE! I AM TEARING UP!', 'cheerful')],
    [rex('RATE THEIR JINGLE OUT OF TEN. I GIVE IT A THREE.', 'eating'), nova('NEGATIVE FOUR. PASS THE TAPE DECK.', 'eyeroll')],
    [nova('YOU ACTUALLY CHECKED OUR SIX BEFORE TURNING. WHO ARE YOU?', 'smirk'), rex('GROWTH, NOVA. PERSONAL GROWTH.', 'cheerful')],
    [rex('DO YOU THINK RIDLEY\'S CAT WOULD FLY CO-PILOT FOR US?'), nova('THE CAT HAS STANDARDS, REX.', 'smirk')],
    [nova('SAME TIME NEXT ORBIT, PARTNER?', 'smirk'), rex('ONLY IF NONNA MAKES THE CORNER CUT!', 'cheerful')],
  ],
  extraCheese: [
    [rex('EXTRA CHEESE LEVEL SYNC! I CAN READ YOUR MIND, NOVA!', 'cheerful'), nova('STOP READING MY MIND AND SHOOT.', 'smirk')],
    [nova('EXTRA CHEESE CHEMISTRY. EVEN TINY WOULD GRIN AT THIS.', 'smirk'), rex('WE ARE UNSTOPPABLE AND DELICIOUS!', 'cheerful')],
  ],
  'bondShout-dougie': [
    [dougie('WHOA! REX AND NOVA ARE IN THE ZONE! PUT ME IN THE POSTER!', 'eager')],
    [dougie('THAT WAS SO COOL I ALMOST DROPPED MY GARLIC BUTTER!', 'eager')],
  ],
  'bondShout-marge': [
    [marge('HOT DAMN! YOU TWO FLY LIKE ONE TRUCK WITH TWO HORNS!')],
    [marge('TEN-FOUR, LEGENDS! EVEN THE GHOST VAN IS HONKING!', 'spooky')],
  ],
  'bondShout-ridley': [
    [ridley('IMPRESSIVE SYNC. THE CAT JUST STOOD UP AND APPLAUDED.')],
    [ridley('TEXTBOOK TEAMWORK, CALZONE. KEEP THAT RHYTHM.', 'grim')],
  ],
  'bondShout-duo': [
    [duo('NOT BAD, KIDS! ALMOST AS SMOOTH AS MY KESSEL RUN!', 'grin')],
    [duo('OKAY, EXTRA CHEESE HAS STYLE. DO NOT TELL NONNA I SAID THAT.', 'grin')],
  ],
  gauntletLaunch: [
    [mei('ACE GAUNTLET LIVE! THREE BOSS ROUNDS: PARMESAN, DUO, THEN OUTLET PRIME!', 'excited'),
      nonna('NO RETREATS. BRING HOME THE GOLD MEDAL.')],
  ],
  gauntletR1: [
    [parm('ROUND ONE! THE PRINCE NEVER MISSES A REMATCH!', 'angry'),
      mei('ROUND ONE OF THREE. TAKE DOWN THE GOLDEN GRATER!', 'excited')],
  ],
  gauntletR2: [
    [duo('ROUND TWO! NO HARD FEELINGS, KIDS, JUST HIGH SCORES!', 'grin'),
      mei('HANS DUO INBOUND! WATCH HIS KESSEL SPRINT!', 'excited')],
  ],
  gauntletR3: [
    [mei('FINAL ROUND! OUTLET PRIME AND BOMBER ESCORTS! TORPEDOES HOT!', 'excited'),
      nonna('CLOSE THEIR DRIVE-THROUGH FOR GOOD!', 'stern')],
  ],
  gauntletWon: [
    [mei('GAUNTLET CLEARED! ALL THREE ROUNDS! THE ARCADE BOARD IS MELTING!', 'excited'),
      nonna('MY ACES. DOUBLE EXTRA CHEESE TONIGHT!')],
  ],
  streak3: [
    [rex('THREE IN A ROW! WE ARE COOKING WITH GAS!', 'cheerful'), nova('VACUUM TUBES. NOT GAS.', 'eyeroll')],
    [nova('THREE DOWN. EVEN THE CAT WOULD CLAP.', 'smirk'), rex('DOES THAT MEAN EXTRA GARLIC BREAD?', 'cheerful')],
  ],
  streak5: [
    [rex('FIVE STRAIGHT! NONNA, FRAME THIS RADAR!', 'cheerful'), mei('FIVE KILLS! YOU TWO ARE UNREAL!', 'excited')],
    [nova('FIVE IN A ROW. FRANCHISE STOCK JUST TANKED.', 'smirk'), mei('THE WHOLE DIAL IS CHEERING!', 'excited')],
  ],
  overdriveReady: [
    [rex('VALVES ARE CHERRY RED! HIT OVERDRIVE!', 'cheerful')],
    [nova('TUBES ARE HOT. POP OVERDRIVE WHEN READY.', 'smirk')],
  ],
  overdriveOn: [
    [rex('OVEN OVERDRIVE! EXTRA CRISPY MODE!', 'cheerful'), nova('DO NOT MELT THE DASHBOARD.', 'angry')],
    [nova('TUBE SURGE ACTIVE. MELT THEIR CRUST.', 'smirk'), rex('MY HAIR IS STANDING UP! AWESOME!', 'cheerful')],
  ],
  torpShotDown: [
    [mei('YOU SHOT THE TORPEDO OUT OF SPACE! WHAT A SAVE!', 'excited'), nonna('THAT IS MY KIDS!')],
    [mei('TORPEDO INTERCEPTED! THE OVEN IS SAFE!', 'excited')],
  ],
  swapKill: [
    [rex('CLIMBED OVER AND NAILED HIM! BEST CO-PILOT EVER!', 'cheerful')],
    [nova('HOT SEAT KILL. WORTH THE ELBOW TO THE CHIN.', 'smirk')],
  ],
  clutchSave: [
    [rex('WHOA! THAT WAS TOO CLOSE FOR MY CALZONE!', 'worried'), nova('STILL BREATHING. KEEP FLYING.', 'smirk')],
    [nova('CLUTCH SAVE. BUYING US TIME.', 'smirk'), rex('AND GARLIC KNOTS. AFTER THIS.', 'cheerful')],
  ],
  turretsCleared: [
    [mei('ALL TURRETS DOWN! TORPEDO LOCK BOOSTED AND CORE EXPOSED!', 'excited')],
  ],
  bossExposed: [
    [rex('LOOK! HIS VALVES ARE SMOKING! HIT HIM NOW!', 'cheerful')],
    [nova('COOLING VENTS OPEN. HIT THE WEAK SPOT NOW.', 'smirk')],
  ],
  'bossPhase-parmesan-2': [
    [parm('ENOUGH! BEHOLD THE ROYAL GRATER BARRAGE!', 'angry'), nova('DUCK THE FAN SPREAD. WAIT FOR COOLING.', 'smirk')],
  ],
  'bossPhase-parmesan-3': [
    [parm('MY CROWN IS DENTED! MY FATHER WILL HEAR OF THIS!', 'angry'), rex('TELL HIM WE WANT OUR TIP!', 'cheerful')],
  ],
  'bossPhase-duo-2': [
    [duo('OKAY, YOU SCRATCHED THE PIGEON! KESSEL SPRINT!', 'sweat'), nova('TYPICAL HANS. ALL THRUST, NO LOYALTY.', 'angry')],
  ],
  'bossPhase-outlet-2': [
    [mei('DRIVE-THROUGH WINDOW BLOWN! IT IS SCRAMBLING RATS!', 'excited'), nonna('ONE MORE TORPEDO!', 'stern')],
  ],
  'bossPhase-buffet-2': [
    [mei('THE BUFFET IS OVERHEATING! WATCH THE FLAK BURST!', 'excited')],
  ],
  'bossPhase-buffet-3': [
    [mei('BUFFET CORE IS CRACKING! FINISH THE ALL-YOU-CAN-EAT!', 'excited'), marge('SHUT IT DOWN, KIDS!')],
  ],
  sysCracked: [
    [rex('SPARKS UNDER THE DASH! SOMETHING CRACKED! FIXING IT!', 'worried')],
    [nova('SYSTEM CRACKED. GIVE ME A SECOND WITH THE WRENCH.', 'angry')],
  ],
  sysFixed: [
    [rex('HIT IT TWICE WITH A SPATULA! GOOD AS NEW!', 'cheerful')],
    [nova('SMACKED THE WOOD PANEL. SYSTEM IS BACK.', 'smirk')],
  ],
  sugarCrash: [
    [rex('OH NO! THE TEST VOLCANO! MY HANDS ARE SHAKING!', 'worried'), nova('I TOLD YOU NOT TO EAT IT!', 'angry')],
    [nova('SPICE TWITCH! STICK IS FLIPPING! HANG ON!', 'angry'), rex('IT WAS SO WORTH IT! OW!', 'sheepish')],
  ],
  ironStomach: [
    [nonna('YOU FLEW THROUGH MY VOLCANO? IRON STOMACH. RESPECT.'), rex('I CAN SEE SOUNDS NOW!', 'cheerful')],
  ],
  'wingKill-dougie': [
    [dougie('I GOT ONE! MOM IS GONNA FREAK!', 'eager')],
    [dougie('DID YOU SEE THAT? TELL NONNA!', 'eager')],
  ],
  'wingHit-dougie': [
    [dougie('THEY ARE ON ME! THEY ARE ON ME!', 'scared')],
    [dougie('I AM HIT! IS THAT BAD? THAT SOUNDED BAD!', 'scared')],
  ],
  'wingKill-marge': [
    [marge('SCRATCH ONE. TEN-FOUR.')],
    [marge('THAT ONE WILL HAUNT THE PARKING BELT NOW, SWEETIE.', 'spooky')],
  ],
  'wingHit-marge': [
    [marge('THEY DENTED MY RIG. NOW I AM ANGRY.')],
  ],
  'wingKill-ridley': [
    [ridley('ONE DOWN. THE CAT SAW IT.')],
    [ridley('GOT HIM.', 'grim')],
  ],
  'wingHit-ridley': [
    [ridley('TAKING FIRE. NOTHING I HAVE NOT HAD BEFORE.', 'grim')],
  ],
  'wingKill-duo': [
    [duo('THAT ONE WAS MINE. PUT IT ON MY TAB.', 'grin')],
    [duo('SAW HIM FIRST. HIT HIM FIRST. CLASSIC DUO.', 'grin')],
  ],
  'wingHit-duo': [
    [duo('HEY! THIS PAINT IS ORIGINAL!', 'sweat')],
  ],
  convoyHit: [
    [mei('A HAULER IS TAKING FIRE! GET THEM OFF IT!', 'excited')],
    [mei('THE MOZZARELLA IS UNDER ATTACK. REPEAT, THE MOZZARELLA.', 'excited')],
  ],
  homeFight: [
    [mei('THEY ARE HERE! BOMBERS ON THE TUBES! EVERYBODY OUT!', 'excited'), nonna('NOBODY TOUCHES MY OVEN.', 'stern')],
  ],
  ambush: [
    [mei('THE AUTOPILOT DROPPED YOU SHORT! THAT IS NOT A NAV POINT, IT IS AN AMBUSH!', 'excited')],
  ],
  defect: [
    [duo('SORRY, KIDS. IT IS NOT PERSONAL. IT IS A FRANCHISE.', 'grin'), nova('HANS.', 'angry'), duo('THEY HAVE DENTAL.', 'sweat')],
  ],
  duoFlees: [
    [duo('OKAY! OKAY! I AM OUT! NO HARD FEELINGS! SOME HARD FEELINGS!', 'sweat')],
  ],
  hansBack: [
    [duo('YOU ARE ALL CLEAR, KIDS! NOW LET US DELIVER THIS THING AND GO HOME!', 'grin'), rex('HANS!', 'cheerful'), nova('LATE.', 'smirk')],
  ],
  'spawn-parmesan': [
    [parm('AH. THE HEART OF THE OVEN. I HAVE HEARD SO MUCH. NONE OF IT IMPRESSIVE.'), nova('NICE GRATER.', 'smirk')],
  ],
  dareLeave: [
    [parm('LEAVE US. THIS IS BETWEEN A PRINCE AND HIS DINNER.'), rex('WE ARE NOT DINNER. WE DELIVER DINNER.', 'worried')],
  ],
  parmesanFlees: [
    [parm('THIS IS NOT OVER! MY FATHER OWNS EIGHT THOUSAND OUTLETS!', 'angry'), nova('RUN, LION. RUN.', 'smirk')],
  ],
  aceFlees: [
    [mei('HE IS RUNNING. LET HIM GO.')],
  ],
  help: [
    [marge('BREAKER BREAKER, THIS IS THE TALL TALE, AND I BROUGHT EVERY RIG ON THE LONG HAUL!', 'spooky'), mei('THEY ARE RUNNING! THEY ARE ALL RUNNING!', 'excited')],
  ],
  targetDown: [
    [mei('IT IS GOING DOWN! IT IS GOING DOWN!', 'excited'), rex('DELIVERED!', 'cheerful')],
    [nova('TARGET DOWN. THAT IS A TIP.', 'smirk')],
  ],
  'spawn-outlet': [
    [mei('THERE IS THE OUTLET. GUNS FRONT AND BACK. TAKE OUT THE TURRETS, THEN TORPEDO THE HULL.')],
  ],
  'spawn-buffet': [
    [mei('THE BUFFET. SIX TURRETS AND A HANGAR FULL OF RATS. TURRETS FIRST. THREE TORPEDOES.', 'excited')],
  ],
  'spawn-hut': [
    [mei('THAT IS THE HUT. THE VENT IS ON TOP. ONE LOCK, ONE VOLCANO. DO NOT MISS.', 'excited'), parm('YOU WOULD NOT DARE.', 'angry'), nova('WE DELIVER.', 'smirk')],
  ],
  'launch-fighters': [
    [mei('IT IS LAUNCHING FIGHTERS! MORE RATS!', 'excited')],
  ],
  torpLock: [
    [mei('TORPEDO LOCK TAKES FIVE SECONDS. KEEP IT IN THE NOSE. DO NOT FLINCH.')],
  ],
  torpAway: [
    [rex('TORPEDO AWAY! GO, LITTLE GUY!', 'cheerful')],
    [nova('TORPEDO AWAY.')],
  ],
  scrape: [
    [rex('WE ARE SCRAPING THE HULL! I CAN HEAR IT IN MY TEETH!', 'worried')],
    [nova('THAT IS A WALL. DO NOT FLY INTO THE WALL.', 'angry')],
  ],
  enemyFlees: [
    [mei('ONE OF THEM IS RUNNING. LET HIM GO.')],
    [mascot('THIS IS NOT IN MY CONTRACT!', 'gorilla')],
  ],
  enemyGone: [
    [mei('HE IS GONE. HE WILL TELL THE OTHERS.')],
  ],
  jingle: [
    [mascot('HAPPY BIRTHDAY TO YOU, YOU LIVE IN A ZOO, YOUR PIZZA IS SOGGY...', 'bear')],
    [mascot('TRY OUR NEW CHEESY CRUST. IT IS CHEESE ALL THE WAY DOWN.', 'rat')],
    [mascot('PIZZA THE HUT. WE DELIVER. EVERYWHERE. FOREVER.', 'gorilla')],
  ],
  chatter: [
    [rex('NOVA. HYPOTHETICALLY. COULD WE ORDER FROM THEM? JUST TO SEE?'), nova('NO.', 'eyeroll')],
    [nova('THE STARS LOOK FAKE.'), rex('THEY LOOK DELICIOUS.', 'eating')],
    [rex('IF WE WIN THIS, NONNA SAID SHE MAKES THE BIG LASAGNA.', 'cheerful'), nova('SHE SAID THAT LAST WAR.')],
    [nova('YOUR MIXTAPE IS STUCK IN THE NAV DECK.'), rex('THAT IS NOT A BUG. THAT IS ROMANCE.', 'sheepish')],
    [rex('THINK TINY WELDED A CUP HOLDER BACK THERE?'), nova('I AM USING IT FOR SPARE FUSES.', 'eyeroll')],
    [nova('REMIND ME WHY WE FLY A PIZZA OVEN INTO WAR.'), rex('FREE REFILLS AND DENTAL?', 'sheepish')],
  ],
}
