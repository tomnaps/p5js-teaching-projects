/*
  PIG FIG WIG  -  a p5.js version of the word-chain card game

  Players take turns covering ONE letter of the word on the table to make a
  new word:  pig -> peg -> leg -> ...   The first player to use up all of
  their cards wins.  Everyone shares one device and passes it around.

  The rules follow the instruction sheet that comes with the card game.

  HOW THIS FILE IS ORGANIZED

    Part 1.  Settings and rules     the numbers and choices you may want to change
    Part 2.  Checking words         asks dictionaryapi.dev whether a word is real
    Part 3.  Cards                  building, shuffling and drawing from the deck
    Part 4.  The game algorithm     turns, moves, winning
    Part 5.  p5.js entry points     setup, draw, mousePressed, windowResized
    Part 6.  Screens                what is shown at each stage of the game
    Part 7.  Drawing helpers        cards, buttons, text, the pig

  Parts 2, 3 and 4 never draw anything.  Parts 6 and 7 never change the game
  except by calling functions in Part 4 when the player taps something.

  THE MAIN DATA STRUCTURES

    card      { label, choices }
              label    the name used in CARD_COUNTS, such as "a" or "wild-vowel"
              choices  every sound the card can stand for.  An ordinary card
                       has one choice.  A wild card has several.

    tile      { card, sound }
              A card lying on the table, and the sound it is standing for.

    wordRow   an array of tiles, such as p-i-g.  This is the word on the table.

    move      { position, handIndex, sound }
              position   which letter of the word is being covered (0 is first)
              handIndex  which of the player's cards is covering it
              sound      the sound chosen for that card

    game      everything about the game in progress (see startGame)
*/


// ===========================================================================
// Part 1.  Settings and rules
// ===========================================================================

// How many of each card are in the deck, from the spreadsheet (80 cards).
const CARD_COUNTS = {
  a: 4, b: 3, c: 3, d: 2, e: 4, f: 3, g: 3, h: 3, i: 4, j: 2, k: 1, l: 2, m: 3,
  n: 3, o: 4, p: 5, q: 0, r: 3, s: 3, t: 3, u: 4, v: 1, w: 2, x: 1, y: 0, z: 1,
  sh: 2, ch: 2,
  "wild-const": 3, "wild-vowel": 3, "wild-pig": 3
};

const VOWELS = ["a", "e", "i", "o", "u"];
const CONSONANTS = [..."bcdfghjklmnpqrstvwxyz"];

// The letters a wild card can stand for.
const WILD_CARD_CHOICES = {
  "wild-const": CONSONANTS,
  "wild-vowel": VOWELS,
  "wild-pig": [...VOWELS, ...CONSONANTS].sort()
};

const WILD_CARD_NAMES = {
  "wild-const": "wild consonant",
  "wild-vowel": "wild vowel",
  "wild-pig": "wild pig"
};

// Rules from the instruction sheet.
const STARTING_WORD = ["p", "i", "g"];
const CARDS_DEALT = 5;             // cards dealt to each player
const MAX_DRAWS_PER_TURN = 2;      // cards you may draw when you can't make a word
const CARDS_DRAWN_FOR_DISCARD = 2; // cards you must draw when you discard one

// Questions the instruction sheet does not answer.
const MAY_REPEAT_A_WORD = true;           // Tom's choice: a word may be used again
const MAY_DISCARD_AFTER_DRAWING = false;  // may you draw, then discard, in one turn?

// Choices made for this computer version.
const MAX_PLAYERS = 5;
const WORD_NEEDS_A_VOWEL = true;          // rejects abbreviations such as "fg"
const HIDE_HANDS_BETWEEN_TURNS = true;    // show a "pass the device" screen
const PLAYER_NAMES = ["Player 1", "Player 2", "Player 3", "Player 4", "Player 5"];

// Words you never want accepted, even if they are in the dictionary.
const BLOCKED_WORDS = [];


// ===========================================================================
// Part 2.  Checking words
//
// A "word checker" is any object with this one method:
//
//     async check(sounds)
//
// where sounds is an array such as ["sh", "i", "p"].  It returns
//     "valid"      it is a word
//     "invalid"    it is not a word
//     "unknown"    no answer could be found (no internet, site is busy)
//
// The sounds are passed as an array, not as the string "ship", so that a
// checker based on phonics can tell the single sound "sh" from "s" then "h".
// To use a different checker, write another object with a check method and
// change the one line that sets wordChecker.
// ===========================================================================

const DICTIONARY_URL = "https://api.dictionaryapi.dev/api/v2/entries/en/";
const DICTIONARY_TIMEOUT_MS = 8000;

const dictionaryWordChecker = {
  // Answers already received, so that no word is looked up twice.
  answers: new Map(),

  async check(sounds) {
    const word = sounds.join("");
    if (this.answers.has(word)) {
      return this.answers.get(word);
    }
    const answer = await this.askDictionary(word);
    if (answer !== "unknown") {
      this.answers.set(word, answer);
    }
    return answer;
  },

  // The site replies with status 200 when it has a definition and 404 when it
  // has none.  Any other status (such as 429, too many requests) tells us
  // nothing about the word.  The site is broader than a child's dictionary: it
  // accepts a few odd words, such as "jat".  See BLOCKED_WORDS in Part 1.
  async askDictionary(word) {
    try {
      const response = await fetch(DICTIONARY_URL + encodeURIComponent(word), {
        signal: AbortSignal.timeout(DICTIONARY_TIMEOUT_MS)
      });
      if (response.ok) return "valid";
      if (response.status === 404) return "invalid";
      return "unknown";
    } catch (error) {
      console.log("Dictionary lookup failed for " + word + ": " + error);
      return "unknown";
    }
  }
};

const wordChecker = dictionaryWordChecker;


// ===========================================================================
// Part 3.  Cards
// ===========================================================================

function makeCard(label) {
  return { label: label, choices: WILD_CARD_CHOICES[label] || [label] };
}

function isWild(card) {
  return card.choices.length > 1;
}

function buildDeck() {
  const deck = [];
  for (const label in CARD_COUNTS) {
    for (let copy = 0; copy < CARD_COUNTS[label]; copy++) {
      deck.push(makeCard(label));
    }
  }
  return deck;
}

// Takes the first card with this label out of the deck and returns it.
function removeCardFromDeck(deck, label) {
  const index = deck.findIndex(card => card.label === label);
  return deck.splice(index, 1)[0];
}

function thereIsACardToDraw() {
  return game.drawPile.length > 0 || game.coveredCards.length > 0;
}

// Takes the top card of the draw pile.  When the pile is empty, the cards that
// have been covered up on the table are shuffled to make a new one.
function takeCardFromDrawPile() {
  if (game.drawPile.length === 0) {
    game.drawPile = shuffle(game.coveredCards);
    game.coveredCards = [];
  }
  return game.drawPile.pop();
}

// Gives the current player up to count cards, fewer if the cards run out.
function dealToCurrentPlayer(count) {
  for (let i = 0; i < count && thereIsACardToDraw(); i++) {
    currentHand().push(takeCardFromDrawPile());
  }
}

// The top of the draw pile is the end of the array, so the bottom is the front.
function putAtBottomOfDrawPile(card) {
  game.drawPile.unshift(card);
}


// ===========================================================================
// Part 4.  The game algorithm
//
// game.stage says what we are waiting for:
//
//   "setup"       choosing the kind of game and the number of players
//   "passDevice"  waiting for the next player to take the device
//   "choose"      the player is choosing a card and the letter it will cover
//   "pickSound"   the player is choosing a letter for a wild card
//   "preview"     the new word is showing; check it or take it back
//   "checking"    waiting for the word checker
//   "noAnswer"    the word checker could not give an answer
//   "askPlayers"  not in the dictionary; the players decide if it sounds right
//   "confirmQuit" the player tapped Quit
//   "gameOver"
//
// The path through one turn is
//
//   passDevice -> choose -> (pickSound) -> preview -> checking -> next turn
//                   ^                                    |
//                   +------------ not a word ------------+
//
// Instead of making a word, a player may draw up to MAX_DRAWS_PER_TURN cards
// (playing as soon as possible) or discard one card and draw two.
// ===========================================================================

// Chosen on the first screen, and remembered from one game to the next.
//
//   cooperative   All hands are face up.  The game ends when every player is
//                 out of cards, and everyone wins together.
//   spellBySound  For beginning readers.  A word that is not in the dictionary
//                 still counts if the players agree that it sounds like a real
//                 word, such as "nat" for "gnat".
const options = { cooperative: false, spellBySound: false };

let game = { stage: "setup" };

function startGame(numberOfPlayers) {
  const deck = buildDeck();
  const startingRow = STARTING_WORD.map(
    sound => ({ card: removeCardFromDeck(deck, sound), sound: sound })
  );

  game = {
    stage: "choose",
    // Playing alone is the same as a cooperative game with one player.
    cooperative: options.cooperative || numberOfPlayers === 1,
    players: [],                 // each is { name, hand }
    currentPlayer: 0,            // index into players
    drawPile: shuffle(deck),
    coveredCards: [],            // cards replaced by later cards
    wordRow: startingRow,
    wordsPlayed: [STARTING_WORD.join("")],
    selectedCard: null,          // index in the current player's hand, or null
    move: null,                  // the move being tried
    cardsDrawn: 0,               // cards the current player has drawn this turn
    turnsStuck: 0,               // turns in a row in which nothing could be done
    winners: [],
    message: ""
  };

  for (let i = 0; i < numberOfPlayers; i++) {
    const hand = [];
    for (let n = 0; n < CARDS_DEALT; n++) {
      hand.push(takeCardFromDrawPile());
    }
    game.players.push({ name: PLAYER_NAMES[i], hand: hand });
  }
  startTurn(0, numberOfPlayers > 1 ? "The youngest player goes first." : "");
}

function currentHand() {
  return game.players[game.currentPlayer].hand;
}

function startTurn(playerIndex, news) {
  game.currentPlayer = playerIndex;
  game.selectedCard = null;
  game.move = null;
  game.cardsDrawn = 0;
  game.message = (news + " Tap one of your cards.").trim();

  const mustPassDevice = !game.cooperative && HIDE_HANDS_BETWEEN_TURNS;
  game.news = news;
  game.stage = mustPassDevice ? "passDevice" : "choose";
}

function endTurn(news) {
  const playersStillIn = game.players.filter(player => player.hand.length > 0);

  if (game.cooperative && playersStillIn.length === 0) {
    endGame(game.players);
  } else if (!game.cooperative && currentHand().length === 0) {
    endGame([game.players[game.currentPlayer]]);
  } else if (game.turnsStuck >= playersStillIn.length) {
    endGame(playersWithFewestCards());
  } else {
    startTurn(nextPlayerWithCards(), news);
  }
}

// In a cooperative game, players who are out of cards are skipped.
function nextPlayerWithCards() {
  let next = game.currentPlayer;
  do {
    next = (next + 1) % game.players.length;
  } while (game.players[next].hand.length === 0);
  return next;
}

function playersWithFewestCards() {
  const fewest = Math.min(...game.players.map(player => player.hand.length));
  return game.players.filter(player => player.hand.length === fewest);
}

function endGame(winners) {
  game.winners = winners;
  game.stage = "gameOver";
}

// ----- Choosing a move -----

function selectCard(handIndex) {
  game.selectedCard = handIndex;
  game.message = "Now tap the letter you want to cover.";
}

// Called when the player taps a letter of the word on the table.
function chooseLetterToCover(position) {
  game.move = { position: position, handIndex: game.selectedCard, sound: null };
  const card = currentHand()[game.selectedCard];
  if (isWild(card)) {
    game.stage = "pickSound";
  } else {
    chooseSound(card.choices[0]);
  }
}

function chooseSound(sound) {
  game.move.sound = sound;
  game.stage = "preview";
}

function takeMoveBack(message) {
  game.move = null;
  game.selectedCard = null;
  game.message = message;
  game.stage = "choose";
}

// Returns the word row as it would be after the move.  Changes nothing.
function rowAfterMove(wordRow, move, hand) {
  const newRow = [...wordRow];
  newRow[move.position] = { card: hand[move.handIndex], sound: move.sound };
  return newRow;
}

function soundsInRow(row) {
  return row.map(tile => tile.sound);
}

function wordInRow(row) {
  return soundsInRow(row).join("");
}

// ----- Judging a move -----

// Checks everything that does not need a dictionary.  Returns a sentence saying
// what is wrong, or null if nothing is.
function findRuleProblem(newRow) {
  const word = wordInRow(newRow);

  if (word === wordInRow(game.wordRow)) {
    return "You cannot cover a letter with the same letter.";
  }
  if (!MAY_REPEAT_A_WORD && game.wordsPlayed.includes(word)) {
    return "The word " + word + " was already used.";
  }
  if (WORD_NEEDS_A_VOWEL && ![...word].some(letter => letter === "y" || VOWELS.includes(letter))) {
    return "A word needs a vowel.";
  }
  if (BLOCKED_WORDS.includes(word)) {
    return "Try a different word.";
  }
  return null;
}

async function checkMove() {
  const newRow = rowAfterMove(game.wordRow, game.move, currentHand());
  const problem = findRuleProblem(newRow);
  if (problem !== null) {
    takeMoveBack(problem + " Try again.");
    return;
  }

  game.stage = "checking";
  const verdict = await wordChecker.check(soundsInRow(newRow));

  if (verdict === "valid") {
    acceptMove();
  } else if (verdict === "invalid" && options.spellBySound) {
    game.stage = "askPlayers";
  } else if (verdict === "invalid") {
    takeMoveBack("The dictionary does not have " + wordInRow(newRow) + ". Try again.");
  } else {
    game.stage = "noAnswer";
  }
}

// Carries out game.move for real.
function acceptMove() {
  const move = game.move;
  const newRow = rowAfterMove(game.wordRow, move, currentHand());

  game.coveredCards.push(game.wordRow[move.position].card);
  currentHand().splice(move.handIndex, 1);
  game.wordRow = newRow;
  game.wordsPlayed.push(wordInRow(newRow));
  game.turnsStuck = 0;
  endTurn(game.players[game.currentPlayer].name + " made " + wordInRow(newRow) + "!");
}

// ----- When the player cannot, or does not want to, make a word -----

function mayDraw() {
  return game.cardsDrawn < MAX_DRAWS_PER_TURN && thereIsACardToDraw();
}

function drawACard() {
  dealToCurrentPlayer(1);
  game.cardsDrawn++;
  game.selectedCard = null;
  const newCard = currentHand()[currentHand().length - 1];
  game.message = "You drew " + nameOfCard(newCard) + ". Can you make a word now?";
}

function passTurn() {
  if (game.cardsDrawn === 0) {
    game.turnsStuck++;
  } else {
    game.turnsStuck = 0;
  }
  endTurn("");
}

function mayDiscard() {
  return game.selectedCard !== null && thereIsACardToDraw() &&
         (game.cardsDrawn === 0 || MAY_DISCARD_AFTER_DRAWING);
}

// Trades the selected card for new ones.  The new cards are drawn before the
// old one goes under the pile, so the player cannot get the same card back.
function discardSelectedCard() {
  const discarded = currentHand().splice(game.selectedCard, 1)[0];
  dealToCurrentPlayer(CARDS_DRAWN_FOR_DISCARD);
  putAtBottomOfDrawPile(discarded);
  game.turnsStuck = 0;
  endTurn(game.players[game.currentPlayer].name + " discarded a card and drew more.");
}

function nameOfCard(card) {
  return isWild(card) ? "a " + WILD_CARD_NAMES[card.label] : card.label;
}


// ===========================================================================
// Part 5.  p5.js entry points
//
// draw() repaints the whole screen from the game object on every frame.  While
// painting, each thing that can be tapped is added to tapTargets, so
// mousePressed() only has to find which target was hit.
// ===========================================================================

let tapTargets = [];    // each is { box, action }

function setup() {
  const canvas = createCanvas(windowWidth, windowHeight);
  canvas.elt.style.touchAction = "manipulation";    // no zoom on a double tap
  frameRate(30);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function draw() {
  tapTargets = [];
  background(COLORS.table);
  const areas = computeScreenAreas();

  if (game.stage === "setup") {
    drawSetupScreen();
  } else if (game.stage === "passDevice") {
    drawPassDeviceScreen();
  } else if (game.stage === "gameOver") {
    drawGameOverScreen();
  } else {
    drawTableScreen(areas);
    if (game.stage === "pickSound") drawSoundPicker();
    if (game.stage === "confirmQuit") drawQuitQuestion();
  }
}

// On a touchscreen p5.js calls this for taps as well.
function mousePressed() {
  // Search backwards, because the targets added last are drawn on top.
  for (let i = tapTargets.length - 1; i >= 0; i--) {
    if (isInside(mouseX, mouseY, tapTargets[i].box)) {
      tapTargets[i].action();
      return;
    }
  }
}

function addTapTarget(box, action) {
  tapTargets.push({ box: box, action: action });
}


// ===========================================================================
// Part 6.  Screens
//
// A "box" is a rectangle { x, y, w, h } with (x, y) at its top left corner.
// ===========================================================================

// Divides the screen, top to bottom, into the areas of the table screen.  Each
// number is that area's share of the screen height.
function computeScreenAreas() {
  const sharesWithHiddenHands = [
    ["header", 0.09], ["cardsLeft", 0.05], ["wordsPlayed", 0.06], ["word", 0.27],
    ["message", 0.11], ["buttons", 0.12], ["hand", 0.28]
  ];
  const sharesWithAllHandsShowing = [
    ["header", 0.09], ["wordsPlayed", 0.05], ["word", 0.23],
    ["message", 0.10], ["buttons", 0.11], ["hand", 0.22], ["otherHands", 0.18]
  ];
  const shares = allHandsAreShowing() ? sharesWithAllHandsShowing : sharesWithHiddenHands;
  const margin = 0.02 * height;
  const areaWidth = min(width * 0.94, 1000);
  const areas = {};
  let y = margin / 2;
  for (const [name, share] of shares) {
    const areaHeight = share * (height - margin);
    areas[name] = { x: (width - areaWidth) / 2, y: y, w: areaWidth, h: areaHeight };
    y += areaHeight;
  }
  return areas;
}

function allHandsAreShowing() {
  return game.stage !== "setup" && game.cooperative && game.players.length > 1;
}

function drawTableScreen(areas) {
  drawHeader(areas.header);
  if (allHandsAreShowing()) {
    drawOtherHands(areas.otherHands);
  } else {
    drawTextInBox(cardsLeftSummary(), areas.cardsLeft, readingSize(18), COLORS.quietText);
  }
  drawTextInBox(recentWords(areas.wordsPlayed), areas.wordsPlayed, readingSize(22), COLORS.quietText);
  drawWord(areas.word);
  drawTextInBox(messageForStage(), areas.message, readingSize(26), COLORS.text);
  drawTableButtons(areas.buttons);
  drawHand(areas.hand);
}

function drawHeader(area) {
  const quitWidth = min(90, area.w * 0.22);
  const name = game.players[game.currentPlayer].name;
  drawTextInBox(name, shrinkBox({ ...area, x: area.x + quitWidth, w: area.w - 2 * quitWidth }, 2),
                readingSize(32), COLORS.text);
  if (game.stage === "choose") {
    const quitBox = { x: area.x + area.w - quitWidth, y: area.y, w: quitWidth, h: area.h };
    drawButton("Quit", shrinkBox(quitBox, 4), COLORS.quietButton, () => {
      game.stage = "confirmQuit";
    });
  }
}

function cardsLeftSummary() {
  const counts = game.players.map(player => player.name + ": " + player.hand.length);
  return "Cards left:  " + counts.join("   ");
}

// The most recent words, as many as fit in the box at a readable size.
function recentWords(box) {
  textSize(readingSize(22));
  let count = game.wordsPlayed.length;
  let line = game.wordsPlayed.join(" → ");
  while (textWidth(line) > box.w && count > 1) {
    count--;
    line = "… → " + game.wordsPlayed.slice(-count).join(" → ");
  }
  return line;
}

function messageForStage() {
  if (game.stage === "preview") return "Say your new word out loud. Is it right?";
  if (game.stage === "checking") return "Looking in the dictionary" + ".".repeat(1 + floor(frameCount / 10) % 3);
  if (game.stage === "noAnswer") return "The dictionary did not answer. Is the internet working?";
  if (game.stage === "askPlayers") return "Not in the dictionary. Does it sound like a real word?";
  return game.message;
}

// Draws the word on the table.  While a move is being tried, draws the word as
// it would be after the move, with the new tile highlighted.
function drawWord(area) {
  const isTryingMove = ["preview", "checking", "noAnswer", "askPlayers"].includes(game.stage);
  const row = isTryingMove
    ? rowAfterMove(game.wordRow, game.move, currentHand())
    : game.wordRow;

  const boxes = arrangeInRow(row.length, area, CARD_HEIGHT_RATIO, 170);
  row.forEach((tile, i) => {
    drawTile(tile, shrinkBox(boxes[i], boxes[i].w * 0.05), isTryingMove && i === game.move.position);
    if (game.stage === "choose") {
      addTapTarget(boxes[i], () => {
        if (game.selectedCard === null) {
          game.message = "First tap a card in your hand.";
        } else {
          chooseLetterToCover(i);
        }
      });
    }
  });
}

function drawTableButtons(area) {
  const buttons = [];    // each is [label, color, action]
  const takeBack = ["Take it back", COLORS.quietButton, () => takeMoveBack("Tap one of your cards.")];

  if (game.stage === "choose") {
    if (mayDiscard()) {
      const label = "Discard, draw " + CARDS_DRAWN_FOR_DISCARD;
      buttons.push([label, COLORS.quietButton, discardSelectedCard]);
    }
    if (mayDraw()) {
      buttons.push(["Draw a card", COLORS.button, drawACard]);
    } else {
      buttons.push(["End my turn", COLORS.button, passTurn]);
    }
  } else if (game.stage === "preview") {
    buttons.push(takeBack, ["Check my word", COLORS.goButton, checkMove]);
  } else if (game.stage === "noAnswer") {
    buttons.push(takeBack,
                 ["We agree it is a word", COLORS.button, acceptMove],
                 ["Check again", COLORS.goButton, checkMove]);
  } else if (game.stage === "askPlayers") {
    buttons.push(takeBack, ["Yes, it sounds right", COLORS.goButton, acceptMove]);
  }

  const buttonWidth = min(area.w / max(buttons.length, 1), 260);
  const left = area.x + (area.w - buttonWidth * buttons.length) / 2;
  buttons.forEach(([label, color, action], i) => {
    const box = { x: left + i * buttonWidth, y: area.y, w: buttonWidth, h: area.h };
    drawButton(label, shrinkBox(box, 5), color, action);
  });
}

function drawHand(area) {
  const hand = currentHand();
  const boxes = arrangeInGrid(hand.length, area, CARD_HEIGHT_RATIO, 110);
  hand.forEach((card, i) => {
    const isBeingPlayed = game.move !== null && game.move.handIndex === i;
    if (isBeingPlayed && game.stage !== "pickSound") return;    // it is up in the word
    const box = shrinkBox(boxes[i], boxes[i].w * 0.06);
    drawCard(card, box, i === game.selectedCard);
    if (game.stage === "choose") {
      addTapTarget(boxes[i], () => selectCard(i));
    }
  });
}

// In a cooperative game, shows the other players' cards, face up and small,
// with one column for each player.
function drawOtherHands(area) {
  const others = game.players.filter((player, i) => i !== game.currentPlayer);
  const columnWidth = area.w / others.length;
  others.forEach((player, i) => {
    const column = { x: area.x + i * columnWidth, y: area.y, w: columnWidth, h: area.h };
    const nameBox = { ...column, h: area.h * 0.25 };
    const cardsBox = { ...column, y: area.y + nameBox.h, h: area.h - nameBox.h };
    const label = player.hand.length > 0 ? player.name : player.name + " is out!";
    drawTextInBox(label, shrinkBox(nameBox, 2), readingSize(16), COLORS.quietText);
    const boxes = arrangeInGrid(player.hand.length, shrinkBox(cardsBox, 3), CARD_HEIGHT_RATIO, 60);
    player.hand.forEach((card, n) => {
      drawCard(card, shrinkBox(boxes[n], boxes[n].w * 0.06), false);
    });
  });
}

function drawSoundPicker() {
  const panel = drawPanel();
  const card = currentHand()[game.move.handIndex];
  const titleBox = { ...panel, h: panel.h * 0.16 };
  const choicesBox = { ...panel, y: panel.y + panel.h * 0.17, h: panel.h * 0.65 };
  const cancelBox = { ...panel, y: panel.y + panel.h * 0.84, h: panel.h * 0.15 };

  drawTextInBox("Which letter will your wild card be?", shrinkBox(titleBox, 6), 28, COLORS.text);
  const boxes = arrangeInGrid(card.choices.length, shrinkBox(choicesBox, 8), 1, 90);
  card.choices.forEach((sound, i) => {
    drawButton(sound, shrinkBox(boxes[i], 3), colorForSound(sound), () => chooseSound(sound));
  });
  drawButton("Take it back", centeredBox(cancelBox, 200), COLORS.quietButton,
             () => takeMoveBack("Tap one of your cards."));
}

function drawQuitQuestion() {
  const panel = drawPanel();
  drawTextInBox("Stop this game?", { ...panel, h: panel.h * 0.4 }, 34, COLORS.text);
  const row = { ...panel, y: panel.y + panel.h * 0.45, h: min(80, panel.h * 0.3) };
  const half = panel.w / 2;
  drawButton("Keep playing", centeredBox({ ...row, w: half }, 220), COLORS.goButton,
             () => { game.stage = "choose"; });
  drawButton("Stop", centeredBox({ ...row, x: row.x + half, w: half }, 220), COLORS.quietButton,
             () => { game = { stage: "setup" }; });
}

// The pass-the-device and game-over screens share one plan: a pig,
// a large title, some smaller text, and a row of buttons.
function drawSimpleScreen(title, details, buttons) {
  const pageWidth = min(width * 0.92, 700);
  const x = (width - pageWidth) / 2;
  drawPig(width / 2, height * 0.24, min(height * 0.34, width * 0.6));
  drawTextInBox(title, { x: x, y: height * 0.44, w: pageWidth, h: height * 0.13 }, readingSize(56), COLORS.text);
  drawTextInBox(details, { x: x, y: height * 0.57, w: pageWidth, h: height * 0.19 }, readingSize(26), COLORS.text);

  const buttonWidth = min(pageWidth / buttons.length, 280);
  const left = (width - buttonWidth * buttons.length) / 2;
  buttons.forEach(([label, action], i) => {
    const box = { x: left + i * buttonWidth, y: height * 0.79, w: buttonWidth, h: min(height * 0.15, 90) };
    drawButton(label, shrinkBox(box, 5), COLORS.goButton, action);
  });
}

function drawSetupScreen() {
  const pageWidth = min(width * 0.92, 700);
  // Makes a full-width box from its top and height, given as shares of the screen.
  const strip = (top, share) =>
    ({ x: (width - pageWidth) / 2, y: top * height, w: pageWidth, h: share * height });

  drawPig(width / 2, height * 0.15, min(height * 0.24, width * 0.5));
  drawTextInBox("Pig Fig Wig", strip(0.29, 0.10), readingSize(50), COLORS.text);
  drawTextInBox("Cover one letter to make a new word. Use up your cards to win!",
                strip(0.39, 0.10), readingSize(22), COLORS.text);
  drawChoice(strip(0.50, 0.10), "Race to win", "Work together", "cooperative");
  drawChoice(strip(0.61, 0.10), "Correct spelling", "Spell by sound", "spellBySound");
  drawTextInBox("How many players?", strip(0.73, 0.07), readingSize(26), COLORS.text);

  const boxes = arrangeInRow(MAX_PLAYERS, strip(0.80, 0.15), 1, 140);
  boxes.forEach((box, i) => {
    drawButton(String(i + 1), shrinkBox(box, 5), COLORS.goButton, () => startGame(i + 1));
  });
}

// Draws two buttons side by side that turn one of the options off or on.
function drawChoice(area, labelWhenOff, labelWhenOn, optionName) {
  const half = area.w / 2;
  [[labelWhenOff, false], [labelWhenOn, true]].forEach(([label, value], i) => {
    const box = shrinkBox({ ...area, x: area.x + i * half, w: half }, 3);
    const isChosen = options[optionName] === value;
    drawButton((isChosen ? "✓ " : "") + label, box,
               isChosen ? COLORS.button : COLORS.unchosenButton,
               () => { options[optionName] = value; });
  });
}

function drawPassDeviceScreen() {
  const name = game.players[game.currentPlayer].name;
  const details = (game.news + " The word is now " + wordInRow(game.wordRow) + ".").trim();
  drawSimpleScreen(name + ", it is your turn", details,
                   [["I'm ready", () => { game.stage = "choose"; }]]);
}

function drawGameOverScreen() {
  const names = game.winners.map(player => player.name).join(" and ");
  const usedAllCards = game.turnsStuck === 0;
  const wordsMade = game.wordsPlayed.length - 1;    // not counting the starting word

  let title, ending;
  if (game.cooperative) {
    title = usedAllCards ? "You did it!" : "No more moves";
    ending = usedAllCards ? "All the cards are used up." : "There are no cards left to draw.";
  } else {
    title = names + (game.winners.length === 1 ? " wins!" : " tie!");
    ending = usedAllCards ? "All the cards are used up." : "Nobody could play, so the fewest cards wins.";
  }
  drawSimpleScreen(title, ending + " New words made: " + wordsMade,
                   [["Play again", () => { game = { stage: "setup" }; }]]);
}


// ===========================================================================
// Part 7.  Drawing helpers
// ===========================================================================

const CARD_HEIGHT_RATIO = 1.35;    // a card's height divided by its width

const COLORS = {
  table: "#FFF4E3",
  text: "#33272A",
  quietText: "#6B5B5E",
  card: "#FFFFFF",
  cardEdge: "#BDAFA6",
  highlight: "#F2A900",
  vowel: "#C2314B",
  consonant: "#1F5FA8",
  wildPig: "#7A3E9D",
  button: "#1F5FA8",
  goButton: "#2B7A4B",
  quietButton: "#7A6A6D",
  unchosenButton: "#94858A",
  fig: "#6B3A7D",
  figShine: "#8E5BA1",
  leaf: "#4E8B4A",
  pigSkin: "#F4A6B5",
  pigSnout: "#E07F95",
  wig: "#5B3A29",
  wigCurl: "#7B5240"
};

function isInside(px, py, box) {
  return px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h;
}

function shrinkBox(box, amount) {
  return { x: box.x + amount, y: box.y + amount, w: box.w - 2 * amount, h: box.h - 2 * amount };
}

// A box no wider than maxWidth, in the middle of the given box.
function centeredBox(box, maxWidth) {
  const w = min(box.w - 10, maxWidth);
  return { x: box.x + (box.w - w) / 2, y: box.y, w: w, h: box.h };
}

// Boxes for count items side by side in one row, as large as will fit.
function arrangeInRow(count, area, heightRatio, maxCellWidth) {
  const w = min(area.w / count, area.h / heightRatio, maxCellWidth);
  const h = w * heightRatio;
  const left = area.x + (area.w - count * w) / 2;
  const top = area.y + (area.h - h) / 2;
  const boxes = [];
  for (let i = 0; i < count; i++) {
    boxes.push({ x: left + i * w, y: top, w: w, h: h });
  }
  return boxes;
}

// Finds the largest equal-sized cells that let count items fit in the area, by
// trying every possible number of rows.  Returns one box for each item.
function arrangeInGrid(count, area, heightRatio, maxCellWidth) {
  let best = { cellWidth: 0, columns: 1, rows: 1 };
  for (let rows = 1; rows <= count; rows++) {
    const columns = ceil(count / rows);
    const cellWidth = min(area.w / columns, area.h / rows / heightRatio, maxCellWidth);
    if (cellWidth > best.cellWidth) {
      best = { cellWidth: cellWidth, columns: columns, rows: rows };
    }
  }

  const cellHeight = best.cellWidth * heightRatio;
  const top = area.y + (area.h - best.rows * cellHeight) / 2;
  const boxes = [];
  for (let i = 0; i < count; i++) {
    const row = floor(i / best.columns);
    const column = i % best.columns;
    const itemsInRow = min(best.columns, count - row * best.columns);
    const left = area.x + (area.w - itemsInRow * best.cellWidth) / 2;
    boxes.push({ x: left + column * best.cellWidth, y: top + row * cellHeight,
                 w: best.cellWidth, h: cellHeight });
  }
  return boxes;
}

// Text sizes are chosen for a phone.  This enlarges them on bigger screens.
function readingSize(phoneSize) {
  return floor(phoneSize * constrain(min(width, height) / 500, 1, 1.6));
}

// Writes the message centered in the box, wrapping onto more lines and
// shrinking the letters below maxSize only when it has to.
function drawTextInBox(message, box, maxSize, color) {
  noStroke();
  fill(color);
  textAlign(CENTER, CENTER);
  for (let size = maxSize; size >= 8; size--) {
    textSize(size);
    const lines = splitIntoLines(message, box.w);
    const lineHeight = size * 1.25;
    const fits = lines.length * lineHeight <= box.h &&
                 lines.every(line => textWidth(line) <= box.w);
    if (fits || size === 8) {
      const firstLineY = box.y + box.h / 2 - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach((line, i) => text(line, box.x + box.w / 2, firstLineY + i * lineHeight));
      return;
    }
  }
}

// Breaks a message between words so that each line fits the width, using the
// current text size.
function splitIntoLines(message, maxWidth) {
  const lines = [];
  let line = "";
  for (const word of message.split(" ")) {
    const longerLine = line === "" ? word : line + " " + word;
    if (line !== "" && textWidth(longerLine) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = longerLine;
    }
  }
  lines.push(line);
  return lines;
}

function drawButton(label, box, color, action) {
  noStroke();
  fill(color);
  rect(box.x, box.y, box.w, box.h, min(12, box.h / 4));
  drawTextInBox(label, shrinkBox(box, min(6, box.h * 0.1)), min(34, box.h * 0.6), "#FFFFFF");
  addTapTarget(box, action);
}

// Dims the screen, turns off everything behind, and returns the panel's box.
function drawPanel() {
  tapTargets = [];
  noStroke();
  fill(0, 0, 0, 130);
  rect(0, 0, width, height);
  const w = min(width * 0.94, 640);
  const h = min(height * 0.92, 560);
  const panel = { x: (width - w) / 2, y: (height - h) / 2, w: w, h: h };
  fill(COLORS.table);
  rect(panel.x, panel.y, panel.w, panel.h, 16);
  return shrinkBox(panel, 8);
}

function colorForSound(sound) {
  return VOWELS.includes(sound) ? COLORS.vowel : COLORS.consonant;
}

function drawBlankCard(box, isHighlighted) {
  stroke(isHighlighted ? COLORS.highlight : COLORS.cardEdge);
  strokeWeight(isHighlighted ? max(4, box.w * 0.07) : 1.5);
  fill(COLORS.card);
  rect(box.x, box.y, box.w, box.h, box.w * 0.12);
}

function drawSoundOnCard(sound, box) {
  drawTextInBox(sound, box, floor(box.w * 0.72), colorForSound(sound));
}

// A card in a player's hand.
function drawCard(card, box, isSelected) {
  drawBlankCard(box, isSelected);
  if (!isWild(card)) {
    drawSoundOnCard(card.label, box);
    return;
  }
  // The wild vowel is a fig, the wild consonant is a wig, the wild pig is a pig.
  const centerX = box.x + box.w / 2;
  const centerY = box.y + box.h * 0.35;
  const caption = { x: box.x + 3, y: box.y + box.h * 0.62, w: box.w - 6, h: box.h * 0.34 };
  const captionSize = max(9, floor(box.w * 0.19));
  let captionColor;
  if (card.label === "wild-vowel") {
    drawFig(centerX, centerY, box.w * 0.7);
    captionColor = COLORS.vowel;
  } else if (card.label === "wild-const") {
    drawWig(centerX, centerY, box.w * 0.7);
    captionColor = COLORS.consonant;
  } else {
    drawPig(centerX, centerY, box.w * 0.7);
    captionColor = COLORS.wildPig;
  }
  // On very small cards the picture alone has to do.
  if (box.w >= 45) {
    drawTextInBox(WILD_CARD_NAMES[card.label], caption, captionSize, captionColor);
  }
}

// A card on the table.  A wild card shows its chosen sound and a small star.
function drawTile(tile, box, isHighlighted) {
  drawBlankCard(box, isHighlighted);
  drawSoundOnCard(tile.sound, box);
  if (isWild(tile.card)) {
    const corner = { x: box.x + box.w * 0.66, y: box.y + box.h * 0.04, w: box.w * 0.3, h: box.h * 0.25 };
    drawTextInBox("★", corner, floor(box.w * 0.24), COLORS.wildPig);
  }
}

// A pig in a curly wig.  Size is the width of the whole picture.
function drawPig(centerX, centerY, size) {
  push();
  translate(centerX, centerY);
  scale(size / 100);    // from here on, the picture is 100 units wide
  noStroke();
  drawRingOfCurls();

  // Head
  fill(COLORS.pigSkin);
  ellipse(0, 6, 60, 54);

  // Curls across the forehead
  fill(COLORS.wig);
  for (let x = -20; x <= 20; x += 10) {
    circle(x, -17 + abs(x) * 0.2, 16);
  }

  // Eyes
  for (const x of [-12, 12]) {
    fill("#FFFFFF");
    circle(x, 0, 13);
    fill(COLORS.text);
    circle(x, 1, 6);
  }

  // Snout and smile
  fill(COLORS.pigSnout);
  ellipse(0, 14, 24, 16);
  fill(COLORS.text);
  ellipse(-5, 14, 4, 7);
  ellipse(5, 14, 4, 7);
  noFill();
  stroke(COLORS.text);
  strokeWeight(1.8);
  arc(0, 20, 22, 14, radians(20), radians(160));
  pop();
}

// The half ring of curls that forms the wig, in the pig picture's units.
function drawRingOfCurls() {
  for (let angle = -200; angle <= 20; angle += 22) {
    const curlX = 34 * cos(radians(angle));
    const curlY = 28 * sin(radians(angle)) - 6;
    fill(COLORS.wig);
    circle(curlX, curlY, 26);
    fill(COLORS.wigCurl);
    circle(curlX, curlY, 12);
  }
}

// The wig by itself.  Size is the width of the picture.
function drawWig(centerX, centerY, size) {
  push();
  translate(centerX, centerY + size * 0.1);
  scale(size / 100);
  noStroke();
  fill(COLORS.wig);
  ellipse(0, -14, 64, 44);
  drawRingOfCurls();
  pop();
}

// A fig with a stem and a leaf.  Size is the width of the whole picture.
function drawFig(centerX, centerY, size) {
  push();
  translate(centerX, centerY);
  scale(size / 100);
  noStroke();
  fill(COLORS.leaf);
  ellipse(14, -36, 28, 12);
  rect(-3, -42, 6, 20);
  fill(COLORS.fig);
  circle(0, 12, 54);
  triangle(-23, -2, 23, -2, 0, -34);
  fill(COLORS.figShine);
  ellipse(-11, 10, 9, 24);
  pop();
}
