import type { Localized } from '@pf/core/react/i18n';

export type Tone = 'formal' | 'friendly' | 'persuasive' | 'simple';
export type Length = 'short' | 'medium' | 'long';
export type Dialect = 'msa' | 'saudi' | 'shami';
export type Plan = 'free' | 'pro';

export const TONES: Tone[] = ['formal', 'friendly', 'persuasive', 'simple'];
export const LENGTHS: Length[] = ['short', 'medium', 'long'];
export const DIALECTS: Dialect[] = ['msa', 'saudi', 'shami'];

export interface GenSettings {
  tone: Tone;
  length: Length;
  dialect: Dialect;
}
export const DEFAULT_GEN: GenSettings = { tone: 'friendly', length: 'medium', dialect: 'msa' };

/** limits the mock enforces (and the UI shows) */
export const LIMITS = {
  /** characters in one prompt */
  promptMax: 4000,
  /** messages a visitor without an account may send, ever */
  guest: 3,
  /** messages per Riyadh day */
  free: 20,
  pro: 500,
  titleMax: 80,
  docMax: 60_000,
} as const;

export interface User {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  plan: Plan;
  createdAt: string;
}

export type MessageStatus = 'pending' | 'streaming' | 'done' | 'stopped' | 'error' | 'refused';
export type Feedback = { value: 'up' | 'down'; reason?: string };

export interface Message {
  id: string;
  conversationId: string;
  /** the message this one answers / follows; siblings share a parent (regenerate and edit create siblings) */
  parentId: string | null;
  role: 'user' | 'assistant';
  /** text so far; while status is `pending`/`streaming` it is empty, the text arrives through /chat/stream */
  content: string;
  status: MessageStatus;
  createdAt: string;
  /** 0 for the first answer, +1 for every regenerate */
  variant: number;
  settings: GenSettings;
  feedback: Feedback | null;
  tokens: number;
  templateId?: string;
  /** ids of all messages with the same parent and role, oldest first (for the « 2 / 3 » switcher) */
  siblings: string[];
}

export interface Conversation {
  id: string;
  title: string;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  preview: string;
}
export interface ConversationDetail extends Conversation {
  /** the active branch, root first */
  messages: Message[];
  activeLeafId: string | null;
}

export type ChatAction = 'shorten' | 'expand' | 'formalize' | 'casual' | 'rephrase' | 'translate' | 'fix' | 'tashkeel' | 'continue';
export const CHAT_ACTIONS: ChatAction[] = ['shorten', 'expand', 'formalize', 'casual', 'rephrase', 'translate', 'fix', 'tashkeel', 'continue'];
export interface ActionResult {
  action: ChatAction;
  text: string;
  /** how many corrections `fix`/`tashkeel` made (0 for the others) */
  changes: number;
  tokens: number;
}

/** What POST /chat/send, /messages/:id/regenerate, /messages/:id/edit and /templates/:id/run return. */
export interface StreamHandle {
  conversationId: string;
  /** the visitor's message (new, or the edited copy) */
  userMessage: Message;
  /** the answer to stream: status `pending`, content empty */
  message: Message;
  /** set when the prompt was refused: the answer is already complete (status `refused`) and needs no stream */
  refused?: boolean;
  usage: UsageBrief;
}

export interface StreamChunks {
  messageId: string;
  /** index of the first chunk in `chunks` within the whole answer */
  from: number;
  chunks: string[];
  total: number;
  /** set when the connection "dropped" after `chunks`; call again with `from` = from + chunks.length to resume */
  interrupted?: boolean;
  /** suggested pause between chunks, ms */
  paceMs: number;
}

export type FieldType = 'text' | 'textarea' | 'select' | 'number';
export interface TemplateField {
  key: string;
  type: FieldType;
  label: Localized;
  placeholder?: Localized;
  required?: boolean;
  options?: { value: string; label: Localized }[];
  max?: number;
  default?: string;
}
export type TemplateCategory = 'email' | 'marketing' | 'academic' | 'code' | 'summary' | 'bio' | 'letter';
export const TEMPLATE_CATEGORIES: TemplateCategory[] = ['email', 'marketing', 'academic', 'code', 'summary', 'bio', 'letter'];
export interface Template {
  id: string;
  category: TemplateCategory;
  icon: string;
  name: Localized;
  description: Localized;
  fields: TemplateField[];
}

export interface Doc {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  words: number;
  versions: number;
}
export interface DocVersion {
  id: string;
  docId: string;
  createdAt: string;
  label: string;
  source: 'autosave' | 'manual' | 'ai' | 'restore';
  words: number;
  content: string;
}
export interface DocAiResult {
  action: ChatAction;
  start: number;
  end: number;
  original: string;
  replacement: string;
  changes: number;
  /** the document after the replacement was applied (a version labelled `ai` was saved) */
  doc: Doc;
  usage: UsageBrief;
}
export interface DocExport {
  filename: string;
  mime: string;
  content: string;
}

export interface UserSettings {
  language: 'ar' | 'en';
  theme: 'light' | 'dark' | 'system';
  tone: Tone;
  length: Length;
  dialect: Dialect;
}

export interface UsageBrief {
  plan: Plan | 'guest';
  limit: number;
  used: number;
  remaining: number;
  /** ISO instant when the daily counter resets (next Riyadh midnight); absent for guests, whose limit never resets */
  resetAt?: string;
}
export interface Usage extends UsageBrief {
  days: { date: string; count: number }[];
  tokens: number;
  byKind: Record<string, number>;
  conversations: number;
  documents: number;
}

export interface GuestStatus {
  limit: number;
  used: number;
  remaining: number;
}

export interface Paged<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  pages: number;
}
