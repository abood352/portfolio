export interface Part {
  kind: 'same' | 'del' | 'ins';
  text: string;
}

const tok = (s: string) => s.match(/\s+|[^\s]+/g) ?? [];

/** Word-level diff (longest common subsequence), merged into runs. Inputs are capped so it stays instant. */
export function diffWords(a: string, b: string): Part[] {
  const x = tok(a);
  const y = tok(b);
  if (x.length * y.length > 900_000) return [{ kind: 'del', text: a }, { kind: 'ins', text: b }];
  const w = y.length + 1;
  const L = new Uint16Array((x.length + 1) * w);
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--) L[i * w + j] = x[i] === y[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  const out: Part[] = [];
  const push = (kind: Part['kind'], text: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) (push('same', x[i]), i++, j++);
    else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) push('del', x[i++]);
    else push('ins', y[j++]);
  }
  while (i < x.length) push('del', x[i++]);
  while (j < y.length) push('ins', y[j++]);
  return out;
}
