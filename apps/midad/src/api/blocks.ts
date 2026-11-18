/**
 * A small markdown-ish parser for chat answers and documents. It understands what the generator
 * writes: headings, paragraphs, bullet and numbered lists, fenced code, tables, quotes, rules,
 * and **bold** / *italic* / `code` inline. Pure and safe: output is data, never HTML.
 */
export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'quote'; text: string }
  | { type: 'hr' };

export type Inline = { type: 'text' | 'bold' | 'italic' | 'code'; text: string };

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());
const isSep = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);

export function parseBlocks(md: string): Block[] {
  const out: Block[] = [];
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  const para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ type: 'p', text: para.join(' ') });
    para.length = 0;
  };
  while (i < lines.length) {
    const line = lines[i];
    const fence = line.match(/^```\s*([\w+-]*)\s*$/);
    if (fence) {
      flush();
      const code: string[] = [];
      i++;
      // an unterminated fence (a stream still in flight) takes everything that has arrived
      while (i < lines.length && !/^```\s*$/.test(lines[i])) code.push(lines[i++]);
      i++;
      out.push({ type: 'code', lang: fence[1], code: code.join('\n') });
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      flush();
      out.push({ type: 'heading', level: h[1].length as 1 | 2 | 3, text: h[2].trim() });
      i++;
      continue;
    }
    if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
      flush();
      out.push({ type: 'hr' });
      i++;
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && isSep(lines[i + 1])) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      out.push({ type: 'table', head, rows });
      continue;
    }
    if (/^\s*[-*•]\s+/.test(line)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, ''));
      out.push({ type: 'ul', items });
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      flush();
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ''));
      out.push({ type: 'ol', items });
      continue;
    }
    if (/^>\s?/.test(line)) {
      flush();
      const q: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ''));
      out.push({ type: 'quote', text: q.join(' ') });
      continue;
    }
    if (!line.trim()) flush();
    else para.push(line.trim());
    i++;
  }
  flush();
  return out;
}

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ type: 'text', text: text.slice(last, at) });
    const tok = m[0];
    if (tok.startsWith('**')) out.push({ type: 'bold', text: tok.slice(2, -2) });
    else if (tok.startsWith('`')) out.push({ type: 'code', text: tok.slice(1, -1) });
    else out.push({ type: 'italic', text: tok.slice(1, -1) });
    last = at + tok.length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}

/** blocks → markdown (the inverse of parseBlocks, for transforms that edit the block list) */
export function toMarkdown(blocks: Block[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case 'heading':
          return `${'#'.repeat(b.level)} ${b.text}`;
        case 'p':
          return b.text;
        case 'quote':
          return `> ${b.text}`;
        case 'ul':
          return b.items.map((x) => `- ${x}`).join('\n');
        case 'ol':
          return b.items.map((x, n) => `${n + 1}. ${x}`).join('\n');
        case 'code':
          return '```' + b.lang + '\n' + b.code + '\n```';
        case 'table':
          return [`| ${b.head.join(' | ')} |`, `| ${b.head.map(() => '---').join(' | ')} |`, ...b.rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
        case 'hr':
          return '---';
      }
    })
    .join('\n\n');
}

/** markdown → plain text (copy to clipboard, .txt export, token counting of the visible text) */
export function toPlain(md: string): string {
  const inline = (s: string) => parseInline(s).map((p) => p.text).join('');
  return parseBlocks(md)
    .map((b) => {
      switch (b.type) {
        case 'heading':
        case 'p':
        case 'quote':
          return inline(b.text);
        case 'ul':
          return b.items.map((x) => `• ${inline(x)}`).join('\n');
        case 'ol':
          return b.items.map((x, n) => `${n + 1}. ${inline(x)}`).join('\n');
        case 'code':
          return b.code;
        case 'table':
          return [b.head, ...b.rows].map((r) => r.map(inline).join('\t')).join('\n');
        case 'hr':
          return '';
      }
    })
    .filter((x) => x !== '')
    .join('\n\n');
}
