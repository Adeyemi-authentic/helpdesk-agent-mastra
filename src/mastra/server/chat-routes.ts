import { registerApiRoute } from '@mastra/core/server';
import { CHAT_HTML } from './chat-page';

const MAX_CHARS = 500;

// The page is always at /try. It also takes / in production; under `mastra dev`, / stays Mastra Studio.
const pagePaths = process.env.MASTRA_DEV === 'true' ? ['/try'] : ['/', '/try'];

export const chatRoutes = [
  ...pagePaths.map((path) =>
    registerApiRoute(path, { method: 'GET', handler: async (c) => c.html(CHAT_HTML) }),
  ),
  registerApiRoute('/chat', {
    method: 'POST',
    handler: async (c) => {
      const body = await c.req.json().catch(() => ({}));
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const threadId = typeof body.threadId === 'string' ? body.threadId.slice(0, 64) : '';
      if (!message || !threadId) return c.json({ error: 'message and threadId are required' }, 400);
      if (message.length > MAX_CHARS) return c.json({ error: `Keep questions under ${MAX_CHARS} characters.` }, 400);

      const agent = c.get('mastra').getAgent('helpdeskAgent');
      try {
        const result = await agent.generate(message, {
          memory: { thread: threadId, resource: `web-${threadId}` },
        });
        return c.json({ text: result.text });
      } catch (err) {
        console.error('chat error', err);
        return c.json({ error: 'The agent hit an error. Please try again.' }, 500);
      }
    },
  }),
];
