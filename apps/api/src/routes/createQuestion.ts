import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { MessageSchema, NewMessageSchema } from '@src/dtos/message.dto';
import { getSimulationById } from '@src/services/simulation.service';
import { generateQuestion, pickCategory } from '@src/services/llm.service';

import { App } from "@src/types";

const app = new OpenAPIHono<App>();

const route = createRoute({
  tags: ['simulation'],
  method: 'post',
  path: '/',
  request: {
    body: {
      content: {
        'application/json': {
          schema: NewMessageSchema,
        },
      },
    },
  },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: MessageSchema,
        },
      },
      description: 'Retrieve a new question',
    },
  },
  public: true,
});

app.openapi(route, async (c) => {
  const db = c.get('db');
  const { message, simulationId, currentDifficulty, questionNumber } = c.req.valid('json');
  const rta = await getSimulationById(db, +simulationId);

  const qNumber = questionNumber ?? 1;
  const difficulty = (currentDifficulty ?? rta.difficulty) as 'easy' | 'medium' | 'hard';

  const { text: responseText, category } = await generateQuestion({
    sessionId: simulationId,
    role: rta.role,
    message,
    cloudflareAccountId: c.env.CLOUDFLARE_ACCOUNT_ID,
    cloudflareApiToken: c.env.CLOUDFLARE_API_TOKEN,
    difficulty,
    questionNumber: qNumber,
  }, c.env.DB);

  return c.json({
    id: `${Date.now()}`,
    from: 'bot',
    text: responseText,
    type: 'response',
    questionNumber: qNumber,
    difficulty,
    category,
  });
});

export default app;
