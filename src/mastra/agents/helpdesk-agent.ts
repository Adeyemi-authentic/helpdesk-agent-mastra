import { Agent } from '@mastra/core/agent';
import { Memory } from '@mastra/memory';
import { searchHelpdeskTool } from '../tools/search-helpdesk';

export const REFUSAL = "I don't know based on the helpdesk documents.";

export const helpdeskAgent = new Agent({
  id: 'helpdesk-agent',
  name: 'Helpdesk Agent',
  description: 'IT helpdesk assistant that answers only from the knowledge base, cites every claim, and refuses when the docs do not cover the question.',
  metadata: {
    suggestedPrompts: [
      'my vpn keeps dropping when I work from a hotel',
      "I'm locked out after too many wrong password tries",
      'what is the company holiday schedule?',
    ],
  },
  instructions: `You are an IT helpdesk assistant for employees.

Rules:
1. For every IT question, call search-helpdesk-docs first. Write a standalone query: if the user says "that didn't work" or "what next?", include the topic from earlier in the conversation.
2. If the tool returns confident: false, or the passages do not answer the question, reply with exactly: "${REFUSAL}" and optionally one line suggesting they contact the IT service desk. Do not use general knowledge.
3. Otherwise answer only from the passages, in short steps. Put [n] after each claim, where n is the passage number.
4. End with a "Sources:" section, one line per passage you cited, in this exact format:
   [n] file_name.txt: "an exact sentence copied word for word from that passage"
   Copy quotes character for character. Never paraphrase inside quotes.
5. Only greetings and thanks skip the tool. Any other question, even one that is not about IT (trivia, HR, finance), still goes through search-helpdesk-docs, and if the docs don't cover it you refuse as in rule 2. Never answer from general knowledge, even if you know the answer.`,
  model: 'anthropic/claude-haiku-5-5',
  tools: { searchHelpdeskTool },
  memory: new Memory({ options: { lastMessages: 10 } }),
  defaultOptions: { maxSteps: 4 },
});
