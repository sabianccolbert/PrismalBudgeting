// What a message to Ask Bob asks for, out of the way people say it: "hey, never mind that, how much did I spend on gas no
// wait groceries last month, my card looks high" asks how much was spent on groceries last month. Everything here goes by
// the words alone, before the model reads anything: it knows no tools, reads no budget, and never guesses at a request.
//   listen("ok thanks! i got paid friday. how much can i spend? lol")
//     { ask: "how much can i spend?", beside: "i got paid friday", hello: false, thanks: true, off: false, fixed: false }
//   ask      the request alone, or the whole message when nothing in it asks (Bob never hears less than one request)
//   beside   what else was said: why they ask, or what happened first ("" for nothing). A detail the request leaves out can
//            be there ("it's 900. can I afford it")
//   hello, thanks   whether they said so, beside a request
//   off      they called off what came before ("never mind")
//   fixed    they corrected themselves partway, and ask has only what they meant
// What people do, and how often, was counted in 338,000 messages people sent to other helpers (the API repo's
// site-tests/bob-train/talk-ways.mjs), and the corrections are checked against 11,610 of theirs (bob-talk.mjs).
// It imports nothing, for the same reason as Matcher.js.

const plain = (text) => text.toLowerCase().replace(/['`\u2019]/g, "").replace(/[^\p{L}\p{N}$%&/.+-]+/gu, " ").replace(/\s+/g, " ").trim();
const many = (text) => plain(text).split(" ").filter(Boolean).length;
const group = (words) => `(?:${words.replace(/\s*\n\s*/g, "|")})`;
const GAP = "[\\s,.!?:;~)-]*";

// ---- Whether something asks ----

const WH = "how|hows|howd|howm|what|whats|whatd|whatll|when|whens|whend|where|wheres|whered|why|whys|whyd|who|whos|which|whose";
const AUX = "can|could|will|would|should|shall|is|are|am|was|were|do|does|did|have|has|had|may|might|isnt|arent|dont|doesnt|didnt|cant|couldnt|wont|wouldnt|shouldnt|havent|hasnt";
const TELL = "show|tell|give|find|list|look|pull|get|check|see|compare|add up|break|walk|explain|help|remind|convert|calculate|figure|work out|count|search|open|take|make|set|put|change|delete|remove|add|move|pay|transfer|split|any|anything|need|remember";
const START = new RegExp(`^(?:${WH}|${AUX}|${TELL})\\b`), WANTS = /^(i|we)( just| really| also| only| still)?( want| wanna| need| would like| wanted| needed| have)( to)? (know|see|find|check|look|figure|ask|understand|get an idea|work out|add|change|delete|set|move|compare)\b|^(id|wed) (like|love) to (know|see|find|check|look|figure|ask|understand)\b|^(im|we are|were|i am)( just| still)? (trying|looking|hoping|wondering|curious)\b|^(i was|i am|im) (just )?(wondering|curious|hoping)\b/;
const asks = (text) => { const said = plain(text); return START.test(said) || WANTS.test(said); };
// (A question on its own, not a "show me" that could be the end of a sentence)
const QUESTION = new RegExp(`^(?:${WH}|can|could|will|would|should|is|are|am|do|does|did|was|were|have|has|show me|tell me|give me|find me)\\b`);
// Whether a request leans on what was said beside it ("can I cover that", "will I be ok", "what can I do")
const LEANS = /\b(it|that|this|them|those|these|they|one|there|then)\b(?! (week|month|year|weekend|quarter|morning|time|much|many))|^(will|would|am|are|can|could|do|should|what (can|should|do|would)) (i|we)( still| even| just)?( be| do)?( ok| okay| alright| fine| good| screwed| in trouble| about it| here| now)?$/;
export const leans = (text) => LEANS.test(plain(text));

// ---- What's said before a request ----

const HELLO = group(`he+y+|hi+|hello+|hiya|yo|howdy|greetings|good (?:morning|afternoon|evening|day)|morning|evening|heya|sup`);
const SMALL_TALK = group(`how (?:are|r) (?:you|u|ya)(?: (?:doing|today|bob))*|hows it going(?: bob)?|hows your day(?: going)?|whats up(?: bob)?|(?:i )?hope (?:you|youre|you're|your|u|ur|all|everything|everythings)(?: \\S+){1,6}? (?:day|well|good|great|week|one|weekend|ok|okay|fine)|it'?s me(?: again)?|i'?m (?:new here|back|new to this)|long time no see|nice to meet you|happy \\S+day`);
const NOTICE = group(`(?:just )?(?:a |i (?:have|got|had) (?:a |another |one more )?|one more |another |next |my next |quick |last |ok )*(?:quick |dumb |stupid |silly |random |weird |other |different |easy |last )*question(?: for (?:you|u|ya))?|(?:just )?one (?:more|other|last) (?:thing|question|q)|one thing|another thing|also one thing|real quick|let me ask(?: you)?(?: (?:something|this|a question))?|can i ask(?: you)?(?: (?:something|this|a question))|you know what|guess what|if it'?s not too much trouble|if you (?:don'?t mind|can|could)|when you (?:get a chance|can)`);
const CALLED_OFF = group(`never ?mind(?: (?:that|it|then|this|all that|me|about (?:that|it|this)|i asked|what i (?:said|asked)))?|nvmd?(?: (?:that|it|then|about (?:that|it)))?|nevermin|nvrmnd|forget (?:about )?(?:it|that|this|all that|i asked|i said (?:anything|that)|what i said)|scratch (?:that|it)|skip (?:it|that|this)(?: one)?|disregard(?: (?:that|this|it))?|ignore (?:that|it|this|what i said)|cancel (?:that|it)|drop it|leave it|on second thoughts?|(?:i )?changed my mind|let'?s move on|moving on|something else|different question`)
  + `(?: (?:last )?(?:one|thing|question|message))?(?:,? (?:i|we) (?:found|got|figured|see|remember|know)(?: (?:it|that))?(?: out)?(?: now)?)?`;
const FILLER = group(`u+m+|u+h+|e+r+m*|h+m+|a+h+|o+h+|like|basically|honestly|literally|seriously|anyway|anyways|well|so|now|then|ok(?:ay)?|k|kk|alright|all right|right|look|listen|see|say|and|also|but|plus|just|please|pls|plz|again`);
const REACTS = group(`yes|yeah|yea|yep|yup|ya|sure|no|nah|nope|not really|cool|great|nice|perfect|awesome|sweet|good|good to know|excellent|wonderful|amazing|got it|gotcha|understood|i see|i get it|makes sense|(?:that|it) (?:helps|makes sense|works)|that'?s (?:so |very |really |super )?(?:helpful|great|good|perfect|awesome|nice|cool|what i (?:needed|thought)|all i needed|it|fine|ok|okay|crazy|a lot|not bad|not great)|sounds good|no worries|no problem|exactly|correct|lo+l+|lmao+|ha(?:ha)+h?|he(?:he)+|w+o+w+|omg|oh my (?:god|gosh|goodness)|ugh+|damn(?: it)?|dang(?: it)?|dammit|man|dude|bro|girl|gee+z|jee+z|jesus|shoot|crap|shit|yikes|yay+|woo+(?: ?hoo+)?|a+rgh+|oops+|whoops|wtf|what the (?:heck|hell)|sorry(?: about that)?|my bad|excuse me|pardon(?: me)?|this is (?:so |really )?(?:ridiculous|crazy|annoying|frustrating|confusing|insane|stressful)|i hate this|i'?m (?:so |really )?(?:confused|lost|stressed|stressing|broke|tired|worried|sorry)(?: out)?`);
const THANKS = group(`thank(?:s|x)?(?: (?:you|u))?(?: (?:so much|very much|a lot|a bunch|again|bob|for (?:that|the help|your help|the info|helping)|that helps|i appreciate it))*|thx|thnx|tysm|ty|appreciate (?:it|that|the help)`);
const TURNS = group(`actually|wait|hold (?:on|up)|hang on|instead|rather|on the other hand|come to think of it|by the way|btw`);

const front = (pattern, after = GAP) => new RegExp(`^${GAP}(?:${pattern})(?![\\p{L}\\p{N}'])(${after})`, "iu");
// (A hello's name, when it's set off, or a question comes right after it: "hey there bob, how much")
const GREETED = new RegExp(`^${GAP}${HELLO}(?: (?:there|again|everyone|all|yall|guys|my friend|buddy|friend|bob))*(?: (?!(?:${WH}|${AUX}|${TELL}|i|im|ive|id|we|my|our|its?|the|a)\\b)\\p{L}+(?=[,!.]| (?:${WH}|can|could|is|do|does|did|i|im)\\b))?(?![\\p{L}\\p{N}'])(${GAP})`, "iu");
const OPENS = [["hello", GREETED], ["hello", front(SMALL_TALK)], ["thanks", front(THANKS)], ["off", front(CALLED_OFF)], ["", front(NOTICE)], ["", front(TURNS)], ["", front(REACTS)], ["", front(FILLER)], ["", front("bob")]];
// "Never mind the goal stuff, ..." and "forget about rent. ...", only when it's set off
const OFF_ABOUT = /^[\s,.!-]*(?:oh |ok |okay |actually |no )*(?:never ?mind|nvm|forget|skip|ignore|disregard)(?: about)?(?: (?:the|my|that|those|what|all))?(?: [\p{L}\p{N}']+){1,4}\s*[,.!;-]+\s*/iu;
// (They come off a request, or when a comma sets them off, or a hello does)
const rests = ({ kind, rest, gap }) => asks(rest) || (/[,.!?:;]/.test(gap) && !(/thanks|off/.test(kind) && TELLS.test(plain(rest)))) || (kind === "hello" && many(rest) > 1);
// (Something they're saying, not asking: "thanks Bob, my balance looks good", "never mind, I found it")
const TELLS = /^(i|im|ive|ill|id|we|you|youre|youve|it|its|he|she|they|that|thats|this|my|our|your|the)\b(?=( \S+){2})/;

// ---- What's said after one ----

const TAIL = new RegExp(`[\\s,.!?-]+${group(`please|pls|plz|${THANKS}|lo+l+|lmao+|(?:ha)+h?|smh|asap|as soon as possible|real quick|right quick|for me|if (?:you|u) (?:can|could|dont mind|don'?t mind|get a chance|have time|know|would)|if (?:possible|that'?s (?:ok|okay|possible|alright)|its possible)|or (?:something|whatever|anything)(?: like that)?|and (?:stuff|everything|all that)|would (?:you|ya)|will you|can you|tho|though|btw|by the way|dude|man|bro`)}[\\s.!?]*$`, "iu");
const TAIL_SET_OFF = /[,.!?]+\s*(?:bob|ok|okay|k|you know|i guess|i think|sorry|no rush)[\s.!?]*$/i;

// ---- A correction partway ----

const MARKS = [
  // (Always one. "Not that one" and "not that long ago" take nothing back)
  /[\s,.-]+(?:(?:oh |uh |um |er |wow |oops |no |sorry |wait |well |actually |or )*(?:no wait|wait no|no no+|no sorry|sorry no|i me?ant(?: to say)?|i mean(?: to say)?|scratch (?:that|this)|disregard (?:that|this)|forget (?:that|this)(?! one)|never ?mind(?: that)?|nvm|or rather|or better yet|or instead|or wait|or no|correction|make (?:that|it)|(?:no )?not that(?! (?:ones?|its?|it's|i|i'm|im|we|they|much|many|long|often|far|big|small|bad|good|great|high|low|soon|early|late|hard|expensive)\b)|actually no|oh wait|oops)(?:[\s,.-]+(?:no|sorry|wait|just|i mean|i meant|i me?ant to say|rather|actually|instead|make that|make it|it was|its|it's|(?:i )?(?:just )?wanted to (?:say|ask)))*)[\s,.-]+/gi,
  // (One when what follows asks something, says the same small word again, is another of the same kind of detail, or stands
  // in for the word before it)
  /[\s,.-]+(?:(?:oh |uh |um |er |or )*(?:no|nope|wait|sorry|actually|instead|rather)(?:[\s,.-]+(?:just|rather|instead|sorry|actually|uh|um|er))*)[\s,.-]+/gi,
  // (A pause is only a pause, unless the same small word is said again after it, or they started over)
  /[\s,.-]+(?:(?:oh |or )*(?:u+m+|u+h+|e+r+m*|oh|well|oop|hmm+|ugh))[\s,.-]+/gi
];
// (Words that are often said with nothing taken back, "what does it actually do": a comma or a dash has to set them off)
const EVERYDAY = /^(?:(?:or|just) )*(wait|actually|instead|rather|make (?:that|it))(?: just)?$/;
// ("On gas, no, groceries": the thing named before it is what's taken back. "I have no money" and "no hidden fees" take
// nothing back, and neither does "I'll be sorry")
const NAMED = /\b(on|at|for|from|in|to|about|with) (?:the |my |our )?[\p{L}\p{N}'&]+$/iu;
const NONE = /^(late|hidden|missing|extra|strings|cost|costs|charge|charges|fee|fees|idea|state|more|less|longer|matter|problem|later|thanks|way|reason|interest|money|cash|limit|penalty|taxes|tax|income|credit|debt|need|clue|one|other|not|never|big|if|because|but|and|or|i|im|it|its|he|she|they|we|you|that|this)\b/;
const SORRY = /\b(be|am|im|is|are|was|were|so|very|feel|feels|say|said|really|not)$/;
const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?", WEEKDAY = "(?:sun|mon|tues?|wed(?:nes)?|thurs?|fri|sat(?:ur)?)(?:day)?s?";
const DAY = `(?:the )?(?:(?:last|this|next|past|previous|first|second|third|coming) (?:${WEEKDAY}|${MONTH}|days?|weeks?|months?|years?|quarter|weekend|pay ?check|pay ?day|summer|winter|spring|fall)|(?:${MONTH})(?: (?:the )?\\d{1,2}(?:st|nd|rd|th)?)?(?: \\d{4})?|${WEEKDAY}|today|tonight|tomorrow|yesterday|\\d{1,2}(?:st|nd|rd|th)|\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?|(?:19|20)\\d\\d)`;
const AMOUNT = "[$-]?\\d[\\d,]*(?:\\.\\d+)?k?(?: ?(?:%|percent|dollars?|bucks|years?|months?|weeks?|days?))?";
const KINDS = [new RegExp(`(?:^|[\\s(])(${DAY})(?![\\p{L}\\p{N}])`, "giu"), new RegExp(`(?:^|[\\s(])(${AMOUNT})(?![\\p{L}\\p{N}])`, "giu")];
const JOINT = "in|on|at|to|from|for|of|by|with|about|between|the|a|an|my|our|his|her|their|your|some";
const lastOf = (pattern, text) => [...text.matchAll(pattern)].pop();

// Where a kind of detail (a day, or an amount) first is in what follows, when it opens it
function opensWith(kind, tail) {
  const found = tail.match(new RegExp(`^(?:(?:${JOINT}) )*?(?=\\S)`, "i")), from = found ? found[0].length : 0;
  for (const start of [0, from]) {
    const first = new RegExp(kind.source, "iu").exec(` ${tail.slice(start)}`);
    if (first && first.index === 0) return { from: start, to: start + first[1].length, said: first[1] };
  }
  return null;
}

// What they meant, from what they said before the correction and after it; or null when it doesn't look like one. sure: how
// plainly they said it was one (the first of MARKS, the second, or the third)
function mended(head, tail, sure, word) {
  if (!tail || many(head) < 1) return null;
  if (many(tail) > 2 && (sure > 0 || many(head) < 5) && (QUESTION.test(plain(tail)) || (sure > 0 && WANTS.test(plain(tail))))) return { ask: tail, over: true };
  for (const kind of KINDS) {
    const now = opensWith(kind, tail), was = now && lastOf(kind, head);
    if (!was) continue;
    const at = was.index + was[0].length - was[1].length, rest = head.slice(at + was[1].length);
    if (sure < 2 && rest.trim()) continue;
    // ("A 300, sorry, 400 dollar bike": what came after the first one is said again after the second, or else it's kept)
    const small = now.from ? tail.slice(0, now.from) : "", before = small && head.slice(0, at).toLowerCase().endsWith(small.toLowerCase()) ? at - small.length : at;
    return { ask: `${head.slice(0, before)}${tail.slice(0, now.to)}${rest}${tail.slice(now.to)}` };
  }
  if (sure === 2 && asks(tail) && many(tail) > 3) return { ask: tail, over: true };
  // Said again from the same small word: "at Walmart, scratch that, at Costco"
  const [first] = tail.toLowerCase().split(/\s+/), words = head.trim().split(/\s+/);
  if (new RegExp(`^(?:${JOINT}|is|are|was|were|did|do|does)$`).test(first)) {
    const spot = words.map(one => one.toLowerCase()).lastIndexOf(first);
    if (spot > 0 && (sure === 2 || words.length - spot < 6)) return { ask: `${words.slice(0, spot).join(" ")} ${tail}` };
  }
  // ("The rent, no, the car payment": from the last small word on)
  if (sure === 1 && /\b(no|sorry)\b/.test(word) && /^(the|a|an|my|our|his|her)$/.test(first)) {
    let spot = words.length - 1;
    while (spot > words.length - 6 && spot > 0 && !new RegExp(`^(?:${JOINT}|is|are|was|were|did|do|does)$`, "i").test(words[spot])) spot--;
    return spot > 0 && words.length - spot < 6 ? { ask: `${words.slice(0, /^(the|a|an|my|our|his|her|some)$/i.test(words[spot]) ? spot : spot + 1).join(" ")} ${tail}` } : null;
  }
  // Or it stands in for the last thing named. ("Oh no" and "no, sorry" are always a correction, and a "no" alone hardly is)
  if (sure === 1 && word.includes(" ") && /\b(no|sorry|rather|instead)\b/.test(word) && !NONE.test(plain(tail)) && !SORRY.test(plain(head)) && words.length > 1) return { ask: `${words.slice(0, -1).join(" ")} ${tail}` };
  if (sure === 0 || (sure === 1 && !(/\b(no|nope|sorry)\b/.test(word) && NAMED.test(head.trim()) && !NONE.test(plain(tail)) && !SORRY.test(plain(head))))) return null;
  let keep = words.length;
  if (sure === 1) keep--;
  else while (keep > 1 && !new RegExp(`^(?:${JOINT}|is|are|was|were|did|do|does|i|we|spend|spent|much|many|than|or|and|what|show|me|find)$`, "i").test(words[keep - 1])) keep--;
  return keep < words.length && keep > 0 ? { ask: `${words.slice(0, keep).join(" ")} ${tail}` } : null;
}

// { said, fixed, before }: before is what they dropped for another request, which may still lean on it
function corrected(text) {
  let said = text, fixed = false, before = "";
  for (let again = 0; again < 3; again++) {
    let found = null;
    MARKS.forEach((pattern, way) => {
      for (const mark of found ? [] : said.matchAll(pattern)) {
        const head = said.slice(0, mark.index), tail = said.slice(mark.index + mark[0].length), word = plain(mark[0]);
        // ("Do you know what I mean", "how do I make that private", "should I wait until payday")
        // ("A 5-year loan - no fluff": after a dash, a "no" takes nothing back)
        if (/^-+ no$/.test(word) && !QUESTION.test(plain(tail)) && !KINDS.some(kind => opensWith(kind, tail))) continue;
        if (EVERYDAY.test(word) && !/[,.-]/.test(mark[0]) && !(/^make/.test(word) && KINDS.some(kind => opensWith(kind, tail)))) continue;
        if ((/\b(what|if|which|know)$/i.test(head) && /mean/.test(word)) || (/\b(i|to|you|we|can|they|do|dont|please|and)$/i.test(head) && /^(make|forget|never|scratch|disregard|wait|rather)/.test(word)) || (/\bwait$/.test(word) && /^(until|till|til|for|to|a|on|and|longer|it|if)\b/i.test(tail)) || /-$/.test(mark[0]) && !/\s-+$/.test(mark[0])) continue;
        const meant = mended(head, tail, 2 - way, word);
        if (meant) { found = { ...meant, head }; break; }
      }
    });
    if (!found) break;
    before = found.over ? found.head : before;
    said = found.ask.replace(/\s+/g, " ").trim();
    fixed = true;
  }
  return { said, fixed, before };
}

// Started over with the same words ("how much did I, um, how much did I spend"), or a word said twice
function unstuttered(text) {
  let said = text.replace(/(^|[\s,])(?:u+m+|u+h+|e+r+m+|h+m+)(?=[\s,.?!]|$)[,]?/gi, "$1").replace(/,\s*like,/gi, "").replace(/\s+/g, " ").trim();
  said = said.replace(/(^|\s)([\p{L}']+)(?:[\s,]+\2)+(?=[\s,.?!]|$)/giu, "$1$2");
  const words = said.split(" "), same = words.map(plain);
  for (let at = 2; at + 2 < words.length; at++) if (same[at] === same[0] && same[at + 1] === same[1] && same[at + 2] === same[2] && START.test(same[0])) return words.slice(at).join(" ");
  return said;
}

// ---- The request among what else was said ----

const JOINED = new RegExp(`(?:[.!?;]+\\s+|\\n+|\\s+-+\\s+|,\\s*(?:so |and |but )?(?=(?:${WH}|${AUX}|tell|show|give|find|i|im|i'm|ive|i've|id|i'd|we|were|we're|my|our|he|she|they|theyre|it|its|it's|the|this|that|there|just|need|please)\\s+\\S+)|\\s+(?:so|but|and so|and now|now)\\s+(?=(?:${WH}|can|could|will|would|should|is|are|am|do|does|did)\\s)|\\s+(?=(?:can|could|would) you (?:please )?(?:tell|show|give|help|find)\\b)|\\s+(?=(?:i|we) (?:just |really )?(?:need|want) to know\\b))`, "i");
// Why they ask, joined on with no comma. ("Since June" and "since I started" are days; "since I need it" is a reason)
// ("If I cut coffee, how much would I save": what's supposed is part of the request)
const SUPPOSES = /(^|, ?)(so |and |but |ok |okay )*(if|say|suppose|supposing|lets say|assuming|imagine|when|once|after|before|unless|until|with|even if|what if|between)\b/;
// (Something said, not one more thing in a list: "which costs me more, the gym or streaming")
const STATES = (part) => /^(so |and |but |just |because |cause )*(i|im|ive|id|we|were|weve|he|she|they|theyre|it|its|that|thats|this|there|theres|no|not|nothing|someone|everything)\b/.test(part) || (many(part) > 3 && !/\bor\b/.test(part));
const REASON = /[\s,.-]+(?:because|becuase|becasue|beacuse|cuz|coz|cus|'?cause|bc|b\/c|so (?:that )?(?:i|we) (?:can|could|know|dont|don't|wont|won't)|in case|since (?:i|we|he|she|they|it|its|it's|my \S+|the \S+)(?: am| is| are)? ?(?:need|needs|want|wants|have|has|cant|can't|can|will|wont|dont|don't|doesnt|think|might|gotta|m|am|is|are|keeps?)|since (?:im|i'm|its|it's|were|we're|theyre|they're))\b/i;

// { ask, beside }: the part that asks, and the rest. More than one that asks stay together: Matcher.js takes those apart
function apart(text) {
  const parts = text.split(JOINED).map(part => part.trim()).filter(part => many(part));
  if (parts.length < 2) return { ask: text, beside: "" };
  const asking = parts.map(part => plain(part).replace(/^((and|also|but|so|then|plus|oh|ok) )+/, "")).map(part => QUESTION.test(part) || WANTS.test(part) || (START.test(part) && many(part) > 2));
  if (!asking.some(Boolean) || asking.every(Boolean) || parts.some((part, at) => !asking[at] && (SUPPOSES.test(part.toLowerCase().replace(/'/g, "")) || !STATES(plain(part))))) return { ask: text, beside: "" };
  const from = asking.indexOf(true), to = asking.lastIndexOf(true);
  if (asking.slice(from, to + 1).every(Boolean)) {
    // (As it was typed, joins and all)
    const start = text.indexOf(parts[from]), end = text.indexOf(parts[to], start) + parts[to].length;
    const mark = text.slice(end).match(/^[?!.]+/)?.[0] || "";
    return { ask: text.slice(start, end) + mark, beside: [...parts.slice(0, from), ...parts.slice(to + 1)].map(part => part.replace(/[\s,]+(and|but|so|or)$/i, "")).join(". ") };
  }
  return { ask: parts.filter((part, at) => asking[at]).join(". "), beside: parts.filter((part, at) => !asking[at]).join(". ") };
}

// ---- "You", when it's anyone ----

// "How do you budget when your pay changes" asks how people do it, not how Bob does, so it's heard as "how do I budget when my
// pay changes". Only when it's about what a person has or does and he doesn't, with no "I" or "my" in it
const HAVE = "budget|budgets|bills?|money|income|pay|paychecks?|savings?|spending|expenses?|accounts?|checking|cards?|calendars?|schedules?|day|days|weeks?|weekends?|goals?|meals?|workouts?|debts?|rent|mortgage|groceries|partner|spouse|family|kids|house|car|home|events?|life|appointments?|afternoon|chores";
const ANYONES = new RegExp(`\\byour(?: [\\p{L}-]+){0,3} (?:${HAVE})\\b|\\byourself\\b|\\b(?:when|if|once|after|before|every time|each time) (?:you|youre) (?:get|got|overspend|spend|buy|run|have|share|already)\\b|\\bhow (?:often |far (?:in advance )?|much (?:of an? \\p{L}+ )?)?do you (?:actually |usually |really |even |gently )?(?:budget|overspend|set aside|split|decide|balance|avoid|track|schedule|coordinate|time-block|stop|stick|cut|handle|deal|leave|plan out|decline)\\b|\\bdo you (?:schedule|leave|ever|color)\\b`, "u");
const ASKS_ANYONE = /\b(?:do|did|have|would) you\b|\bwhats your\b|\b(?:when|if) you\b/, SOMEONES = /\b(i|im|ive|id|ill|my|me|mine|we|were|our|us|bob|prismal)\b|\bmake (your |any )?money\b/;
const WAY = /\bwhat(?:[\u2019']?s| is) your (?:best |favorite |own |usual )?(?:trick|system|secret|method|approach|strategy|tip|advice|way|routine) (for|to|of)\b/i;
function anyone(text) {
  const words = plain(text).replace(/\bwhat is your\b/, "whats your");
  if (!ASKS_ANYONE.test(words) || SOMEONES.test(words) || !(ANYONES.test(words) || WAY.test(text))) return text;
  return text.replace(WAY, "what's a good way $1").replace(/^do you(?= (?!ever\b))/i, "should I").replace(/\b(have|did) you ever\b/gi, "should I ever").replace(/\byou[\u2019']?re\b|\byou are\b/gi, "I'm").replace(/\byourself\b/gi, "myself").replace(/\byour\b/gi, "my")
    .replace(/\b(for|to|with|of|from|about|at|help|helps|let|lets|give|gives|tell|tells|made|makes?|stress|stresses) you\b/gi, "$1 me").replace(/\byou\b/gi, "I");
}

export function listen(text) {
  const whole = text.replace(/\s+/g, " ").trim(), heard = { ask: whole, beside: "", hello: false, thanks: false, off: false, fixed: false };
  let said = whole;
  // What came before the request: as many of these as there are, back to the last one that leaves a request
  const cuts = [];
  for (let rest = whole; cuts.length < 14;) {
    const about = rest.match(OFF_ABOUT);
    const [kind, found] = about && asks(rest.slice(about[0].length)) ? ["off", about] : OPENS.map(([kind, pattern]) => [kind, rest.match(pattern)]).find(([, found]) => found) || [];
    if (!found || !many(rest.slice(found[0].length))) break;
    rest = rest.slice(found[0].length);
    cuts.push({ kind, rest, gap: found[0].match(/[\s,.!?:;~)-]*$/)[0] });
  }
  // ("Thank you notes", "good credit score", "just salad": a request can begin with one of these words)
  while (cuts.length && !rests(cuts[cuts.length - 1])) cuts.pop();
  for (const { kind, rest } of cuts) { if (kind) heard[kind] = true; said = rest; }
  for (let again = 0; again < 4; again++) {
    const end = said.match(TAIL) || said.match(TAIL_SET_OFF);
    if (!end || many(said.slice(0, end.index)) < 2 || /\b(do|did|dont|say|said|a|the|my|of|about|is|or)$/i.test(said.slice(0, end.index))) break;
    if (/thank|thx|ty/i.test(end[0])) heard.thanks = true;
    said = said.slice(0, end.index) + (said.trimEnd().endsWith("?") ? "?" : "");
  }
  const { said: meant, fixed, before } = corrected(said);
  said = unstuttered(meant);
  heard.fixed = fixed;
  const why = said.match(REASON);
  let reason = "";
  if (why && many(said.slice(0, why.index)) > 2 && asks(said.slice(0, why.index)) && !/\b(is|was|are) (it|that|this)$/i.test(said.slice(0, why.index))) { reason = said.slice(why.index).replace(/^[\s,.-]+/, ""); said = said.slice(0, why.index); }
  const { ask, beside } = apart(said);
  heard.ask = anyone(ask.replace(/^[\s,.!;:-]+/, "").trim() || whole);
  // (What they dropped still says what "it" is: "how much was the couch, no, when did I buy it")
  heard.beside = [before && leans(heard.ask) ? before : "", beside, reason].filter(Boolean).join(". ");
  return heard;
}
