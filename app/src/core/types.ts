// Domain model of AI RP Studio. Everything is plain JSON so it can be stored locally and synced.

export type ID = string;

export interface Character {
  id: ID;
  name: string;
  avatar?: string; // data URI or remote URL
  background?: string; // chat background (card V3 asset type "background"), data URI or URL
  music?: MusicTrack[]; // background music from the card (V3 / RisuAI audio assets): data URI or URL
  shortDescription: string; // tagline
  description: string; // full bio / description (Card V2 `description`)
  personality: string;
  scenario: string;
  firstMessage: string;
  alternateGreetings: string[];
  exampleMessages: string; // mes_example
  speakingStyle: string;
  systemPrompt: string; // character-specific instructions (V2 system_prompt)
  postHistoryInstructions: string; // V2 post_history_instructions
  authorNotes: string;
  creatorNotes: string;
  creator: string;
  characterVersion: string;
  tags: string[];
  folder?: string;
  favorite: boolean;
  lorebook?: Lorebook; // embedded character_book
  temperature?: number; // per-character override
  extensions: Record<string, unknown>;
  source?: string; // e.g. chub:fullPath
  createdAt: number;
  updatedAt: number;
}

export interface Persona {
  id: ID;
  name: string;
  avatar?: string;
  description: string;
  appearance: string;
  personality: string;
  biography: string;
  age: string;
  speakingStyle: string;
  extra: string;
  isDefault?: boolean;
}

export type LoreLogic = 'AND_ANY' | 'NOT_ANY' | 'AND_ALL' | 'NOT_ALL';
export type LorePosition = 'before_char' | 'after_char' | 'before_an' | 'after_an' | 'at_depth';

export interface LoreEntry {
  id: ID;
  title: string;
  content: string;
  keys: string[]; // primary; entries of form /pattern/flags are regex
  secondaryKeys: string[];
  selectiveLogic: LoreLogic;
  selective: boolean;
  constant: boolean;
  enabled: boolean;
  caseSensitive: boolean;
  matchWholeWords: boolean;
  priority: number; // insertion order: higher = closer to the end (more weight)
  scanDepth?: number; // per entry override
  probability: number; // 0..100
  position: LorePosition;
  depth: number;
}

export interface Lorebook {
  cover?: string;
  id: ID;
  name: string;
  description: string;
  enabled: boolean;
  global: boolean; // applies to every chat
  scanDepth: number;
  tokenBudget: number;
  recursive: boolean;
  entries: LoreEntry[];
  source?: string;
}

export interface PromptPreset {
  id: ID;
  name: string;
  main: string;
  jailbreak: string; // post-history instructions
  characterInstructions: string;
  authorsNote: string;
  authorsNoteDepth: number;
  chatInstructions: string;
  formatting: string;
  order: PromptBlock[];
}

export type PromptBlock =
  | 'main' | 'persona' | 'charDescription' | 'charPersonality' | 'scenario'
  | 'characterInstructions' | 'worldInfoBefore' | 'examples' | 'worldInfoAfter'
  | 'memory' | 'formatting' | 'chatInstructions' | 'history' | 'jailbreak';

export type ProviderKind =
  | 'openai' | 'openrouter' | 'anthropic' | 'gemini' | 'deepseek' | 'mistral'
  | 'groq' | 'together' | 'siliconflow' | 'opencode-go' | 'opencode-zen' | 'custom';

export type ApiFormat = 'openai' | 'anthropic' | 'gemini';

export interface SamplingParams {
  temperature: number;
  topP: number;
  topK: number;
  maxTokens: number;
  frequencyPenalty: number;
  presencePenalty: number;
  repetitionPenalty: number;
  stop: string[];
}

export type ReasoningLevel = 'auto' | 'off' | 'min' | 'low' | 'medium' | 'high';

export interface ProviderConfig {
  id: ID;
  name: string;
  kind: ProviderKind;
  format: ApiFormat;
  baseUrl: string;
  model: string;
  models: string[];
  maxContext: number;
  stream: boolean;
  params: SamplingParams;
  extraBody: string; // JSON merged into request body
  extraHeaders: string; // JSON
  summaryStrength?: 1 | 2 | 3 | 4; // 1 = light (detailed summary) … 4 = maximum (very short)
  summaryModel?: string; // model used to compress history (summaries); empty = the chat's model
  translateModel?: string; // model used for AI translation; empty = the chat's/provider model
  // API key lives in secure storage under `key:<id>`
}

export interface Swipe {
  blitzDeadline?: number;
  attachments?: Attachment[];
  text: string;
  model?: string;
  tokens?: number; // completion tokens reported by the API
  original?: string; // text before the user translated it (the 'Перевести' button)
  createdAt: number;
}

export interface Attachment {
  id: ID;
  kind: 'image' | 'text';
  name: string;
  mime: string;
  size: number;
  uri?: string; // image: downscaled JPEG in the app's document folder
  thumb?: string; // image: small data URI for the chat view
  width?: number;
  height?: number;
  text?: string; // text file content
}

export interface Message {
  id: ID;
  role: 'user' | 'assistant' | 'system';
  name: string;
  characterId?: ID;
  swipes: Swipe[];
  swipeIndex: number;
  pinned: boolean;
  excluded: boolean; // hidden from context
  hidden?: boolean; // sent by card HTML (sendToAI): in context, not shown in the chat
  attachments?: Attachment[]; // user messages: photos / text files
  createdAt: number;
}

export interface MusicTrack { id: ID; name: string; uri: string } // file:// in the app folder, or http(s) URL
export interface ChatMusic { tracks: MusicTrack[]; volume: number; shuffle: boolean; autoplay: boolean }

export interface ChatTokenTotals {
  requests: number;
  reportedRequests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  reasoningTokens: number;
  reasoningReported: boolean;
  cachedTokens: number;
}

export interface Chat {
  id: ID;
  title: string;
  tokenUsage?: Record<string, ChatTokenTotals>;
  characterIds: ID[]; // >1 = group chat
  personaId?: ID;
  providerId?: ID;
  model?: string;
  reasoning?: ReasoningLevel; // per-chat thinking level; undefined = provider default
  presetId?: ID;
  lorebookIds: ID[]; // chat-local lorebooks
  disabledLorebookIds: ID[];
  messages: Message[];
  branchOf?: { chatId: ID; messageId: ID };
  sessionId: string; // persistent per-dialog id (x-opencode-session)
  authorsNote: string;
  authorsNoteDepth: number;
  chatInstructions: string;
  summary: string; // long-term memory
  memory: string; // manual memory notes
  contextDepth: number; // max history messages (0 = unlimited)
  background?: string; // chat background image / GIF (overrides the character's)
  backgroundDim?: number; // 0..0.9 darkening over the background
  music?: ChatMusic; // ambient / background playlist
  cardMusicOff?: boolean; // don't use the character card's music
  params?: Partial<SamplingParams>;
  createdAt: number;
  updatedAt: number;
}

export interface RegexScript {
  id: ID;
  name: string;
  pattern: string;
  flags: string;
  replace: string;
  enabled: boolean;
  applyTo: { user: boolean; ai: boolean; display: boolean; prompt: boolean };
}

export interface UsageRecord {
  chatId?: ID;
  totalTokens?: number;
  reasoningTokens?: number;
  usageReported?: boolean;
  at: number;
  providerId: ID;
  model: string;
  promptTokens: number;
  completionTokens: number;
  cachedTokens?: number;
  ok: boolean;
  error?: string;
  ms: number; // whole request, until the last token
  firstMs?: number; // until the first visible word (streaming)
}

export interface AppSettings {
  fileTools?: boolean;
  blitzReplies?: boolean;
  theme: 'dark' | 'light';
  fontScale: number;
  bubbleStyle: 'bubbles' | 'flat';
  showAvatars: boolean;
  allowHtml: boolean;
  userName: string;
  activeProviderId?: ID;
  activePresetId?: ID;
  activePersonaId?: ID;
  charsPerToken: number;
  summarizeEvery: number; // messages, 0 = off
  autoTrim: boolean;
  chubNsfw: boolean;
  catalogSource?: 'all' | 'chub' | 'janitor'; // selected catalog source (default "all")
  opencodeUsageUrl: string;
  promptCache: boolean;
  regexSeeded?: boolean;
  autoTranslate: boolean; // Google Translate of imported cards / catalog / messages into the phone language
  aiTranslate: boolean; // AI translation via the active/provider translation model (mutually exclusive with autoTranslate)
  showThinking: boolean; // show model reasoning (<think>) collapsed in chat
  confirmDelete: boolean; // ask before deleting characters / chats
  noDashes: boolean; // remove — / – used as punctuation from AI replies
  askHtmlAi: boolean; // warn before card HTML sends a hidden request to the AI
  allowScripts: boolean; // run author HTML/CSS/JS (menus, panels) in a sandboxed frame
  showMsgTime: boolean; // time under each chat message
  showMsgTokens: boolean; // token count under each chat message
  blurNsfw: boolean; // blur 18+ covers in the Chub catalog
  upscaleImages: boolean; // sharpen/upscale low-res avatars and covers on the fly
  regexOffV1?: boolean; // one-time: built-in regex scripts switched off
}

