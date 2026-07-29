// ============================================================================
// PIG FIG WIG — a digital phonics word-chain card game
// Inspired by the physical card game "Pig Fig Wig" by Clever Noodle.
// Built for the p5.js online editor (https://editor.p5js.org/?version=2.3.0)
// Global mode, single-file, no external assets.
//
// DESIGN NOTE: This is a fan-made digital re-implementation based on a
// description of the physical game. Wherever the exact rule text was not
// available, a reasonable, clearly-commented assumption was made.
// ============================================================================

// In this version, I've switched from the original phonetics-based version
// to using https://dictionaryapi.dev/ to determine the legality of words.

// ---------------------------------------------------------------------------
// GLOBAL STATE
// ---------------------------------------------------------------------------

let CANVAS_W = 800;
let CANVAS_H = 600;

// Card geometry
const CARD_W = 60;
const CARD_H = 90;
const TILE_SIZE = 80;

// Game phases: 'menu', 'play', 'gameover'
let gamePhase = 'menu';

// DARCY/DAISY special mode flag
let specialMode = false;

// Deck / hands / piles
let deck = [];        // draw pile, array of card strings
let discardPile = []; // cards taken out of play permanently (rare) - kept for completeness
let humanHand = [];
let computerHand = [];

// Current word - array of 3 slot strings, e.g. ['p','i','g']
let currentWord = ['p', 'i', 'g'];

// Whose turn: 'human' or 'computer'
let turn = 'human';

// Turn-scoped state (push-your-luck)
let turnPlays = [];      // list of {slotIndex, prevValue, card} played THIS turn, for "popping"
let turnActive = false;  // true once a player has made at least one play this turn
let awaitingDecision = false; // true after a valid play, waiting for Keep Going / Stop Turn

// Selection state
let selectedCardIndex = -1; // index into humanHand of currently-selected card

// Messages
let statusMessage = "Welcome to Pig Fig Wig! Click a card, then click a word slot.";
let errorMessage = "";
let errorMessageTimer = 0;

// Winner
let winner = null;

// Milestone words for DARCY/DAISY mode
const MILESTONE_WORDS = ['dog', 'doc'];
let milestonesHit = [];

// Special mode goal tracking
// DESIGN NOTE: DAISY -> DARCY is a 5-letter transformation, which doesn't fit
// neatly into the 3-slot onset/vowel/coda model used for normal 3-letter
// words. To keep the same core interaction (pick a card, pick a slot,
// validate), the special mode treats the 5-letter word as 3 "slots":
// [prefix "D"], [middle chunk], [suffix]. The DAISY<->DARCY chain is modeled
// as a sequence of intermediate words the player must reach, using special
// 2-letter wildcard "chunk" cards (AI, SY, AR, CY) plus milestone words
// DOG and DOC treated as valid intermediate 3-letter stopping points that
// also satisfy the normal engine. This is an approximation/creative
// extension since the physical game does not define a 5-letter mode.
let specialWord = ['D', 'AI', 'SY']; // DAISY split into 3 chunks: D | AI | SY
const SPECIAL_GOAL = ['D', 'AR', 'CY']; // DARCY split into 3 chunks

// ---------------------------------------------------------------------------
// CARD TYPE HELPERS
// ---------------------------------------------------------------------------

const VOWELS = ['a', 'e', 'i', 'o', 'u'];
const DIGRAPHS = ['sh', 'ch'];
const WILDCARDS = ['WILD-V', 'WILD-C', 'WILD-PIG'];
const SPECIAL_WILDCARDS = ['AI', 'SY', 'AR', 'CY']; // DARCY/DAISY mode only

function cardType(card) {
    if (card === 'WILD-PIG') return 'wild-pig';
    if (card === 'WILD-V' || card === 'WILD-C') return 'wildcard';
    if (SPECIAL_WILDCARDS.includes(card)) return 'special-wild';
    if (DIGRAPHS.includes(card)) return 'digraph';
    if (VOWELS.includes(card)) return 'vowel';
    return 'consonant';
}

function cardColor(card) {
    const t = cardType(card);
    if (t === 'consonant') return color(60, 110, 220);   // blue
    if (t === 'vowel') return color(220, 70, 70);         // red
    if (t === 'digraph') return color(60, 160, 90);       // green
    if (t === 'wildcard') return color(150, 80, 200);     // purple
    if (t === 'wild-pig') return color(230, 140, 40);     // orange - danger card
    if (t === 'special-wild') return color(180, 130, 40); // golden - sheltie theme
    return color(120, 120, 120);
}

// ---------------------------------------------------------------------------
// WORD LIST (>= 200 valid 3-letter CVC words + digraph words)
// ---------------------------------------------------------------------------

// The set below is not used in the version using https://dictionaryapi.dev/

const VALID_WORDS = new Set([
    // -ig
    "pig","fig","wig","big","dig","jig","rig","gig",
    // -an
    "pan","fan","man","can","ban","ran","tan","van","dan",
    // -in
    "pin","bin","fin","win","sin","tin","din","kin",
    // -en
    "pen","hen","ten","den","men","ben","yen","zen",
    // -un
    "pun","bun","fun","gun","run","sun","nun",
    // -on
    "ton","son","con","don","won",
    // -ox
    "fox","box","sox","lox",
    // -ix
    "mix","six","fix","nix",
    // -at
    "bat","cat","fat","hat","mat","pat","rat","sat","vat",
    // -it
    "bit","fit","hit","kit","lit","sit","wit","pit",
    // -ot
    "bot","dot","hot","lot","not","pot","rot","tot","jot",
    // -ut
    "but","cut","gut","hut","nut","jut","rut",
    // -ad
    "bad","dad","had","mad","sad","fad","gad","lad","pad","rad",
    // -id
    "bid","did","hid","kid","lid","rid",
    // -od
    "cod","doc","god","nod","pod","rod","sod","mod",
    // -ud
    "bud","cud","mud","dud",
    // -og
    "bog","cog","dog","fog","hog","jog","log",
    // -ug
    "bug","dug","jug","lug","mug","pug","rug","tug","hug",
    // -ap
    "cap","gap","lap","map","nap","rap","sap","tap","yap","zap",
    // -ip
    "hip","dip","lip","nip","rip","sip","tip","zip","pip",
    // -op
    "cop","hop","mop","pop","sop","top","bop","lop",
    // -up
    "cup","pup","sup",
    // -ab
    "cab","dab","gab","jab","lab","nab","tab",
    // -eb / -ib
    "fib","rib",
    // -ob
    "mob","sob","bob","job","rob","cob","lob",
    // -ub
    "pub","rub","hub","sub","tub","cub","nub",
    // -ed
    "red","bed","fed","led","wed",
    // -am
    "ham","jam","ram","yam","dam","cam","sam",
    // -im
    "him","rim","vim","dim","sim",
    // -um
    "sum","gum","rum","hum","bum","mum",
    // -al / -el / -il / -ol / -ul (limited set)
    "gal","pal","gel","nil","oil",
    // doubles / misc short words
    "ill","owl","elk","elm","end","inn","odd","add","egg","off","err",
    // -ay-like not needed; more CVC additions:
    "bay","day","gay","hay","jay","lay","may","pay","ray","say","way",
    "bee","fee","see","tee","pee",
    "boy","coy","joy","soy","toy",
    "cow","how","low","mow","now","row","sow","tow","vow","wow",
    "bow","cue","due","hue","sue","rue","cry","dry","fly","fry","pry","shy","sky","sly","spy","try","why",
    // additional CVC to broaden play options
    "van","bag","rag","tag","wag","sag","nag","hag",
    "leg","peg","beg","keg","fed","get","jet","let","met","net","pet","set","vet","wet","yet",
    "fig","dip","hip","sit","fit","kit","lit","wit","bit","hit",
    "cot","dot","hot","jot","lot","not","pot","rot","tot",
    "bun","fun","gun","run","sun","pun","nun",
    "cub","dub","hub","pub","rub","sub","tub",
    "gum","hum","mum","rum","sum","bum",
    "bit","fig","wig","dig","pig","jig","rig","big","gig",
    // digraph onset words (sh, ch)
    "shin","chip","shop","chop","shed","chat","chin","shut","shot","ship",
    "chap","shag","shim","shun","chub","chug","chum",
    // additional common CVC words to round out the list to 200+
    "ace","ale","ape","ate","awe","axe",
    "bad","bag","ban","bar","bat","bay","bed","bet","bib","bid","big","bin","bit","bog","bop","bot",
    "bud","bug","bum","bun","bus","but","buy",
    "cab","cad","cam","can","cap","car","cat","cob","cod","cog","con","cop","cot","cow","coy","cry","cub","cud","cue","cup","cut",
    "dab","dad","dam","day","den","dew","did","die","dig","dim","din","dip","dog","dot","dry","dub","dud","due","dug","dye",
    "ear","eat","ebb","egg","ego","elf","elk","elm","end","era","err",
    "fad","fan","far","fat","fed","fee","few","fib","fig","fin","fit","fix","fly","fog","for","fox","fry","fun","fur",
    "gab","gag","gal","gap","gas","gay","gel","gem","get","gig","gin","got","gum","gun","gut","guy",
    "had","ham","has","hat","hay","hem","hen","her","hey","hid","him","hip","his","hit","hog","hop","hot","how","hub","hue","hug","hum","hut",
    "ice","icy","ill","imp","ink","inn","ion","ire","irk","its","ivy",
    "jab","jam","jar","jaw","jay","jet","jig","job","jog","jot","joy","jug","jut",
    "keg","key","kid","kin","kit",
    "lab","lad","lag","lap","law","lax","lay","led","leg","let","lid","lie","lip","lit","log","lot","low",
    "mad","man","map","mat","may","men","met","mix","mob","mod","mom","mop","mud","mug","mum","mut",
    "nab","nag","nap","net","new","nil","nip","nod","nor","not","now","nub","nun","nut",
    "oak","oar","oat","odd","off","oil","old","one","opt","orb","ore","our","out","owe","owl","own",
    "pad","pal","pan","pat","paw","pay","peg","pen","pet","pew","pig","pin","pit","pod","pop","pot","pry","pub","pug","pun","pup","put",
    "rag","ram","ran","rap","rat","raw","ray","red","rib","rid","rig","rim","rip","rob","rod","rot","row","rub","rug","run","rut",
    "sad","sag","sap","sat","saw","say","set","sew","she","shy","sin","sip","sir","sit","six","sky","sly","sob","sod","son","sow","soy","spa","spy","sub","sue","sum","sun","sup",
    "tab","tag","tan","tap","tar","tax","tea","ten","the","thy","tie","tin","tip","toe","ton","too","top","tot","tow","toy","try","tub","tug","tux","two",
    "ugh","use",
    "van","vat","vet","vex","via","vie","vim","vow",
    "wag","wan","war","was","wax","way","web","wed","wet","who","why","wig","win","wit","woe","won","wow","wry",
    "yak","yam","yap","yaw","yes","yet","yew","you",
    "zag","zap","zed","zig","zip","zit","zoo"
]);

// ---------------------------------------------------------------------------
// DECK BUILDING
// ---------------------------------------------------------------------------

function buildDeck() {
    let counts = {
	a: 4, b: 3, c: 3, d: 2, e: 4, f: 3, g: 3, h: 3, i: 4, j: 2, k: 1,
	l: 2, m: 3, n: 3, o: 4, p: 5, r: 3, s: 3, t: 3, u: 4, v: 1, w: 2, x: 1, z: 1,
	sh: 2, ch: 2,
	'WILD-V': 3, 'WILD-C': 3, 'WILD-PIG': 3
    };
    let d = [];
    for (let card in counts) {
	for (let i = 0; i < counts[card]; i++) {
	    d.push(card);
	}
    }
    return d;
}

function buildSpecialDeck() {
    // DARCY/DAISY mode: standard deck plus 4 special chunk wildcards
    let d = buildDeck();
    d.push('AI', 'SY', 'AR', 'CY');
    return d;
}

function shuffleDeck(d) {
    // Fisher-Yates shuffle using p5's random
    for (let i = d.length - 1; i > 0; i--) {
	let j = floor(random(i + 1));
	[d[i], d[j]] = [d[j], d[i]];
    }
    return d;
}

// ---------------------------------------------------------------------------
// GAME SETUP
// ---------------------------------------------------------------------------

function setup() {
    createCanvas(CANVAS_W, CANVAS_H);
    textFont('Georgia'); // built-in-safe font, no external loading needed
    startNewGame(false);
//    startNewGame(true);  // Set to true for DAISY-DARCY mode
}

function startNewGame(useSpecialMode) {
    specialMode = useSpecialMode;
    deck = shuffleDeck(specialMode ? buildSpecialDeck() : buildDeck());
    discardPile = [];
    humanHand = [];
    computerHand = [];
    milestonesHit = [];

    // Deal 5 cards each
    for (let i = 0; i < 5; i++) {
	humanHand.push(deck.pop());
	computerHand.push(deck.pop());
    }

    if (specialMode) {
	specialWord = ['D', 'AI', 'SY']; // start at DAISY
	statusMessage = "Darcy and Daisy are shelties! Transform DAISY into DARCY one step at a time!";
    } else {
	currentWord = ['p', 'i', 'g']; // starting word: pig
	statusMessage = "New game! Current word is PIG. Click a card, then a word slot.";
    }

    turn = 'human';
    turnPlays = [];
    turnActive = false;
    awaitingDecision = false;
    selectedCardIndex = -1;
    winner = null;
    errorMessage = "";
    gamePhase = 'play';
}

// ---------------------------------------------------------------------------
// WORD LOGIC
// ---------------------------------------------------------------------------

// The original phonetic version's isValidWord function is short-circuited by
// a call to https://dictionaryapi.dev/

function wordString(wArr) {
    return wArr.join('');
}

async function isValidWord(word) {
  const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`);
  return res.ok; // true if word found
}

// For the dictionary-based approach, still need to resolve how to do wild cards and
// DAISY-DARCY mode

/*
function isValidWord(wArr) {
    // Special mode: valid "words" are DAISY chunks, DARCY chunks, or any
    // normal 3-letter CVC word (for the milestone words DOG/DOC en route).
    if (specialMode) {
	let joined = wArr.join('').toUpperCase();
	if (joined === 'DAISY' || joined === 'DARCY') return true;
	// Allow milestone 3-letter words if the chain has "collapsed" to 3 slots
	if (wArr.length === 3) {
	    return VALID_WORDS.has(wArr.join('').toLowerCase());
	}
	return false;
    }
    return VALID_WORDS.has(wArr.join('').toLowerCase());
    // return
    // { let test = "https://api.dictionaryapi.dev/api/v2/entries/en/"+wArr.join('').toLowerCase();
    //   console.log(test);
    //   if (test?.title === "No Definitions Found") {
    // 	  // do something
    // 	  return false;
    //   }
    //   else {
    // 	  return true;
    //   }
    // }
}
*/

// Determine if playing `card` into slot index `slotIdx` of `wordArr` is legal.
// slotIdx: 0 = onset, 1 = vowel, 2 = coda
function canPlaceCard(card, slotIdx, wordArr) {
    if (specialMode) return canPlaceSpecialCard(card, slotIdx, wordArr);

    let t = cardType(card);
    if (t === 'wild-pig') return false; // WILD-PIG is never a legal play; it's a bust card only

    // Slot 1 (index 1) is the vowel slot; slots 0 and 2 are onset/coda (consonant or digraph)
    if (slotIdx === 1) {
	// Vowel slot: only vowels or WILD-V allowed
	if (!(t === 'vowel' || card === 'WILD-V')) return false;
    } else {
	// Onset/coda slot: consonants, digraphs, or WILD-C allowed
	if (!(t === 'consonant' || t === 'digraph' || card === 'WILD-C')) return false;
    }

    // Build the candidate word by substituting this slot
    let candidate = wordArr.slice();
    let displayCard = (card === 'WILD-V') ? '*' : (card === 'WILD-C' ? '*' : card);
    candidate[slotIdx] = card; // temporarily store raw card for wildcard resolution below

    // For validation, wildcards must be resolved to an actual letter/digraph
    // that makes a real word. Since a wildcard can represent ANY vowel or
    // consonant, we check: does there EXIST a resolution making a valid word?
    if (card === 'WILD-V') {
	for (let v of VOWELS) {
	    let test = wordArr.slice();
	    test[slotIdx] = v;
	    if (isValidWord(test) && wordString(test) !== wordString(wordArr)) return true;
	}
	return false;
    } else if (card === 'WILD-C') {
	let consonantOptions = 'bcdfghjklmnprstvwxz'.split('').concat(DIGRAPHS);
	for (let c of consonantOptions) {
	    let test = wordArr.slice();
	    test[slotIdx] = c;
	    if (isValidWord(test) && wordString(test) !== wordString(wordArr)) return true;
	}
	return false;
    } else {
	let test = wordArr.slice();
	test[slotIdx] = card;
	// Must actually change the word (can't play same letter that's already there)
	if (wordString(test) === wordString(wordArr)) return false;
	return isValidWord(test);
    }
}

// Resolve what a wildcard becomes when placed (pick the first valid letter,
// or let AI/human choose in a simple deterministic way — first match wins).
function resolvePlacement(card, slotIdx, wordArr) {
    if (specialMode) return resolveSpecialPlacement(card, slotIdx, wordArr);

    if (card === 'WILD-V') {
	for (let v of VOWELS) {
	    let test = wordArr.slice();
	    test[slotIdx] = v;
	    if (isValidWord(test) && wordString(test) !== wordString(wordArr)) return v;
	}
    } else if (card === 'WILD-C') {
	let consonantOptions = 'bcdfghjklmnprstvwxz'.split('').concat(DIGRAPHS);
	for (let c of consonantOptions) {
	    let test = wordArr.slice();
	    test[slotIdx] = c;
	    if (isValidWord(test) && wordString(test) !== wordString(wordArr)) return c;
	}
    }
    return card; // regular letter/digraph
}

// DESIGN NOTE: Special-mode slot rules — slot 0 accepts D/prefix wilds,
// slot 1 accepts AI/AR-type "middle" wildcards, slot 2 accepts SY/CY-type
// "suffix" wildcards. This is a simplified stand-in for a 5-letter chain.
function canPlaceSpecialCard(card, slotIdx, wordArr) {
    if (card === 'WILD-PIG') return false;
    // Middle chunk slot
    if (slotIdx === 1) {
	if (card !== 'AI' && card !== 'AR' && card !== 'WILD-V') return false;
    } else if (slotIdx === 2) {
	if (card !== 'SY' && card !== 'CY' && card !== 'WILD-C') return false;
    } else {
	return false; // slot 0 ("D") is fixed and cannot be replaced
    }
    let candidate = wordArr.slice();
    candidate[slotIdx] = (card === 'WILD-V') ? 'AI' : (card === 'WILD-C' ? 'SY' : card);
    if (wordString(candidate) === wordString(wordArr)) return false;
    return isValidWord(candidate);
}

function resolveSpecialPlacement(card, slotIdx, wordArr) {
    if (card === 'WILD-V') return 'AI';
    if (card === 'WILD-C') return 'SY';
    return card;
}

// Short-circuited word logic approaches end here.


// ---------------------------------------------------------------------------
// GAMEPLAY ACTIONS
// ---------------------------------------------------------------------------

function playCard(who, cardIndex, slotIdx) {
    let hand = (who === 'human') ? humanHand : computerHand;
    let card = hand[cardIndex];
    let wordArr = specialMode ? specialWord : currentWord;

    if (!canPlaceCard(card, slotIdx, wordArr)) {
	showError("That card can't be played there!");
	return false;
    }

    let prevValue = wordArr[slotIdx];
    let resolved = resolvePlacement(card, slotIdx, wordArr);

    // Record for potential "pop" (bust) undo
    turnPlays.push({ who: who, slotIndex: slotIdx, prevValue: prevValue, card: card });

    wordArr[slotIdx] = resolved;
    hand.splice(cardIndex, 1);
    turnActive = true;
    awaitingDecision = true;
    selectedCardIndex = -1;

    // Check milestone words in special mode
    if (specialMode) {
	let joined = wordArr.join('').toLowerCase();
	if (MILESTONE_WORDS.includes(joined) && !milestonesHit.includes(joined)) {
	    milestonesHit.push(joined);
	    statusMessage = `🏆 Milestone reached: "${joined.toUpperCase()}"! Keep going toward DARCY/DAISY!`;
	} else {
	    statusMessage = `${who === 'human' ? 'You' : 'Computer'} played "${card}". Word is now ${wordArr.join('').toUpperCase()}.`;
	}
    } else {
	statusMessage = `${who === 'human' ? 'You' : 'Computer'} played "${card.toUpperCase()}". Word is now "${wordArr.join('').toUpperCase()}".`;
    }

    // Check win condition
    if (hand.length === 0) {
	winner = who;
	gamePhase = 'gameover';
	statusMessage = (who === 'human' ? "You win! 🎉" : "Computer wins! Better luck next time.");
	return true;
    }

    return true;
}

function showError(msg) {
    errorMessage = msg;
    errorMessageTimer = 150; // frames to display
}

// Draw a card from the pile for `who`. Handles WILD-PIG bust logic.
function drawCard(who) {
    if (deck.length === 0) {
	// Reshuffle discard back into deck if empty (safety net)
	if (discardPile.length > 0) {
	    deck = shuffleDeck(discardPile);
	    discardPile = [];
	} else {
	    statusMessage = "Draw pile is empty! Turn passes.";
	    endTurn();
	    return;
	}
    }

    let drawn = deck.pop();
    let hand = (who === 'human') ? humanHand : computerHand;

    if (drawn === 'WILD-PIG') {
	// DESIGN NOTE: push-your-luck bust mechanic — verify with physical rules
	// wherever assumptions were made. Here: drawing WILD-PIG (forced or
	// voluntary) pops the ENTIRE turn: all cards played this turn go back
	// under the draw pile (returned to hand is NOT correct per spec — they
	// are removed from the board and placed back under the deck), the word
	// reverts to its pre-turn state, and the player draws 2 penalty cards
	// (in addition to the WILD-PIG they already drew, which also goes back
	// under the deck since it cannot be held).
	statusMessage = `💥 POP! ${who === 'human' ? 'You' : 'Computer'} drew WILD-PIG! All plays this turn are undone.`;

	// Revert word changes in reverse order
	let wordArr = specialMode ? specialWord : currentWord;
	for (let i = turnPlays.length - 1; i >= 0; i--) {
	    let p = turnPlays[i];
	    wordArr[p.slotIndex] = p.prevValue;
	    // The card that was played goes back under the draw pile (bottom)
	    deck.unshift(p.card);
	}
	turnPlays = [];

	// WILD-PIG itself goes back under the deck (cannot be held in hand)
	deck.unshift('WILD-PIG');

	// Draw 2 penalty cards
	for (let i = 0; i < 2; i++) {
	    if (deck.length === 0) break;
	    hand.push(deck.pop());
	}

	turnActive = false;
	awaitingDecision = false;
	endTurn();
	return;
    }

    // Normal card drawn — goes into hand
    hand.push(drawn);
    statusMessage = `${who === 'human' ? 'You' : 'Computer'} drew a card.`;

    // DESIGN NOTE: after a forced/voluntary draw of a normal card, the turn
    // ends (drawing represents "I could not / chose not to play further").
    endTurn();
}

function endTurn() {
    turnPlays = [];
    turnActive = false;
    awaitingDecision = false;
    selectedCardIndex = -1;

    if (gamePhase === 'gameover') return;

    turn = (turn === 'human') ? 'computer' : 'human';
    if (turn === 'computer') {
	statusMessage = "Computer's turn...";
	// Slight delay effect handled in draw() via frame counting
	computerTurnPending = true;
	computerTurnTimer = 45; // ~0.75s at 60fps before AI acts, for readability
    } else {
	statusMessage = "Your turn! Click a card, then a word slot.";
    }
}

// ---------------------------------------------------------------------------
// COMPUTER AI
// ---------------------------------------------------------------------------

let computerTurnPending = false;
let computerTurnTimer = 0;

function computerTakeTurn() {
    let wordArr = specialMode ? specialWord : currentWord;

    // Find all legal (cardIndex, slotIdx) options
    let options = [];
    for (let i = 0; i < computerHand.length; i++) {
	for (let s = 0; s < 3; s++) {
	    if (canPlaceCard(computerHand[i], s, wordArr)) {
		options.push({ cardIndex: i, slotIdx: s });
	    }
	}
    }

    if (options.length === 0) {
	// No legal play — must draw
	drawCard('computer');
	return;
    }

    // Simple AI heuristic: prefer the slot with fewest valid continuations
    // remaining afterward (to "block" the human's future options).
    let bestOption = null;
    let bestScore = Infinity;
    for (let opt of options) {
	let card = computerHand[opt.cardIndex];
	let resolved = resolvePlacement(card, opt.slotIdx, wordArr);
	let testWord = wordArr.slice();
	testWord[opt.slotIdx] = resolved;

	// Count how many continuations would be available from testWord
	// across a representative sample of letters/digraphs (approximation
	// of "fewest valid continuations" since full hand of opponent is hidden).
	let continuations = countContinuations(testWord);
	if (continuations < bestScore) {
	    bestScore = continuations;
	    bestOption = opt;
	}
    }

    playCard('computer', bestOption.cardIndex, bestOption.slotIdx);

    // AI conservative strategy: always stop after a valid play (don't push luck)
    if (gamePhase !== 'gameover') {
	statusMessage += " Computer chooses to stop its turn.";
	endTurn();
    }
}

// Approximate count of valid continuations from a given word state —
// used only for the AI's blocking heuristic, not for game rules.
function countContinuations(wordArr) {
    if (specialMode) return 1; // heuristic not meaningful in special mode
    let count = 0;
    let consonants = 'bcdfghjklmnprstvwxz'.split('').concat(DIGRAPHS);
    for (let s = 0; s < 3; s++) {
	let options = (s === 1) ? VOWELS : consonants;
	for (let o of options) {
	    let test = wordArr.slice();
	    test[s] = o;
	    if (isValidWord(test) && wordString(test) !== wordString(wordArr)) count++;
	}
    }
    return count;
}

// ---------------------------------------------------------------------------
// DRAW LOOP
// ---------------------------------------------------------------------------

function draw() {
    drawBackground();

    if (gamePhase === 'menu') {
	drawMenu();
	return;
    }

    // Handle delayed computer turn
    if (computerTurnPending) {
	computerTurnTimer--;
	if (computerTurnTimer <= 0) {
	    computerTurnPending = false;
	    computerTakeTurn();
	}
    }

    drawComputerHand();
    drawCenterArea();
    drawHumanHand();
    drawSidePanel();
    drawButtons();

    if (errorMessageTimer > 0) {
	errorMessageTimer--;
	drawErrorBanner();
    }

    if (gamePhase === 'gameover') {
	drawGameOverOverlay();
    }
}

function drawBackground() {
    if (specialMode) {
	// Warm golden/sable sheltie-themed background
	background(255, 244, 220);
    } else {
	background(235, 245, 255);
    }
}

// ---------------------------------------------------------------------------
// MENU SCREEN
// ---------------------------------------------------------------------------

function drawMenu() {
    fill(40);
    textAlign(CENTER, CENTER);
    textSize(48);
    textStyle(BOLD);
    fill(60, 90, 200);
    text("🐷 PIG FIG WIG 🐷", width / 2, 140);

    textSize(20);
    textStyle(NORMAL);
    fill(60);
    text("A phonics word-chain card game", width / 2, 190);
    text("Change one letter at a time to make new words!", width / 2, 220);

    // Start normal game button
    drawMenuButton(width / 2 - 150, 300, 300, 60, "▶ Start Game (vs Computer)", color(70, 160, 90));

    // DARCY/DAISY special mode button
    drawMenuButton(width / 2 - 200, 390, 400, 70, "🐾 DARCY & DAISY MODE 🐾", color(200, 150, 60));

    textSize(14);
    fill(90);
    text("Darcy & Daisy Mode: a special sheltie-themed word chain from DAISY to DARCY!", width / 2, 480);
}

function drawMenuButton(x, y, w, h, label, col) {
    push();
    rectMode(CORNER);
    fill(col);
    stroke(40);
    strokeWeight(3);
    rect(x, y, w, h, 12);
    fill(255);
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(20);
    textStyle(BOLD);
    text(label, x + w / 2, y + h / 2);
    pop();
}

// ---------------------------------------------------------------------------
// COMPUTER HAND (top area, face-down)
// ---------------------------------------------------------------------------

function drawComputerHand() {
    push();
    textAlign(CENTER, CENTER);
    fill(40);
    textSize(16);
    textStyle(BOLD);
    text("Computer's Hand (" + computerHand.length + " cards)", width / 2, 25);

    let totalW = computerHand.length * (CARD_W + 8);
    let startX = width / 2 - totalW / 2;
    for (let i = 0; i < computerHand.length; i++) {
	let x = startX + i * (CARD_W + 8);
	let y = 40;
	drawFaceDownCard(x, y);
    }
    pop();
}

function drawFaceDownCard(x, y) {
    push();
    rectMode(CORNER);
    fill(90, 100, 160);
    stroke(40);
    strokeWeight(2);
    rect(x, y, CARD_W, CARD_H, 8);
    fill(255, 255, 255, 60);
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(24);
    text("🂠", x + CARD_W / 2, y + CARD_H / 2);
    pop();
}

// ---------------------------------------------------------------------------
// CENTER AREA (current word, draw pile, discard)
// ---------------------------------------------------------------------------

function drawCenterArea() {
    push();
    let wordArr = specialMode ? specialWord : currentWord;
    let centerY = 230;

    // Special mode banner
    if (specialMode) {
	fill(150, 100, 30);
	textAlign(CENTER, CENTER);
	textSize(15);
	textStyle(BOLD);
	text("Darcy and Daisy are shelties! Transform DAISY into DARCY one step at a time!", width / 2, centerY - 70);

	// Show goal
	textSize(13);
	textStyle(NORMAL);
	text("Goal chain: DAISY → DOG/DOC milestones → DARCY", width / 2, centerY - 50);
    } else {
	fill(40);
	textAlign(CENTER, CENTER);
	textSize(14);
	textStyle(BOLD);
	text("CURRENT WORD", width / 2, centerY - 60);
    }

    // Draw word tiles
    let n = wordArr.length;
    let tileW = specialMode ? 100 : TILE_SIZE;
    let totalW = n * tileW + (n - 1) * 10;
    let startX = width / 2 - totalW / 2;

    for (let i = 0; i < n; i++) {
	let x = startX + i * (tileW + 10);
	let y = centerY - tileW / 2;
	drawWordTile(x, y, tileW, wordArr[i], i);
    }

    // Draw pile
    let pileX = 90;
    let pileY = centerY;
    drawFaceDownCard(pileX - CARD_W / 2, pileY - CARD_H / 2);
    fill(40);
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(14);
    textStyle(BOLD);
    text("Draw Pile", pileX, pileY + CARD_H / 2 + 15);
    text(deck.length + " cards", pileX, pileY + CARD_H / 2 + 32);

    // Discard note (informational — cards popped go under the deck per rules)
    fill(90);
    textSize(11);
    textStyle(NORMAL);
    text("(Busted cards return\nunder the draw pile)", pileX, pileY + CARD_H / 2 + 55);

    pop();
}

function drawWordTile(x, y, size, letter, slotIdx) {
    push();
    rectMode(CORNER);

    let isMilestone = specialMode && MILESTONE_WORDS.includes((specialWord.join('')).toLowerCase());
    let fillCol = color(255);
    if (isMilestone) fillCol = color(255, 245, 200);

    fill(fillCol);
    stroke(specialMode ? color(180, 130, 40) : color(50));
    strokeWeight(4);
    rect(x, y, size, size, 10);

    fill(specialMode ? color(150, 90, 20) : color(20));
    noStroke();
    textAlign(CENTER, CENTER);
    textSize(size * 0.5);
    textStyle(BOLD);
    text(letter.toUpperCase(), x + size / 2, y + size / 2);

    // Slot label below
    fill(100);
    textSize(11);
    textStyle(NORMAL);
    let labels = specialMode ? ["prefix", "middle", "suffix"] : ["onset", "vowel", "coda"];
    text(labels[slotIdx], x + size / 2, y + size + 14);
    pop();
}

// ---------------------------------------------------------------------------
// HUMAN HAND (bottom area, face-up, clickable)
// ---------------------------------------------------------------------------

function humanHandLayout() {
    let totalW = humanHand.length * (CARD_W + 10);
    let startX = width / 2 - totalW / 2;
    let y = height - CARD_H - 20;
    let positions = [];
    for (let i = 0; i < humanHand.length; i++) {
	positions.push({ x: startX + i * (CARD_W + 10), y: y });
    }
    return positions;
}

function drawHumanHand() {
    push();
    textAlign(CENTER, CENTER);
    fill(40);
    textSize(16);
    textStyle(BOLD);
    text("Your Hand (" + humanHand.length + " cards)", width / 2, height - CARD_H - 35);

    let positions = humanHandLayout();
    for (let i = 0; i < humanHand.length; i++) {
	let pos = positions[i];
	drawFaceUpCard(pos.x, pos.y, humanHand[i], i === selectedCardIndex);
    }
    pop();
}

function drawFaceUpCard(x, y, card, isSelected) {
    push();
    rectMode(CORNER);

    if (isSelected) {
	fill(255, 240, 100); // bright yellow highlight
	stroke(230, 180, 0);
	strokeWeight(4);
    } else {
	fill(255);
	stroke(cardColor(card));
	strokeWeight(4);
    }
    rect(x, y, CARD_W, CARD_H, 8);

    fill(20);
    noStroke();
    textAlign(CENTER, CENTER);
    let label = card;
    if (card === 'WILD-V') label = 'V*';
    if (card === 'WILD-C') label = 'C*';
    if (card === 'WILD-PIG') label = '🐷!';

    textSize(label.length > 2 ? 16 : 26);
    textStyle(BOLD);
    text(label.toUpperCase(), x + CARD_W / 2, y + CARD_H / 2 - 6);

    // Type label at bottom of card
    textSize(9);
    textStyle(NORMAL);
    fill(90);
    let t = cardType(card);
    text(t, x + CARD_W / 2, y + CARD_H - 12);
    pop();
}

// ---------------------------------------------------------------------------
// SIDE PANEL (status messages, turn indicator, counts)
// ---------------------------------------------------------------------------

function drawSidePanel() {
    push();
    let panelX = width - 190;
    let panelY = 130;
    let panelW = 175;
    let panelH = 220;

    fill(255, 255, 255, 230);
    stroke(180);
    strokeWeight(2);
    rect(panelX, panelY, panelW, panelH, 10);

    noStroke();
    fill(40);
    textAlign(LEFT, TOP);
    textSize(14);
    textStyle(BOLD);
    text("GAME STATUS", panelX + 12, panelY + 10);

    textStyle(NORMAL);
    textSize(12);
    fill(turn === 'human' ? color(30, 130, 60) : color(180, 60, 60));
    text("Turn: " + (turn === 'human' ? "YOU" : "COMPUTER"), panelX + 12, panelY + 35);

    fill(40);
    text("Your cards: " + humanHand.length, panelX + 12, panelY + 55);
    text("Computer cards: " + computerHand.length, panelX + 12, panelY + 73);
    text("Draw pile: " + deck.length, panelX + 12, panelY + 91);

    if (specialMode && milestonesHit.length > 0) {
	text("Milestones: " + milestonesHit.join(', ').toUpperCase(), panelX + 12, panelY + 109);
    }

    // Wrapped status message
    textSize(11);
    fill(60);
    text(statusMessage, panelX + 12, panelY + 130, panelW - 24, panelH - 140);
    pop();
}

// ---------------------------------------------------------------------------
// BUTTONS
// ---------------------------------------------------------------------------

let buttonRects = {}; // stores current-frame button hitboxes for click handling

function drawButtons() {
    buttonRects = {};
    push();
    textAlign(CENTER, CENTER);

    //  let by = 130;
    let by = 30;

    if (turn === 'human' && gamePhase === 'play') {
	if (awaitingDecision) {
	    // "Keep Going" and "Stop Turn" buttons after a valid play
	    buttonRects.keepGoing = { x: width - 190, y: by, w: 175, h: 40 };
	    //      buttonRects.keepGoing = { x: width - 190, y: by, w: 175, h: 40 };
	    drawButton(buttonRects.keepGoing, "▶ Keep Going", color(70, 160, 90));

	    buttonRects.stopTurn = { x: width - 190, y: by + 50, w: 175, h: 40 };
	    drawButton(buttonRects.stopTurn, "⏹ Stop Turn", color(180, 90, 90));
	} else {
	    // Draw Card + End Turn available any time it's the human's turn
	    buttonRects.drawCard = { x: width - 190, y: by, w: 175, h: 40 };
	    drawButton(buttonRects.drawCard, "🂠 Draw Card", color(90, 110, 180));

	    buttonRects.endTurn = { x: width - 190, y: by + 50, w: 175, h: 40 };
	    drawButton(buttonRects.endTurn, "⏹ End Turn", color(150, 150, 150));
	}
    }

    if (gamePhase === 'gameover') {
	buttonRects.restart = { x: width / 2 - 100, y: height / 2 + 60, w: 200, h: 50 };
	drawButton(buttonRects.restart, "🔄 Play Again", color(70, 130, 200));
    }
    pop();
}

function drawButton(rectDef, label, col) {
    push();
    rectMode(CORNER);
    fill(col);
    stroke(30);
    strokeWeight(2);
    rect(rectDef.x, rectDef.y, rectDef.w, rectDef.h, 8);
    fill(255);
    noStroke();
    textSize(14);
    textStyle(BOLD);
    textAlign(CENTER, CENTER);
    text(label, rectDef.x + rectDef.w / 2, rectDef.y + rectDef.h / 2);
    pop();
}

// ---------------------------------------------------------------------------
// ERROR BANNER / GAME OVER OVERLAY
// ---------------------------------------------------------------------------

function drawErrorBanner() {
    push();
    fill(220, 60, 60, 220);
    noStroke();
    rectMode(CORNER);
    rect(width / 2 - 220, 5, 440, 30, 8);
    fill(255);
    textAlign(CENTER, CENTER);
    textSize(14);
    textStyle(BOLD);
    text("⚠ " + errorMessage, width / 2, 20);
    pop();
}

function drawGameOverOverlay() {
    push();
    fill(0, 0, 0, 150);
    rect(0, 0, width, height);

    fill(255);
    textAlign(CENTER, CENTER);
    textSize(40);
    textStyle(BOLD);
    text(winner === 'human' ? "🎉 YOU WIN! 🎉" : "Computer Wins!", width / 2, height / 2 - 40);

    textSize(18);
    textStyle(NORMAL);
    text(statusMessage, width / 2, height / 2);
    pop();
}

// ---------------------------------------------------------------------------
// INPUT HANDLING
// ---------------------------------------------------------------------------

function mouseClicked() {
    if (gamePhase === 'menu') {
	handleMenuClick();
	return;
    }

    if (gamePhase === 'gameover') {
	if (pointInRect(mouseX, mouseY, buttonRects.restart)) {
	    gamePhase = 'menu';
	}
	return;
    }

    // Only allow interaction during the human's turn
    if (turn !== 'human') return;

    // Check button clicks first
    if (awaitingDecision) {
	if (pointInRect(mouseX, mouseY, buttonRects.keepGoing)) {
	    awaitingDecision = false;
	    statusMessage = "Keep going! Click another card to play, or Stop Turn / Draw Card.";
	    return;
	}
	if (pointInRect(mouseX, mouseY, buttonRects.stopTurn)) {
	    endTurn();
	    return;
	}
	return; // while awaiting decision, ignore card/slot clicks
    } else {
	if (pointInRect(mouseX, mouseY, buttonRects.drawCard)) {
	    drawCard('human');
	    return;
	}
	if (pointInRect(mouseX, mouseY, buttonRects.endTurn)) {
	    endTurn();
	    return;
	}
    }

    // Check hand card clicks
    let positions = humanHandLayout();
    for (let i = 0; i < positions.length; i++) {
	let pos = positions[i];
	if (mouseX >= pos.x && mouseX <= pos.x + CARD_W && mouseY >= pos.y && mouseY <= pos.y + CARD_H) {
	    selectedCardIndex = (selectedCardIndex === i) ? -1 : i;
	    return;
	}
    }

    // Check word slot clicks (only meaningful if a card is selected)
    if (selectedCardIndex >= 0) {
	let wordArr = specialMode ? specialWord : currentWord;
	let n = wordArr.length;
	let tileW = specialMode ? 100 : TILE_SIZE;
	let centerY = 230;
	let totalW = n * tileW + (n - 1) * 10;
	let startX = width / 2 - totalW / 2;

	for (let i = 0; i < n; i++) {
	    let x = startX + i * (tileW + 10);
	    let y = centerY - tileW / 2;
	    if (mouseX >= x && mouseX <= x + tileW && mouseY >= y && mouseY <= y + tileW) {
		let ok = playCard('human', selectedCardIndex, i);
		if (!ok) {
		    showError("Invalid move! That card can't replace that slot.");
		}
		return;
	    }
	}
    }
}

function handleMenuClick() {
    // Start Game button
    if (pointInRect(mouseX, mouseY, { x: width / 2 - 150, y: 300, w: 300, h: 60 })) {
	startNewGame(false);
	return;
    }
    // DARCY & DAISY mode button
    if (pointInRect(mouseX, mouseY, { x: width / 2 - 200, y: 390, w: 400, h: 70 })) {
	startNewGame(true);
	return;
    }
}

function pointInRect(px, py, r) {
    if (!r) return false;
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

// ---------------------------------------------------------------------------
// END OF FILE
// ---------------------------------------------------------------------------





