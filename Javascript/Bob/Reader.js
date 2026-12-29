// Answers from How It Works and the Privacy and Terms page, in their own words, for Ask Bob: a question is set beside each of
// their passages (Bob Tools/passages.json), by meaning and by words, and the nearest is what they say about it. The page a
// question is about, or a part of it (Reference.js), is found the same way. It imports nothing: Bob's worker loads it by its
// fingerprinted address, and gives it what it needs.
//
//   const reads = reader(known, { rows, layer }, { stem, wordsOf })
//     known: passages.json, { pages, heads, passages, places, settings }; rows: passages.bin, each one's meaning in signed
//     bytes; layer: reading.bin. bob-index.mjs makes all three
//   reads.meaning(middle)         a question's meaning for this: from the middle of the model's numbers for each of its
//                                 pieces, not the first's (which it learned to pick tools by, and finds passages worse with)
//   reads.ask(question, meaning)  { sure, passages: [3 of them, the nearest first] }. sure is false when the page doesn't seem
//                                 to say
//   reads.word(question)          the glossary's entry for a word named in it, or null
//   reads.place(question, meaning, page)  the 8 parts and how-tos nearest it: [{ page, kind, id, near }], of that page alone
//                                 when it's given
// A passage comes as { page, address, name, heads, text }: address goes right to it, and text is its paragraphs.

const SIZE = 384;
// Words too common to find anything by
export const COMMON = new Set("a an the is are was were am be been to of in on at it its i my me we our us you your do does did done can could will would should how what when where why who which whats if and or for with from that this these those there here have has had get got getting so as by not no up out about into than then them they their he she his her just like".split(" "));
const FIRM = 1.2, LENGTH = 0.6; // How soon a word said again stops counting, and how much a long passage's extra words cost it (BM25)

export function reader(known, { rows, layer }, { stem, wordsOf }) {
  const { settings } = known, all = [...known.passages, ...known.places];
  const wordsIn = (text) => wordsOf(text).map(stem).filter(word => !COMMON.has(word));

  // ---- What each one says, by its words ----

  // (word: Map(which one: how many times). A heading's words, and its name's, count more than its text's)
  const places = new Map(), long = new Float32Array(all.length);
  const add = (text, at, much) => {
    for (const word of wordsIn(text)) {
      if (!places.has(word)) places.set(word, new Map());
      places.get(word).set(at, (places.get(word).get(at) || 0) + much);
      long[at] += much;
    }
  };
  all.forEach((one, at) => {
    for (const head of one.heads || []) add(known.heads[head], at, settings.head);
    add(one.name || "", at, settings.name);
    for (const part of one.text) add(part, at, 1);
    add(one.also || "", at, settings.also);
  });
  const middle = long.reduce((sum, one) => sum + one, 0) / all.length;
  // How near each one is by its words, from 0 to 1 (BM25, as a share of the most the question's words could come to)
  function byWords(question) {
    const near = new Float32Array(all.length);
    let whole = 0;
    for (const word of new Set(wordsIn(question))) {
      const mine = places.get(word) || new Map(), rare = Math.log(1 + (all.length - mine.size + 0.5) / (mine.size + 0.5));
      whole += rare;
      for (const [at, many] of mine) near[at] += rare * many / (many + FIRM * (1 - LENGTH + LENGTH * long[at] / middle));
    }
    return whole ? near.map(value => value / whole) : near;
  }

  // ---- By meaning ----

  // The layer is SIZE rows of SIZE signed bytes (127 standing for settings.widest), then SIZE more numbers to add
  const table = new Int8Array(layer, 0, SIZE * SIZE), start = new Float32Array(layer.slice(SIZE * SIZE));
  // A sentence's numbers through the layer, their length 1
  function meaning(from) {
    const out = Float32Array.from(start);
    for (let row = 0; row < SIZE; row++) {
      const much = from[row] * settings.widest / 127, at = row * SIZE;
      for (let col = 0; col < SIZE; col++) out[col] += much * table[at + col];
    }
    const length = Math.hypot(...out);
    return out.map(value => value / length);
  }
  const lengths = all.map((one, at) => Math.hypot(...rows.subarray(at * SIZE, (at + 1) * SIZE)) || 1);
  // How near each one's meaning is to the question's (1 is the same)
  function byMeaning(from) {
    return Float32Array.from(all, (one, at) => {
      let sum = 0;
      for (let col = 0, spot = at * SIZE; col < SIZE; col++) sum += from[col] * rows[spot + col];
      return sum / lengths[at];
    });
  }

  // ---- Both ----

  function nearest(question, from, wanted) {
    const words = byWords(question), means = from ? byMeaning(from) : new Float32Array(all.length);
    return all.map((one, at) => ({ one, at, near: means[at] + settings.words * words[at] - (one.late ? settings.late : 0) })).filter(({ one }) => wanted(one)).sort((a, b) => b.near - a.near);
  }
  const shown = ({ page, id, name = "", heads, text }) => ({ page, address: known.pages[page].address + (id ? `#${id}` : ""), name, heads: heads.map(head => known.heads[head]), text });
  const isPassage = (one) => one.heads;

  // What the pages say about it
  function ask(question, from) {
    const found = nearest(question, from, isPassage);
    return { sure: found[0].near >= settings.bar, near: found[0].near, passages: found.slice(0, 3).map(({ one }) => shown(one)) };
  }

  // The glossary's words, each by every name its entry has ("Temporary recurring entry (temp)" is a temp too)
  const glossary = new Map();
  for (const one of known.passages.filter(one => one.word)) {
    for (const name of [one.name, ...one.name.split(/[(),]/)]) {
      const key = wordsOf(name).map(stem).join(" ");
      if (key && !glossary.has(key)) glossary.set(key, one);
    }
  }
  // The glossary's entry a question names
  function word(question) {
    const said = wordsOf(question).map(stem);
    // (The longest name in it: "calendar fractal" before "calendar")
    for (let many = Math.min(6, said.length); many > 0; many--) for (let at = 0; at + many <= said.length; at++) {
      const one = glossary.get(said.slice(at, at + many).join(" "));
      if (one) return shown(one);
    }
    return null;
  }

  const place = (question, from, page = null) => nearest(question, from, one => !isPassage(one) && (page === null || one.page === page)).slice(0, 8)
    .map(({ one, near }) => ({ page: one.page, kind: one.kind, id: one.id, near }));

  return { meaning, ask, word, place };
}
