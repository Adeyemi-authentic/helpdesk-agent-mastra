import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { GATE_THRESHOLD, search } from '../rag/retrieval';

export const searchHelpdeskTool = createTool({
  id: 'search-helpdesk-docs',
  description:
    'Searches the company IT helpdesk knowledge base (VPN, passwords, printers, email, software, laptops). ' +
    'Returns numbered passages with their source file. If `confident` is false, the docs do not cover the question.',
  inputSchema: z.object({
    query: z.string().describe('A standalone search query. Resolve follow-ups like "what if that fails?" using the conversation.'),
  }),
  outputSchema: z.object({
    confident: z.boolean(),
    topScore: z.number(),
    passages: z.array(z.object({ n: z.number(), source: z.string(), text: z.string(), score: z.number() })),
  }),
  execute: async ({ query }) => {
    const { passages, topScore } = await search(query);
    // Confidence gate: below threshold, hand the model nothing to answer from.
    if (topScore < GATE_THRESHOLD) return { confident: false, topScore, passages: [] };
    return {
      confident: true,
      topScore,
      passages: passages.map(({ n, source, text, score }) => ({ n, source, text, score })),
    };
  },
});
