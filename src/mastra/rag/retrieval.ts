// Hybrid retrieval: BM25 + dense (Voyage) fused with Reciprocal Rank Fusion,
// then a Voyage cross-encoder rerank. The rerank score drives the confidence gate.
import { CHUNKS, DOCS, type Chunk } from './corpus.generated';

const RRF_K = 60;
export const GATE_THRESHOLD = 0.55; // same threshold as the Python original

export type Passage = { n: number; id: string; source: string; text: string; score: number };

// ---- BM25 -------------------------------------------------------------------
const tokenize = (t: string) => t.toLowerCase().match(/[a-z0-9]+/g) ?? [];
const docTokens = CHUNKS.map((c) => tokenize(c.text));
const avgLen = docTokens.reduce((s, d) => s + d.length, 0) / docTokens.length;
const df = new Map<string, number>();
for (const toks of docTokens) for (const t of new Set(toks)) df.set(t, (df.get(t) ?? 0) + 1);

function bm25Rank(query: string, k1 = 1.5, b = 0.75): number[] {
  const q = tokenize(query);
  const N = CHUNKS.length;
  const scores = docTokens.map((toks) => {
    let s = 0;
    for (const term of q) {
      const n = df.get(term);
      if (!n) continue;
      const tf = toks.filter((t) => t === term).length;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * toks.length) / avgLen)));
    }
    return s;
  });
  return scores.map((s, i) => [s, i] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
}

// ---- Dense ------------------------------------------------------------------
async function voyage(path: string, body: unknown): Promise<any> {
  const key = process.env.VOYAGE_API_KEY;
  if (!key) throw new Error('VOYAGE_API_KEY is not set');
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`https://api.voyageai.com/v1/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
    if (res.ok) return res.json();
    if (res.status !== 429 && res.status < 500) throw new Error(`Voyage ${path} ${res.status}: ${await res.text()}`);
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
  throw new Error(`Voyage ${path} failed after retries`);
}

const cosine = (a: number[], b: number[]) => {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
};

async function denseRank(query: string): Promise<number[]> {
  const body = await voyage('embeddings', { input: [query], model: 'voyage-3.5-lite', input_type: 'query' });
  const q: number[] = body.data[0].embedding;
  return CHUNKS.map((c, i) => [cosine(q, c.embedding), i] as const).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
}

// ---- Search -----------------------------------------------------------------
export async function search(query: string, topN = 10, k = 5): Promise<{ passages: Passage[]; topScore: number }> {
  const [dense, sparse] = await Promise.all([denseRank(query), Promise.resolve(bm25Rank(query))]);
  const fused = new Map<number, number>();
  for (const ranking of [dense, sparse])
    ranking.forEach((idx, rank) => fused.set(idx, (fused.get(idx) ?? 0) + 1 / (RRF_K + rank + 1)));
  const candidates: Chunk[] = [...fused.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN).map(([i]) => CHUNKS[i]);

  const rr = await voyage('rerank', { query, documents: candidates.map((c) => c.text), model: 'rerank-2-lite', top_k: k });
  const passages: Passage[] = rr.data.map((r: { index: number; relevance_score: number }, j: number) => {
    const c = candidates[r.index];
    return { n: j + 1, id: c.id, source: c.source, text: c.text, score: Number(r.relevance_score.toFixed(3)) };
  });
  return { passages, topScore: passages[0]?.score ?? 0 };
}

// ---- Citation check (used by the eval scorer) -------------------------------
const norm = (t: string) => t.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** Every `[n] file.txt: "quote"` line must quote text that really appears in that file. */
export function verifyCitations(answer: string): { total: number; verified: number; failures: string[] } {
  const re = /\[\d+\]\s*([\w-]+\.txt)\s*:\s*"([^"]+)"/g;
  let total = 0, verified = 0;
  const failures: string[] = [];
  for (const m of answer.matchAll(re)) {
    total++;
    const doc = DOCS[m[1]];
    const quote = norm(m[2]).replace(/\.\.\.|…/g, ' ').split(' ').filter(Boolean).join(' ');
    if (doc && norm(doc).includes(quote)) verified++;
    else failures.push(`${m[1]}: "${m[2].slice(0, 60)}"`);
  }
  return { total, verified, failures };
}
