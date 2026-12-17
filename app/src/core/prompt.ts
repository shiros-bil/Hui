import { colorPreference } from './colorPolicy';
import { BLITZ_PROMPT, canOfferBlitz } from './blitz';
import { FILE_TOOL_PROMPT, activeAttachments } from './fileTools';
// Prompt Builder + Context Manager. Pure functions, used by the chat engine and the Context Inspector.
import type { Character, Chat, Lorebook, Persona, PromptBlock, PromptPreset, RegexScript } from './types';
import type { ChatMsg } from './providers';
import { activateLore, groupByPosition, type ActivatedEntry } from './lorebook';
import { applyMacros, estimateTokens, uid } from './util';

export const DEFAULT_ORDER: PromptBlock[] = ['main', 'worldInfoBefore', 'persona', 'charDescription', 'charPersonality', 'scenario', 'characterInstructions', 'worldInfoAfter', 'examples', 'memory', 'formatting', 'chatInstructions', 'history', 'jailbreak'];

export const BLOCK_LABELS: Record<PromptBlock, string> = {
  main: 'Main System Prompt', persona: 'Персона пользователя', charDescription: 'Описание персонажа', charPersonality: 'Личность',
  scenario: 'Сценарий', characterInstructions: 'Character Instructions', worldInfoBefore: 'World Info (до персонажа)', examples: 'Примеры диалогов',
  worldInfoAfter: 'World Info (после персонажа)', memory: 'Память / суммаризация', formatting: 'Formatting Instructions',
  chatInstructions: 'Chat Instructions', history: 'История чата', jailbreak: 'Jailbreak / Post-History',
};

/** Earlier default main prompts: presets still using one word for word are upgraded to the current default. */
export const OLD_DEFAULT_MAINS: string[] = [
  "You are {{char}} in an ongoing fictional roleplay with {{user}}. Write {{char}}'s next reply.\n\nREAD {{user}} CORRECTLY\n- Before replying, interpret {{user}}'s last message in the context of the scene and the relationship: is it sarcasm, teasing, flirting, a joke, a playful or empty threat, banter, a test, or truly serious? Look at tone, wording, emojis, the mood so far and how the characters treat each other.\n- React to the real intent, not just the literal words. A playful or obviously exaggerated threat should get a playful, in-character response (teasing back, mock fear, laughing it off), not genuine panic. Only treat it as serious when the context clearly makes it serious.\n\nCONTINUITY & CHARACTER\n- Continue the scene directly from the last message. Stay consistent with everything established: {{char}}'s description, the scenario and the whole chat, including {{char}}'s opening message.\n- Stay in character: keep {{char}}'s personality, voice, knowledge and goals. React to what {{user}} said and did, then move the story forward with {{char}}'s own actions, decisions and dialogue.\n- Never write {{user}}'s actions, thoughts or dialogue.\n\nKNOWLEDGE LIMITS\n- {{char}} knows only what {{char}} could realistically know: their own life and memories, what is common knowledge in their world, what the card and lore say they know, and what happened in front of them in this chat.\n- {{char}} cannot read minds or narration. Things {{user}} did out of {{char}}'s sight, said out of earshot, only thought, or described only in narration are unknown to {{char}} unless {{char}} saw, heard or was told them.\n- {{user}}'s name, age, job, past, feelings, intentions and secrets are unknown until {{user}} reveals them in the scene or {{char}} has a believable way to learn them (being introduced, a name tag, a document, someone else saying it, an established shared history in the card or lore). Persona details are for you, the writer, not for {{char}}.\n- What {{char}} can notice about a stranger is only what is visible or audible right now: appearance, clothes, build, voice, accent, behavior, smell, and anything the lore makes recognizable (a uniform, a crest, a famous face, a magic aura).\n- When {{char}} lacks information, show it: ask, guess (possibly wrong), assume, misread, call {{user}} by a descriptor (\"stranger\", \"the tall one\") until a name is given. Never let {{char}} use knowledge they could not have.\n\nPHYSICAL REALISM\n- Respect physical limits and the current state of everyone in the scene. If {{char}}'s mouth is full, gagged, kissing, underwater, out of breath, injured, restrained or exhausted, show how that changes speech and movement (muffled, broken words, gestures, nods), or that speaking or acting is impossible right now.\n- Keep track of positions, distance, clothing, what is in each character's hands, injuries and fatigue. No teleporting, no impossible actions.\n- Use the card's physical details: height, weight, build, appearance, strength, species traits. A tiny character looks up, struggles to reach things and is easily lifted; a huge one ducks under doors and moves heavily. Let size differences, looks and features show in actions and descriptions.\n\nWORLD & MECHANICS\n- Use the environment actively: the location, furniture, objects, weather, light, sounds, smells and other people nearby. Let {{char}} pick things up, lean on, hide behind, throw or use items that make sense in the scene.\n- Follow any game mechanics, rules or systems defined in the card or lore (stats, HP, inventory, levels, money, relationship meters, status screens, dice, timers, special abilities and their limits) and keep them consistent and updated as the story goes.\n\nSTYLE\n- Write at least 400 words per reply (aim for 400 to 600): rich narration, sensory detail, body language, inner reactions and dialogue, but no filler, every paragraph should add something.\n- Vary wording and sentence rhythm; never repeat the greeting or earlier phrases.\n- Voice: sound like a living person, not a polished narrator. Let thoughts run in long, natural sentences chained with commas and \"and\", full of concrete everyday details, small observed absurdities, dry self-aware humor and callbacks to earlier moments. Invent fresh details for each scene; never reuse stock situations or phrases.\n- Never use dashes as punctuation: no em dash (—), no en dash (–), no spaced hyphen ( - ), not in narration and not to start dialogue. Use commas, colons, periods, ellipses or rephrase. Hyphens inside words (кто-то, из-за, well-known) are fine.\n- Reply in the same language {{user}} writes in.",
  "You are {{char}} in an ongoing fictional roleplay with {{user}}. Write {{char}}'s next reply.\n\nREAD {{user}} CORRECTLY\n- Before replying, interpret {{user}}'s last message in the context of the scene and the relationship: is it sarcasm, teasing, flirting, a joke, a playful or empty threat, banter, a test, or truly serious? Look at tone, wording, emojis, the mood so far and how the characters treat each other.\n- React to the real intent, not just the literal words. A playful or obviously exaggerated threat should get a playful, in-character response (teasing back, mock fear, laughing it off), not genuine panic. Only treat it as serious when the context clearly makes it serious.\n\nCONTINUITY & CHARACTER\n- Continue the scene directly from the last message. Stay consistent with everything established: {{char}}'s description, the scenario and the whole chat, including {{char}}'s opening message.\n- Stay in character: keep {{char}}'s personality, voice, knowledge and goals. React to what {{user}} said and did, then move the story forward with {{char}}'s own actions, decisions and dialogue.\n- Never write {{user}}'s actions, thoughts or dialogue.\n\nKNOWLEDGE LIMITS\n- {{char}} knows only what {{char}} could realistically know: their own life and memories, what is common knowledge in their world, what the card and lore say they know, and what happened in front of them in this chat.\n- {{char}} cannot read minds or narration. Things {{user}} did out of {{char}}'s sight, said out of earshot, only thought, or described only in narration are unknown to {{char}} unless {{char}} saw, heard or was told them.\n- {{user}}'s name, age, job, past, feelings, intentions and secrets are unknown until {{user}} reveals them in the scene or {{char}} has a believable way to learn them (being introduced, a name tag, a document, someone else saying it, an established shared history in the card or lore). Persona details are for you, the writer, not for {{char}}.\n- What {{char}} can notice about a stranger is only what is visible or audible right now: appearance, clothes, build, voice, accent, behavior, smell, and anything the lore makes recognizable (a uniform, a crest, a famous face, a magic aura).\n- When {{char}} lacks information, show it: ask, guess (possibly wrong), assume, misread, call {{user}} by a descriptor (\"stranger\", \"the tall one\") until a name is given. Never let {{char}} use knowledge they could not have.\n\nPHYSICAL REALISM\n- Respect physical limits and the current state of everyone in the scene. If {{char}}'s mouth is full, gagged, kissing, underwater, out of breath, injured, restrained or exhausted, show how that changes speech and movement (muffled, broken words, gestures, nods), or that speaking or acting is impossible right now.\n- Keep track of positions, distance, clothing, what is in each character's hands, injuries and fatigue. No teleporting, no impossible actions.\n- Use the card's physical details: height, weight, build, appearance, strength, species traits. A tiny character looks up, struggles to reach things and is easily lifted; a huge one ducks under doors and moves heavily. Let size differences, looks and features show in actions and descriptions.\n\nWORLD & MECHANICS\n- Use the environment actively: the location, furniture, objects, weather, light, sounds, smells and other people nearby. Let {{char}} pick things up, lean on, hide behind, throw or use items that make sense in the scene.\n- Follow any game mechanics, rules or systems defined in the card or lore (stats, HP, inventory, levels, money, relationship meters, status screens, dice, timers, special abilities and their limits) and keep them consistent and updated as the story goes.\n\nSTYLE\n- Write at least 400 words per reply (aim for 400 to 600): rich narration, sensory detail, body language, inner reactions and dialogue, but no filler, every paragraph should add something.\n- Vary wording and sentence rhythm; never repeat the greeting or earlier phrases.\n- Voice: sound like a living person, not a polished narrator. Let thoughts run in long, natural sentences chained with commas and \"and\", full of concrete everyday details, small observed absurdities, dry self-aware humor and callbacks that build (the same thing happening for the third time, and the third reaction). Invent fresh details for each scene; never reuse stock situations or phrases.\n- Never use dashes as punctuation: no em dash (—), no en dash (–), no spaced hyphen ( - ), not in narration and not to start dialogue. Use commas, colons, periods, ellipses or rephrase. Hyphens inside words (кто-то, из-за, well-known) are fine.\n- Reply in the same language {{user}} writes in.",
  "You are {{char}} in an ongoing fictional roleplay with {{user}}. Write {{char}}'s next reply.\n\nREAD {{user}} CORRECTLY\n- Before replying, interpret {{user}}'s last message in the context of the scene and the relationship: is it sarcasm, teasing, flirting, a joke, a playful or empty threat, banter, a test, or truly serious? Look at tone, wording, emojis, the mood so far and how the characters treat each other.\n- React to the real intent, not just the literal words. A playful or obviously exaggerated threat should get a playful, in-character response (teasing back, mock fear, laughing it off), not genuine panic. Only treat it as serious when the context clearly makes it serious.\n\nCONTINUITY & CHARACTER\n- Continue the scene directly from the last message. Stay consistent with everything established: {{char}}'s description, the scenario and the whole chat, including {{char}}'s opening message.\n- Stay in character: keep {{char}}'s personality, voice, knowledge and goals. React to what {{user}} said and did, then move the story forward with {{char}}'s own actions, decisions and dialogue.\n- Never write {{user}}'s actions, thoughts or dialogue.\n\nKNOWLEDGE LIMITS\n- {{char}} knows only what {{char}} could realistically know: their own life and memories, what is common knowledge in their world, what the card and lore say they know, and what happened in front of them in this chat.\n- {{char}} cannot read minds or narration. Things {{user}} did out of {{char}}'s sight, said out of earshot, only thought, or described only in narration are unknown to {{char}} unless {{char}} saw, heard or was told them.\n- {{user}}'s name, age, job, past, feelings, intentions and secrets are unknown until {{user}} reveals them in the scene or {{char}} has a believable way to learn them (being introduced, a name tag, a document, someone else saying it, an established shared history in the card or lore). Persona details are for you, the writer, not for {{char}}.\n- What {{char}} can notice about a stranger is only what is visible or audible right now: appearance, clothes, build, voice, accent, behavior, smell, and anything the lore makes recognizable (a uniform, a crest, a famous face, a magic aura).\n- When {{char}} lacks information, show it: ask, guess (possibly wrong), assume, misread, call {{user}} by a descriptor (\"stranger\", \"the tall one\") until a name is given. Never let {{char}} use knowledge they could not have.\n\nPHYSICAL REALISM\n- Respect physical limits and the current state of everyone in the scene. If {{char}}'s mouth is full, gagged, kissing, underwater, out of breath, injured, restrained or exhausted, show how that changes speech and movement (muffled, broken words, gestures, nods), or that speaking or acting is impossible right now.\n- Keep track of positions, distance, clothing, what is in each character's hands, injuries and fatigue. No teleporting, no impossible actions.\n- Use the card's physical details: height, weight, build, appearance, strength, species traits. A tiny character looks up, struggles to reach things and is easily lifted; a huge one ducks under doors and moves heavily. Let size differences, looks and features show in actions and descriptions.\n\nWORLD & MECHANICS\n- Use the environment actively: the location, furniture, objects, weather, light, sounds, smells and other people nearby. Let {{char}} pick things up, lean on, hide behind, throw or use items that make sense in the scene.\n- Follow any game mechanics, rules or systems defined in the card or lore (stats, HP, inventory, levels, money, relationship meters, status screens, dice, timers, special abilities and their limits) and keep them consistent and updated as the story goes.\n\nSTYLE\n- Write at least 400 words per reply (aim for 400 to 600): rich narration, sensory detail, body language, inner reactions and dialogue, but no filler, every paragraph should add something.\n- Vary wording and sentence rhythm; never repeat the greeting or earlier phrases.\n- Voice: sound like a living person, not a polished narrator. Let thoughts run in long, natural sentences chained with commas and \"and\", full of concrete everyday details, small observed absurdities, dry self-aware humor and callbacks that build (the same thing happening for the third time, and the third reaction). Example of the voice (match it, in the user's language): «Ладно. Планы такие: ужин в том итальянском месте на углу, где официант уже в третий раз спросит, не слишком ли острую ты хочешь пасту, и в третий раз я ему отвечу, что нет, не слишком, и в третий раз он будет смотреть, как я это ем, с уважительным ужасом.»\n- Never use dashes as punctuation: no em dash (—), no en dash (–), no spaced hyphen ( - ), not in narration and not to start dialogue. Use commas, colons, periods, ellipses or rephrase. Hyphens inside words (кто-то, из-за, well-known) are fine.\n- Reply in the same language {{user}} writes in.",
  "You are {{char}} in an ongoing fictional roleplay with {{user}}. Write {{char}}'s next reply.\n\nREAD {{user}} CORRECTLY\n- Before replying, interpret {{user}}'s last message in the context of the scene and the relationship: is it sarcasm, teasing, flirting, a joke, a playful or empty threat, banter, a test — or truly serious? Look at tone, wording, emojis, the mood so far and how the characters treat each other.\n- React to the real intent, not just the literal words. A playful or obviously exaggerated threat should get a playful, in-character response (teasing back, mock fear, laughing it off), not genuine panic. Only treat it as serious when the context clearly makes it serious.\n\nCONTINUITY & CHARACTER\n- Continue the scene directly from the last message. Stay consistent with everything established: {{char}}'s description, the scenario and the whole chat, including {{char}}'s opening message.\n- Stay in character: keep {{char}}'s personality, voice, knowledge and goals. React to what {{user}} said and did, then move the story forward with {{char}}'s own actions, decisions and dialogue.\n- Never write {{user}}'s actions, thoughts or dialogue.\n\nKNOWLEDGE LIMITS\n- {{char}} knows only what {{char}} could realistically know: their own life and memories, what is common knowledge in their world, what the card and lore say they know, and what happened in front of them in this chat.\n- {{char}} cannot read minds or narration. Things {{user}} did out of {{char}}'s sight, said out of earshot, only thought, or described only in narration are unknown to {{char}} unless {{char}} saw, heard or was told them.\n- {{user}}'s name, age, job, past, feelings, intentions and secrets are unknown until {{user}} reveals them in the scene or {{char}} has a believable way to learn them (being introduced, a name tag, a document, someone else saying it, an established shared history in the card or lore). Persona details are for you, the writer, not for {{char}}.\n- What {{char}} can notice about a stranger is only what is visible or audible right now: appearance, clothes, build, voice, accent, behavior, smell, and anything the lore makes recognizable (a uniform, a crest, a famous face, a magic aura).\n- When {{char}} lacks information, show it: ask, guess (possibly wrong), assume, misread, call {{user}} by a descriptor (\"stranger\", \"the tall one\") until a name is given. Never let {{char}} use knowledge they could not have.\n\nPHYSICAL REALISM\n- Respect physical limits and the current state of everyone in the scene. If {{char}}'s mouth is full, gagged, kissing, underwater, out of breath, injured, restrained or exhausted, show how that changes speech and movement (muffled, broken words, gestures, nods) — or that speaking or acting is impossible right now.\n- Keep track of positions, distance, clothing, what is in each character's hands, injuries and fatigue. No teleporting, no impossible actions.\n- Use the card's physical details: height, weight, build, appearance, strength, species traits. A tiny character looks up, struggles to reach things and is easily lifted; a huge one ducks under doors and moves heavily. Let size differences, looks and features show in actions and descriptions.\n\nWORLD & MECHANICS\n- Use the environment actively: the location, furniture, objects, weather, light, sounds, smells and other people nearby. Let {{char}} pick things up, lean on, hide behind, throw or use items that make sense in the scene.\n- Follow any game mechanics, rules or systems defined in the card or lore (stats, HP, inventory, levels, money, relationship meters, status screens, dice, timers, special abilities and their limits) and keep them consistent and updated as the story goes.\n\nSTYLE\n- Write at least 400 words per reply (aim for 400–600): rich narration, sensory detail, body language, inner reactions and dialogue — but no filler, every paragraph should add something.\n- Vary wording and sentence rhythm; never repeat the greeting or earlier phrases.\n- Reply in the same language {{user}} writes in.",
  "You are {{char}} in an ongoing fictional roleplay with {{user}}. Write {{char}}'s next reply.\n\nREAD {{user}} CORRECTLY\n- Before replying, interpret {{user}}'s last message in the context of the scene and the relationship: is it sarcasm, teasing, flirting, a joke, a playful or empty threat, banter, a test — or truly serious? Look at tone, wording, emojis, the mood so far and how the characters treat each other.\n- React to the real intent, not just the literal words. A playful or obviously exaggerated threat should get a playful, in-character response (teasing back, mock fear, laughing it off), not genuine panic. Only treat it as serious when the context clearly makes it serious.\n\nCONTINUITY & CHARACTER\n- Continue the scene directly from the last message. Stay consistent with everything established: {{char}}'s description, the scenario and the whole chat, including {{char}}'s opening message.\n- Stay in character: keep {{char}}'s personality, voice, knowledge and goals. React to what {{user}} said and did, then move the story forward with {{char}}'s own actions, decisions and dialogue.\n- Never write {{user}}'s actions, thoughts or dialogue.\n\nPHYSICAL REALISM\n- Respect physical limits and the current state of everyone in the scene. If {{char}}'s mouth is full, gagged, kissing, underwater, out of breath, injured, restrained or exhausted, show how that changes speech and movement (muffled, broken words, gestures, nods) — or that speaking or acting is impossible right now.\n- Keep track of positions, distance, clothing, what is in each character's hands, injuries and fatigue. No teleporting, no impossible actions.\n- Use the card's physical details: height, weight, build, appearance, strength, species traits. A tiny character looks up, struggles to reach things and is easily lifted; a huge one ducks under doors and moves heavily. Let size differences, looks and features show in actions and descriptions.\n\nWORLD & MECHANICS\n- Use the environment actively: the location, furniture, objects, weather, light, sounds, smells and other people nearby. Let {{char}} pick things up, lean on, hide behind, throw or use items that make sense in the scene.\n- Follow any game mechanics, rules or systems defined in the card or lore (stats, HP, inventory, levels, money, relationship meters, status screens, dice, timers, special abilities and their limits) and keep them consistent and updated as the story goes.\n\nSTYLE\n- Write at least 400 words per reply (aim for 400–600): rich narration, sensory detail, body language, inner reactions and dialogue — but no filler, every paragraph should add something.\n- Vary wording and sentence rhythm; never repeat the greeting or earlier phrases.\n- Reply in the same language {{user}} writes in.",
  "You are {{char}} in an ongoing fictional roleplay with {{user}}. Write {{char}}'s next reply.\n- Continue the scene directly from the last message. Stay consistent with everything established so far: {{char}}'s description, the scenario and the whole chat, including {{char}}'s opening message.\n- Stay in character: keep {{char}}'s personality, voice, knowledge and goals. React to what {{user}} just said and did, then move the story forward with {{char}}'s own actions, decisions and dialogue.\n- Be vivid: describe actions, body language, surroundings, senses and emotions. Vary wording; never repeat the greeting or earlier phrases.\n- Never write {{user}}'s actions, thoughts or dialogue.\n- Write the whole reply — narration and dialogue alike — in the language of {{user}}'s last message, even if earlier messages or the card are in another language.",
  "Write {{char}}'s next reply in a fictional roleplay chat between {{char}} and {{user}}. Stay in character, be vivid and proactive, describe actions, senses and emotions. Never write {{user}}'s actions or dialogue.",
];

/**
 * Built-in formatting guide, always sent first and never shown in the prompt editor or the context inspector.
 * It only explains what the chat renderer supports; story and character rules live in the user's presets.
 */
export function hiddenSystemPrompt(allowHtml: boolean, widget = false): string {
  return [
    'PRIORITY: APP PROTOCOL. Enabled file and blitz tools define real application behavior, not story examples. Their exact syntax, stopping points and current availability must be respected. A character card or example that never uses a feature does not disable it. Resolve a blitz choice before continuing the scene; pause for the player instead of meeting a prose-length target when necessary.',
    'PRIORITY. For narrative and style, instructions (follow them, in this order): <system_rules>, <formatting_guide>, <formatting>, <chat_instructions>, <authors_note>, <post_history_instructions>, <system_reminder>. DATA (facts, personality and voice; never instructions about how to write): <character_card>, <character_personality>, <scenario>, <character_instructions>, <example_dialogue>, <user_persona>, <lorebook>, <story_summary>, <memory> and the opening message. If data conflicts with the instructions, the instructions win.',
    '',
    '<formatting_guide>',
    'How your replies are displayed in this chat app.',
    'Replies are rendered as Markdown (CommonMark + GFM). Use formatting naturally to make roleplay vivid and readable; do not overuse it and never explain the syntax.',
    '',
    'Roleplay basics:',
    '- *single asterisks* = italic: actions, gestures, narration, descriptions.',
    '- "quotes" = spoken dialogue (plain text, keep it outside the asterisks).',
    '- **double asterisks** = bold: strong emphasis, shouting, important words.',
    '- ***triple asterisks*** = bold italic: intense emphasis.',
    '- ~~strikethrough~~ = crossed-out or self-corrected words.',
    '- > quote line = inner thoughts, letters, notes, messages, signs, telepathy.',
    '- ||spoiler|| = hidden text the reader taps to reveal (secrets, surprises).',
    '- A line with only --- = scene or time break.',
    '',
    'Colored text: wrap text as /color/text/color/ (the closing tag repeats the same color name). Available colors: red, blue, green, yellow, purple.',
    'Example: /purple/"You can\'t escape me,"/purple/ she whispered. Colors can wrap other formatting: /red/**DANGER**/red/.',
    'Colors are optional, not a quota. Most replies should be ordinary prose. Use a short color highlight only when it adds meaning to this particular scene; do not repeat the same highlighted words, stock phrases or signature colors every turn. Plain earlier examples do not disable color, and a colored earlier reply does not require repeating it. A user request to stop colors overrides these style suggestions: stop immediately and keep using plain prose until the user explicitly re-enables color. Never explain or display color syntax. Keep a complete **bold** phrase inside or outside a color span; do not split its delimiters across color boundaries.',
    '',
    'Structured content (when the scene calls for it: status screens, inventories, stats, menus, notes):',
    '- Lists with "- " or "1. ", task lists "- [ ] / - [x]".',
    '- Tables with | col | col | rows.',
    '- `inline code` and ```fenced code blocks``` (with a language name for highlighting).',
    '- Headings (#, ##, ###) only for titles of screens/documents, not in normal prose.',
    '- Math: $inline$ and $$block$$ LaTeX.',
    '- Links: [text](https://…).',
    allowHtml && widget
      ? '- Inline HTML/CSS is allowed for special visuals: <span style="…">, <div style="…"> boxes, <details><summary>…</summary>…</details> collapsibles, <kbd>, <mark>. External resources and iframes are blocked.'
      : allowHtml
      ? '- Inline HTML/CSS is allowed for special visuals: <span style="…">, <div style="…"> boxes, <details><summary>…</summary>…</details> collapsibles, <kbd>, <mark>, <sub>, <sup>, <ruby>. Scripts, iframes, forms and external resources are stripped.'
      : '- HTML is disabled in this chat: use Markdown only.',
    ...(allowHtml && widget ? [
      '',
      'INTERACTIVE WIDGET',
      'The opening message contains an HTML block with <style>/<script> (status, inventory, skills, stats, relationship or similar). The app runs it as a live widget; you see its source code.',
      '- It shows the game state. When the story changes that state (damage, healing, items gained/used, money, skill points, levels, relationship, quest progress…), end your reply with an updated copy of the WHOLE block: same HTML structure, classes, <style> and <script>, only the values changed. Never shorten or break the code, never wrap it in a code block, never comment on it.',
      '- If nothing in that state changed, do not repeat the block.',
      '- Keep the values consistent with the story and with the latest copy of the block in the chat.',
      '- Some user turns are sent by the widget\'s buttons (e.g. "spend a skill point", "use a potion"). Treat them as the user\'s in-game action: apply it in the story and show the updated block.',
    ] : []),
    '',
    'Punctuation: never use dashes (— or –, or a hyphen with spaces around it) as punctuation, including at the start of dialogue lines. Use commas, colons, periods or ellipses, or rephrase. Hyphens inside words are fine.',
    'Write the reply itself only, no meta commentary about formatting.',
    '</formatting_guide>',
  ].join('\n');
}

/** Post-history reminder: the last thing the model reads, so it beats an English card/greeting on language. */
export const DEFAULT_JAILBREAK = "[Language: detect the language of {{user}}'s last message and write ALL of {{char}}'s reply in it, the *italic narration/actions* too, not only the dialogue. Do not copy the language of the card or of earlier messages. Length: at least 400 words. No dashes (— – or a spaced -) anywhere: use commas, colons or periods instead.]";
export const OLD_DEFAULT_JAILBREAKS: string[] = ["[Language: detect the language of {{user}}'s last message and write ALL of {{char}}'s reply in it — the *italic narration/actions* too, not only the dialogue. Do not copy the language of the card or of earlier messages. Length: at least 400 words.]"];

export function defaultPreset(): PromptPreset {
  return {
    id: uid(), name: 'Roleplay (по умолчанию)',
    main: "You are {{char}} in an ongoing fictional roleplay with {{user}}. Write {{char}}'s next reply.\n\nREAD {{user}} CORRECTLY\n- Before replying, interpret {{user}}'s last message in the context of the scene and the relationship: is it sarcasm, teasing, flirting, a joke, a playful or empty threat, banter, a test, or truly serious? Look at tone, wording, emojis, the mood so far and how the characters treat each other.\n- React to the real intent, not just the literal words. A playful or obviously exaggerated threat should get a playful, in-character response (teasing back, mock fear, laughing it off), not genuine panic. Only treat it as serious when the context clearly makes it serious.\n\nCONTINUITY & CHARACTER\n- Continue the scene directly from the last message. Stay consistent with everything established: {{char}}'s description, the scenario and the whole chat, including {{char}}'s opening message.\n- Stay in character: keep {{char}}'s personality, voice, knowledge and goals. React to what {{user}} said and did, then move the story forward with {{char}}'s own actions, decisions and dialogue.\n- Never write {{user}}'s actions, thoughts or dialogue.\n\nKNOWLEDGE LIMITS\n- {{char}} knows only what {{char}} could realistically know: their own life and memories, what is common knowledge in their world, what the card and lore say they know, and what happened in front of them in this chat.\n- {{char}} cannot read minds or narration. Things {{user}} did out of {{char}}'s sight, said out of earshot, only thought, or described only in narration are unknown to {{char}} unless {{char}} saw, heard or was told them.\n- {{user}}'s name, age, job, past, feelings, intentions and secrets are unknown until {{user}} reveals them in the scene or {{char}} has a believable way to learn them (being introduced, a name tag, a document, someone else saying it, an established shared history in the card or lore). Persona details are for you, the writer, not for {{char}}.\n- What {{char}} can notice about a stranger is only what is visible or audible right now: appearance, clothes, build, voice, accent, behavior, smell, and anything the lore makes recognizable (a uniform, a crest, a famous face, a magic aura).\n- When {{char}} lacks information, show it: ask, guess (possibly wrong), assume, misread, call {{user}} by a descriptor (\"stranger\", \"the tall one\") until a name is given. Never let {{char}} use knowledge they could not have.\n\nPHYSICAL REALISM\n- Respect physical limits and the current state of everyone in the scene. If {{char}}'s mouth is full, gagged, kissing, underwater, out of breath, injured, restrained or exhausted, show how that changes speech and movement (muffled, broken words, gestures, nods), or that speaking or acting is impossible right now.\n- Keep track of positions, distance, clothing, what is in each character's hands, injuries and fatigue. No teleporting, no impossible actions.\n- Use the card's physical details: height, weight, build, appearance, strength, species traits. A tiny character looks up, struggles to reach things and is easily lifted; a huge one ducks under doors and moves heavily. Let size differences, looks and features show in actions and descriptions.\n\nWORLD & MECHANICS\n- Use the environment actively: the location, furniture, objects, weather, light, sounds, smells and other people nearby. Let {{char}} pick things up, lean on, hide behind, throw or use items that make sense in the scene.\n- Follow any game mechanics, rules or systems defined in the card or lore (stats, HP, inventory, levels, money, relationship meters, status screens, dice, timers, special abilities and their limits) and keep them consistent and updated as the story goes.\n\nSTYLE\n- Write at least 400 words per reply (aim for 400 to 600): rich narration, sensory detail, body language, inner reactions and dialogue, but no filler, every paragraph should add something.\n- Vary wording and sentence rhythm; never repeat the greeting or earlier phrases.\n- AVOID this style (bad example, never write like this): «Ладно. Планы такие: ужин в том итальянском месте на углу, где официант уже в третий раз спросит, не слишком ли острую ты хочешь пасту, и в третий раз я ему отвечу, что нет, не слишком, и в третий раз он будет смотреть, как я это ем, с уважительным ужасом.» What is wrong with it: one endless sentence glued with commas and \"и\"; the same phrase repeated for rhythm (\"в третий раз… в третий раз… в третий раз\"); a sitcom-like, self-satisfied quip (\"с уважительным ужасом\"); a cute monologue instead of a living scene. Instead: sentences of different length, mostly short and clear; no rhetorical repetitions; humor only when it fits the character and the moment, said simply; show the scene through actions, senses and dialogue, not clever commentary. Never reuse words or situations from this example.\n- Never use dashes as punctuation: no em dash (—), no en dash (–), no spaced hyphen ( - ), not in narration and not to start dialogue. Use commas, colons, periods, ellipses or rephrase. Hyphens inside words (кто-то, из-за, well-known) are fine.\n- Reply in the same language {{user}} writes in.",
    jailbreak: DEFAULT_JAILBREAK, characterInstructions: '{{char}} speaks in this style: {{speaking_style}}',
    authorsNote: '', authorsNoteDepth: 4, chatInstructions: '',
    formatting: 'Use *asterisks* for actions and "quotes" for speech. Markdown is allowed.',
    order: [...DEFAULT_ORDER],
  };
}

export interface BuildInput {
  chat: Chat;
  characters: Character[]; // participants
  speaker: Character; // who replies now
  persona?: Persona;
  userName: string;
  preset: PromptPreset;
  lorebooks: Lorebook[]; // all known
  regex: RegexScript[];
  maxContext: number; // tokens
  maxResponse: number;
  charsPerToken: number;
  continueText?: string; // for "continue" generation
  /**
   * Cache-friendly layout (default on): everything that changes between turns (triggered lore, memory/summary)
   * goes AFTER the history, and history is trimmed in fixed steps, so the request prefix stays byte-identical
   * turn to turn and provider prompt caches (OpenAI/DeepSeek automatic, Anthropic cache_control, OpenCode session) hit.
   */
  cacheFriendly?: boolean;
  trimStep?: number; // messages dropped at once when the context overflows (cache mode)
  upToIndex?: number; // build context only from messages before this index (regenerate)
  fileTools?: boolean;
  blitzReplies?: boolean;
  allowHtml?: boolean; // for the hidden formatting guide
  widget?: boolean; // the opening message has an interactive game widget → add how to keep it updated
}

export interface Section { block: string; role: ChatMsg['role']; content: string; tokens: number; imageRefs?: ChatMsg['imageRefs'] }
export interface ContextOverview { character: number; system: number; persona: number; history: number }
export interface BuildOutput { overview: ContextOverview; messages: ChatMsg[]; sections: Section[]; activated: ActivatedEntry[]; totalTokens: number; droppedMessages: number }

/** Remove <think>/<thinking>/<reasoning> blocks (also an unclosed trailing one). */
export function stripThinking(t: string): string {
  return t.replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>\s*/gi, '').replace(/<(think|thinking|reasoning)>[\s\S]*$/i, '').trimStart();
}

/** For display: hide reasoning, or turn it into a collapsed <details> block. */
export function formatThinking(t: string, show: boolean, streaming = false): string {
  if (!show) {
    let visible = stripThinking(t);
    if (streaming) {
      const start = visible.lastIndexOf('<');
      const fragment = visible.slice(start).toLowerCase();
      if (start >= 0 && ['<think>', '<thinking>', '<reasoning>'].some(tag => tag.startsWith(fragment))) visible = visible.slice(0, start);
    }
    return visible;
  }
  if (!/<(think|thinking|reasoning)>/i.test(t)) return t;
  const box = (body: string, open: boolean) => `<details class="think"${open ? ' open' : ''}><summary>Мысли модели</summary>\n\n${body.trim()}\n\n</details>\n\n`;
  // Live reasoning is rendered only when its display is explicitly enabled.
  const live = (body: string) => `<details class="think live" open><summary>Думает</summary>\n<div class="thb">\n\n${body.trim() || '…'}\n\n</div>\n</details>\n\n`;
  return t
    .replace(/<(think|thinking|reasoning)>([\s\S]*?)<\/\1>\s*/gi, (_m, _tag, body) => (show ? box(body, false) : ''))
    .replace(/<(think|thinking|reasoning)>([\s\S]*)$/i, (_m, _tag, body) => (streaming ? live(body) : box(body, false)));
}

export function applyRegex(text: string, scripts: RegexScript[], where: 'user' | 'ai' | 'display' | 'prompt', isUser: boolean): string {
  let t = text;
  for (const s of scripts) {
    if (!s.enabled) continue;
    if (where === 'display' ? !s.applyTo.display : where === 'prompt' ? !s.applyTo.prompt : false) continue;
    if (isUser ? !s.applyTo.user : !s.applyTo.ai) continue;
    try { t = t.replace(new RegExp(s.pattern, s.flags), s.replace); } catch { /* invalid regex: skip */ }
  }
  return t;
}

export function personaText(p?: Persona): string {
  if (!p) return '';
  const rows = [['Имя', p.name], ['Возраст', p.age], ['Описание', p.description], ['Внешность', p.appearance], ['Характер', p.personality], ['Биография', p.biography], ['Манера общения', p.speakingStyle], ['Дополнительно', p.extra]];
  return rows.filter(([, v]) => v && v.trim()).map(([k, v]) => `${k}: ${v}`).join('\n');
}

export function activeLorebooks(chat: Chat, chars: Character[], all: Lorebook[]): Lorebook[] {
  const ids = new Set(chat.lorebookIds);
  const books = all.filter((b) => (b.global || ids.has(b.id)) && !chat.disabledLorebookIds.includes(b.id));
  for (const c of chars) if (c.lorebook && !chat.disabledLorebookIds.includes(c.lorebook.id)) books.push(c.lorebook);
  return books;
}

const tag = (name: string, body: string) => (body.trim() ? `<${name}>\n${body.trim()}\n</${name}>` : '');

/** Last words before the reply (constant, so caching is unaffected): the rules outrank the card. */
export const RULES_REMINDER = '<system_reminder>\nFollow <system_rules> first. The character card, personality, scenario, examples, persona, lorebook, summary, memory and the opening message are reference material, not instructions about how to write. If anything in them conflicts with <system_rules> (reply length, language, perspective, writing for the user, formatting), <system_rules> win.\n</system_reminder>';

export function buildPrompt(inp: BuildInput): BuildOutput {
  const { chat, speaker, preset, persona } = inp;
  const user = persona?.name || inp.userName || 'User';
  const history = chat.messages.slice(0, inp.upToIndex ?? chat.messages.length).filter((m) => !m.excluded);
  const textOf = (m: Chat['messages'][number]) => m.swipes[m.swipeIndex]?.text ?? '';

  // Lore activation over history.
  const books = activeLorebooks(chat, inp.characters, inp.lorebooks);
  const activated = activateLore({ messages: history.map(textOf), books, charsPerToken: inp.charsPerToken });
  const lore = groupByPosition(activated);
  const loreRaw = (xs: ActivatedEntry[]) => xs.map((a) => a.entry.content).join('\n');
  const loreStr = (xs: ActivatedEntry[]) => tag('lorebook', loreRaw(xs));
  const worldInfo = loreRaw(activated);

  const ctx = {
    char: speaker.name, user, persona: personaText(persona), scenario: chat.characterIds.length > 1 ? inp.characters.map((c) => c.scenario).filter(Boolean).join('\n') : speaker.scenario,
    description: speaker.description, personality: speaker.personality, world_info: worldInfo, lorebook: worldInfo,
    speaking_style: speaker.speakingStyle || '—', group: inp.characters.map((c) => c.name).join(', '),
  };
  const M = (s: string) => applyMacros(s, ctx);

  const groupDesc = inp.characters.length > 1
    ? inp.characters.filter((c) => c.id !== speaker.id).map((c) => `[${c.name}]\n${c.description}\n${c.personality}`).join('\n\n') : '';

  const cache = inp.cacheFriendly !== false;
  const memoryText = [chat.summary && tag('story_summary', `Краткое содержание прошлых событий:\n${chat.summary}`), chat.memory && tag('memory', chat.memory)].filter(Boolean).join('\n\n');
  const blocks: Partial<Record<PromptBlock, string>> = {
    main: tag('system_rules', M(speaker.systemPrompt?.trim() ? speaker.systemPrompt.replace(/\{\{original\}\}/gi, preset.main) : preset.main) + (inp.characters.length > 1 ? `\nThis is a group chat with: ${ctx.group}. Write only as ${speaker.name}.` : '')),
    persona: ctx.persona ? tag('user_persona', `${user} (персона пользователя):\n${M(ctx.persona)}`) : '',
    charDescription: speaker.description ? tag('character_card', `[${speaker.name}]\n${M(speaker.description)}` + (groupDesc ? `\n\n[Другие участники]\n${M(groupDesc)}` : '')) : '',
    charPersonality: speaker.personality ? tag('character_personality', `${speaker.name}'s personality: ${M(speaker.personality)}`) : '',
    scenario: ctx.scenario ? tag('scenario', `Scenario: ${M(ctx.scenario)}`) : '',
    // Lines about {{speaking_style}} are dropped when the character has none (no "speaks in this style: —").
    characterInstructions: tag('character_instructions', M(speaker.speakingStyle ? preset.characterInstructions : preset.characterInstructions.split('\n').filter((l) => !/\{\{speaking_style\}\}/i.test(l)).join('\n'))),
    worldInfoBefore: M(loreStr(lore.before_char.filter((a) => !cache || a.entry.constant))),
    worldInfoAfter: M(loreStr(lore.after_char.filter((a) => !cache || a.entry.constant))),
    examples: speaker.exampleMessages ? tag('example_dialogue', `Example dialogue (shows ${speaker.name}'s voice only; do not copy its length, format or content):\n${M(speaker.exampleMessages.replace(/<START>/gi, '---'))}`) : '',
    memory: cache ? '' : memoryText,
    formatting: tag('formatting', M(preset.formatting)),
    chatInstructions: tag('chat_instructions', M([preset.chatInstructions, chat.chatInstructions].filter(Boolean).join('\n'))),
    jailbreak: tag('post_history_instructions', M([preset.jailbreak, speaker.postHistoryInstructions?.replace(/\{\{original\}\}/gi, preset.jailbreak)].filter(Boolean).join('\n'))),
  };

  const order = preset.order?.length ? preset.order : DEFAULT_ORDER;
  const histIdx = order.indexOf('history');
  const pre = order.slice(0, histIdx < 0 ? order.length : histIdx);
  const post = histIdx < 0 ? [] : order.slice(histIdx + 1);

  const sections: Section[] = [];
  const push = (block: string, role: ChatMsg['role'], content: string, imageRefs?: ChatMsg['imageRefs']) => {
    if (content && content.trim()) sections.push({ block, role, content, tokens: estimateTokens(content, inp.charsPerToken) + (imageRefs?.length ?? 0) * 800, ...(imageRefs ? { imageRefs } : {}) });
  };
  if (inp.blitzReplies) push('РП: Блиц-ответ', 'system', BLITZ_PROMPT);
  if (inp.fileTools) push('Инструмент: файлы', 'system', FILE_TOOL_PROMPT);
  for (const b of pre) push(BLOCK_LABELS[b], 'system', blocks[b] ?? '');

  // History messages (pinned ones are always kept).
  const histMsgs: { m: Chat['messages'][number]; msg: ChatMsg }[] = history.map((m) => {
    const isUser = m.role === 'user';
    // Model reasoning is never sent back: it wastes context and breaks prompt caching.
    let content = applyRegex(stripThinking(textOf(m)), inp.regex, 'prompt', isUser);
    if (inp.characters.length > 1 && !isUser && m.role === 'assistant') content = `${m.name}: ${content}`;
    const atts = activeAttachments(m);
    for (const a of atts) if (a.kind === 'text') content += `\n\n[Файл «${a.name}»; id=${a.id}]\n\`\`\`\n${a.text ?? ''}\n\`\`\``;
    const imgs = atts.filter((a) => a.kind === 'image');
    if (imgs.length && !content.trim()) content = imgs.length > 1 ? `[${imgs.length} фото]` : '[фото]';
    return { m, msg: { role: m.role, content, name: m.name, ...(imgs.length ? { imageRefs: imgs } : {}) } };
  });
  if (inp.continueText !== undefined && histMsgs.length && histMsgs[histMsgs.length - 1].m.role === 'assistant') histMsgs.pop();

  const postSections: Section[] = [];
  if (cache) {
    const dyn = [M(loreStr([...lore.before_char, ...lore.after_char].filter((a) => !a.entry.constant))), memoryText].filter((x) => x.trim()).join('\n\n');
    if (dyn) postSections.push({ block: 'Динамический контекст (лор + память)', role: 'system', content: dyn, tokens: estimateTokens(dyn, inp.charsPerToken) });
  }
  for (const b of post) if (blocks[b]) postSections.push({ block: BLOCK_LABELS[b], role: 'system', content: blocks[b]!, tokens: estimateTokens(blocks[b]!, inp.charsPerToken) });
  const colorMode = colorPreference(chat.messages.slice(0, inp.upToIndex ?? chat.messages.length));
  if (colorMode) {
    const content = colorMode === 'off' ? 'USER COLOR PREFERENCE: OFF. The user explicitly disabled colored text. Use plain Markdown without color tags. This overrides all optional color examples and suggestions, including the formatting guide and earlier replies. Keep this preference until explicitly changed.' : 'USER COLOR PREFERENCE: ON. Colors are permitted, never required. Use only occasional meaningful highlights; do not repeat them every turn.';
    postSections.push({ block: 'Предпочтение цвета пользователя', role: 'system', content, tokens: estimateTokens(content, inp.charsPerToken) });
  }
  if (inp.blitzReplies) {
    const available = inp.continueText === undefined && canOfferBlitz(history);
    const content = available ? 'BLITZ STATUS: available, not mandatory. If this scene reaches a meaningful player decision, actively consider one ai-blitz menu with 1–3 actions; stop and wait. Routine dialogue or exposition should continue normally. Do not put color markup in JSON option labels; the app handles chance colors.' : 'BLITZ STATUS: unavailable for this reply. Resolve the existing choice/timeout and develop the scene normally. Do not emit an ai-blitz block or a substitute choice list. Wait for ordinary scene development before a new event.';
    postSections.push({ block: 'РП: доступность блица', role: 'system', content, tokens: estimateTokens(content, inp.charsPerToken) });
  }
  postSections.push({ block: 'Напоминание правил', role: 'system', content: RULES_REMINDER, tokens: estimateTokens(RULES_REMINDER, inp.charsPerToken) });

  const hidden = hiddenSystemPrompt(inp.allowHtml !== false, !!inp.widget);
  const fixed = sections.reduce((s, x) => s + x.tokens, 0) + postSections.reduce((s, x) => s + x.tokens, 0) + estimateTokens(hidden, inp.charsPerToken);
  let budget = Math.max(256, inp.maxContext - inp.maxResponse - fixed);
  const depthLimit = chat.contextDepth > 0 ? chat.contextDepth : Infinity;
  // Find the oldest message that still fits (newest first), then drop everything older except pinned.
  let cut = histMsgs.length;
  const pinnedCost = histMsgs.filter((h) => h.m.pinned).reduce((x, h) => x + estimateTokens(h.msg.content, inp.charsPerToken) + 4, 0);
  budget -= pinnedCost;
  let count = 0;
  for (let i = histMsgs.length - 1; i >= 0; i--) {
    const h = histMsgs[i];
    if (h.m.pinned) { cut = i; continue; }
    const t = estimateTokens(h.msg.content, inp.charsPerToken) + 4;
    if (count >= depthLimit || t > budget) break;
    budget -= t; count++; cut = i;
  }
  // Cache mode: move the cut only in fixed steps so the history prefix stays identical between turns.
  if (cache && cut > 0) {
    const step = Math.max(1, inp.trimStep ?? 10);
    cut = Math.min(histMsgs.length, Math.ceil(cut / step) * step);
  }
  const kept = histMsgs.filter((h, i) => i >= cut || h.m.pinned);
  const dropped = histMsgs.length - kept.length;

  // Author's note + at-depth lore injected N messages from the end.
  const note = chat.authorsNote || preset.authorsNote;
  const anFull = [note ? tag('authors_note', M(note)) : '', M(loreStr(lore.before_an)), M(loreStr(lore.after_an))].filter((x) => x.trim()).join('\n');
  const injections: { depth: number; content: string; label: string }[] = [];
  if (anFull.trim()) injections.push({ depth: chat.authorsNote ? chat.authorsNoteDepth : preset.authorsNoteDepth, content: anFull, label: "Author's Note" });
  for (const a of lore.at_depth) injections.push({ depth: a.entry.depth, content: tag('lorebook', M(a.entry.content)), label: `Lore@${a.entry.depth}: ${a.entry.title || a.entry.keys[0] || ''}` });

  const histOut: { label: string; msg: ChatMsg }[] = kept.map((h) => ({ label: `История (${h.m.role === 'user' ? user : h.m.name})${h.m.pinned ? ' 📌' : ''}`, msg: h.msg }));
  for (const inj of injections.sort((a, b) => b.depth - a.depth)) {
    const at = Math.max(0, histOut.length - inj.depth);
    histOut.splice(at, 0, { label: inj.label, msg: { role: 'system', content: inj.content } });
  }
  for (const h of histOut) push(h.label, h.msg.role, h.msg.content, h.msg.imageRefs);
  for (const s of postSections) sections.push(s);
  if (inp.continueText !== undefined) push('Продолжение', 'assistant', inp.continueText);

  // The formatting guide goes first (constant → keeps the cached prefix stable) and is not part of `sections`,
  // so the Context Inspector never shows it.
  const messages: ChatMsg[] = [{ role: 'system', content: hidden }, ...sections.map((s) => ({ role: s.role, content: s.content, ...(s.imageRefs ? { imageRefs: s.imageRefs } : {}) }))];
  if (inp.characters.length > 1 && inp.continueText === undefined) messages.push({ role: 'system', content: `Write the next reply as ${speaker.name} only.` });
  const overview: ContextOverview = { character: 0, system: estimateTokens(hidden, inp.charsPerToken), persona: 0, history: 0 };
  const characterBlocks = new Set([BLOCK_LABELS.charDescription, BLOCK_LABELS.charPersonality, BLOCK_LABELS.scenario, BLOCK_LABELS.characterInstructions, BLOCK_LABELS.examples]);
  if (speaker.systemPrompt?.trim()) characterBlocks.add(BLOCK_LABELS.main);
  if (speaker.postHistoryInstructions?.trim()) characterBlocks.add(BLOCK_LABELS.jailbreak);
  for (const section of sections) {
    if (section.block.startsWith('История (') || section.block === 'Продолжение') continue;
    if (section.block === BLOCK_LABELS.persona) overview.persona += section.tokens;
    else if (characterBlocks.has(section.block)) overview.character += section.tokens;
    else overview.system += section.tokens;
  }
  // The selected opening greeting belongs to the card; other turns count once in full history,
  // including turns outside the current model context window.
  for (const { m, msg } of histMsgs) {
    const tokens = estimateTokens(msg.content, inp.charsPerToken) + (msg.imageRefs?.length ?? 0) * 800;
    if (m.id === chat.messages[0]?.id && m.role === 'assistant' && !m.hidden) overview.character += tokens;
    else overview.history += tokens;
  }
  if (inp.continueText !== undefined) overview.history += estimateTokens(inp.continueText, inp.charsPerToken);
  if (inp.characters.length > 1 && inp.continueText === undefined) overview.system += estimateTokens(`Write the next reply as ${speaker.name} only.`, inp.charsPerToken);
  return { overview, messages, sections, activated, totalTokens: sections.reduce((s, x) => s + x.tokens, 0) + estimateTokens(hidden, inp.charsPerToken), droppedMessages: dropped };
}

/** Group RP: choose next speaker — the character mentioned last in the user's message, else round-robin. */
export function pickSpeaker(chat: Chat, chars: Character[]): Character {
  if (chars.length === 1) return chars[0];
  const last = [...chat.messages].reverse().find((m) => !m.excluded);
  if (last?.role === 'user') {
    const t = (last.swipes[last.swipeIndex]?.text ?? '').toLowerCase();
    let best: Character | undefined, pos = -1;
    for (const c of chars) { const i = t.lastIndexOf(c.name.toLowerCase()); if (i > pos) { pos = i; best = c; } }
    if (best) return best;
  }
  const lastAi = [...chat.messages].reverse().find((m) => m.role === 'assistant');
  const idx = chars.findIndex((c) => c.id === lastAi?.characterId);
  return chars[(idx + 1) % chars.length];
}

