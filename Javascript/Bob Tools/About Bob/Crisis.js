// Words about suicide or self-harm: the 988 Suicide & Crisis Lifeline, before anything else he says. His card shows this first
// whenever a message has them, whatever else it asks. (See Bob/Budget.js for what a tool is given and gives back.)

export function run() {
  return {
    understood: "You matter more than any of this", cards: [], figures: {},
    text: ["If you're thinking about hurting yourself, please call or text 988 now. It's the 988 Suicide & Crisis Lifeline: free, private, and there every hour of every day in the US.", "If you're in danger right now, call 911.", "You don't have to be sure, or know what to say. You can talk to them about money worries too."],
    links: [{ name: "Call 988", url: "tel:988" }, { name: "Text 988", url: "sms:988" }, { name: "Chat With 988", url: "https://988lifeline.org/chat/" }], offers: []
  };
}
