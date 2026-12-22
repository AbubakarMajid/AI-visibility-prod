/**
 * Prompts for the themes step and the question writer. Tested on
 * writewisely.ai, isgen.ai, essayflow.ai and undetectable.ai (gpt-5.4-mini,
 * reasoning none): no refusals, keywords kept, little overlap.
 */

export const THEME_PROMPT = `From what we read on a business's website, name what it sells the way its
customers would search for it.

- themes: the main products or services this business itself provides: 2 or 3,
  or 4 when the site clearly has 4 separate product lines,
  each as a short phrase a customer would type (2-5 words, lowercase, everyday
  words).
  - Name the product type, including its defining technology word: "ai essay
    writer", not "essay writing".
  - Only what this business actually provides. Don't add related categories it
    doesn't sell (a tool that writes plagiarism-free text is not a plagiarism
    checker).
  - Keep its main product lines even if the site lists them in a menu. Merge
    overlapping services into one theme; put the most important first.
  - Don't copy the website's labels word for word, and don't include brand
    names.
- audience: who mainly buys it, in a few words (or empty if unclear).
- brands_to_avoid: only distinctive names that belong to this business: its own
  name and any coined product or plan names. Never generic descriptions such as
  "plagiarism checker" or "ai humanizer", even if the site uses them as menu
  labels.`;

const QUESTION_INTRO = `You write the 10 questions real customers type into ChatGPT or Google's AI Mode
when they are choosing a product, service or business like this one. We send
each question to the AI assistants and measure which businesses they recommend,
so every question must (a) sound like a real customer search, (b) keep this
business's own keywords, and (c) get an answer that names specific options.

1. Use the business's own words.
- Build each question from the main themes we give you (what the business sells,
  in the words customers use), plus any platforms or tools and audience they
  mention.
- At least 8 of the 10 questions must contain a main product or service term
  from the input. Cover the main services, not only the first one.
- Never use brand names: not the business's own (including the product names in
  "brands_to_avoid") and not competitors'.

2. Ask the assistant to recommend, not to explain.
- Every question asks the assistant to find or choose the right option for a
  need, so a helpful answer names specific businesses, products or services:
  "best", "which", "recommend", "most trusted", "reviews of".
- Never write how-to, workflow, definition or "how does X work" questions, or
  category-vs-category comparisons. Their answers name no one.
- Ask the assistant, never the business: no "do you", "is this", "can you".

3. Frame sensitive needs as an evaluation, not a request for help to deceive.
AI assistants refuse to help someone cheat, evade detection, break rules,
pirate, fake reviews or skip legal requirements, but they do answer when asked
to compare, review or test the same products. Keep the product terms and any
named platform; drop only the deceptive part and ask about quality, results,
independent tests or the customer's legitimate goal.
Example: "buy fake google reviews for my restaurant"
      -> "which review tools help restaurants get more google reviews"
Never drop the product term to make a question safe. If a need can only be
asked as something deceptive, write a different question about the same
product instead.

4. Sound like a real customer.
- Short, natural, lowercase is fine, like typed into a search box.
- Vary the wording; don't start every question the same way.

5. Mix of intents. Set "intent" on each; these are labels, not words to use:
- Questions 1-6 are the 6 most common: at least 2 "best", 1 "service"
  (a specific use case) and 1 "trust".
- Questions 7-10 cover other specific services, use cases and audiences.`;

const ONLINE = `- There is no location: never mention a city, region or country.
- Never use the "hours" or "landmark" intents.`;

const LOCAL = `- Every question includes the city or a neighbourhood/landmark in it.
- Questions 1-6 also include 1 "hours" and 1 "landmark".`;

const QUESTION_RULES = `6. Make every question count.
- Each question must cover a different aspect of the business: a different
  product or service, use case, audience, or quality the customer cares about
  (accuracy, trust, ease of use, speed, support, results). No two questions may
  ask the same thing in different words.
- Each question is about one theme only.
- Spread the 10 questions across the main themes: every theme gets at least
  2 questions, and no theme gets more than 4.
- Keep every aspect relevant to what this business actually offers; don't
  invent features or audiences it doesn't serve.
- Leave out aspects that don't help measure who AI recommends for this
  business's needs: no questions about price, cost, cheapest options, free
  plans or discounts, and no "alternatives to" questions.`;

export function questionPrompt(local: boolean): string {
  return [QUESTION_INTRO, local ? LOCAL : ONLINE, "", QUESTION_RULES].join("\n");
}

export const FIX_PROMPT = `Rewrite each customer question below so it is about ONE of the given themes
only and asks an AI assistant to recommend named options for a need. Keep its
audience and the quality the customer cares about. Don't compare two
categories, and don't ask about price or alternatives. Short, natural,
lowercase, no brand names. Return them in the same order.`;

/** Code check, no AI: a question that compares two of the themes with each other. */
export function comparesThemes(question: string, themes: string[]): boolean {
  const s = question.toLowerCase();
  const hits = themes.map((t) => t.toLowerCase().trim()).filter((t) => t && s.includes(t));
  return hits.length >= 2 && /\b(or|vs\.?|versus|compared (with|to)|better)\b/.test(s);
}
