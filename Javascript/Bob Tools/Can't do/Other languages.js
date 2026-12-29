// Asked in another language: he only understands English, said in that language when it's one of these. (See Bob/Budget.js for
// what a tool is given and gives back.)

const SAYS = [
  [/[\uac00-\ud7af]/, "\uc9c0\uae08\uc740 \uc601\uc5b4\ub9cc \uc774\ud574\ud560 \uc218 \uc788\uc5b4\uc694."], [/[\u3040-\u30ff]/, "\u4eca\u306f\u82f1\u8a9e\u3057\u304b\u308f\u304b\u308a\u307e\u305b\u3093\u3002"], [/[\u4e00-\u9fff]/, "\u6211\u76ee\u524d\u53ea\u61c2\u82f1\u8bed\u3002"], [/[\u0400-\u04ff]/, "\u041f\u043e\u043a\u0430 \u044f \u043f\u043e\u043d\u0438\u043c\u0430\u044e \u0442\u043e\u043b\u044c\u043a\u043e \u0430\u043d\u0433\u043b\u0438\u0439\u0441\u043a\u0438\u0439."],
  [/\b(ng|mga|ko|ang|magkano|kumusta|salamat|po|pera|ako|paano)\b/i, "Sa ngayon, Ingles lang ang naiintindihan ko."], [/[\u0103\u0111\u01a1\u01b0\u1ea0-\u1ef9]/i, "Hi\u1ec7n t\u1ea1i t\u00f4i ch\u1ec9 hi\u1ec3u ti\u1ebfng Anh."], [/\b(quanto|n\u00e3o|voc\u00ea|dinheiro|obrigad[oa]|meu|minha|gastei|or\u00e7amento)\b/i, "Por enquanto, s\u00f3 entendo ingl\u00eas."],
  [/\b(combien|bonjour|merci|argent|mon|mes|je|est-ce|d\u00e9pens\w*|quel(le)?s?)\b/i, "Pour l'instant, je ne comprends que l'anglais."], [/\b(wie|viel|geld|danke|ich|mein(e|en)?|habe|ausgegeben|hallo|und)\b/i, "Im Moment verstehe ich nur Englisch."], [/\b(quanti|soldi|ciao|grazie|speso|mio|mia|ho|sono)\b/i, "Per ora capisco solo l'inglese."],
  [/\b(cu\u00e1nto|cuanto|cu\u00e1nta|hola|gracias|dinero|mi|mis|mes|este|esta|gast\w+|qu\u00e9|que|cu\u00e1l|como|c\u00f3mo|cuando|cu\u00e1ndo|tengo|puedo|para|el|la|los|una?|por|es|est\u00e1)\b|[\u00f1\u00bf\u00a1]/i, "Por ahora solo entiendo ingl\u00e9s."]
];

export function run(details, { asked }) {
  // (The language with the most of its words in it: "mes" is French and Spanish)
  const [first] = SAYS.map(([words, says]) => ({ says, many: (asked.match(new RegExp(words.source, "gi")) || []).length })).filter(one => one.many).sort((a, b) => b.many - a.many), own = first?.says;
  return { understood: "Another language", text: [...(own ? [own] : []), "I only understand English for now."], cards: [], offers: [{ says: "What Can You Do?", way: "About Bob/What can you do", asks: "what can you do" }], figures: {}, suggest: true };
}
