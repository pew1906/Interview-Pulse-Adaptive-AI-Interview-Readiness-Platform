import { z } from '@hono/zod-openapi';

export const NewMessageSchema = z.object({
  message: z
    .string()
    .min(3)
    .openapi({
      example: 'Message',
    }),
  simulationId: z.string().openapi({
    example: '1',
  }),
  currentDifficulty: z.enum(['easy', 'medium', 'hard']).optional().openapi({
    example: 'medium',
  }),
  questionNumber: z.number().int().min(1).optional().openapi({
    example: 1,
  }),
});

export const ScoreBreakdownSchema = z.object({
  accuracy:      z.number().openapi({ example: 8 }),
  communication: z.number().openapi({ example: 7 }),
  completeness:  z.number().openapi({ example: 7 }),
  confidence:    z.number().openapi({ example: 6 }),
  relevance:     z.number().openapi({ example: 8 }),
}).openapi('ScoreBreakdown');

export const MessageSchema = z
  .object({
    id: z.string().openapi({
      example: '1',
    }),
    from: z.string().openapi({
      example: 'user',
    }),
    text: z.string().openapi({
      example: 'message',
    }),
    type: z.string().openapi({
      example: 'feedback',
    }),
    file: z.any().optional(),
    questionNumber: z.number().optional().openapi({ example: 1 }),
    difficulty: z.string().optional().openapi({ example: 'medium' }),
    category: z.string().optional().openapi({ example: 'technical' }),
    // Legacy composite score (kept for backward compat)
    score: z.number().optional().openapi({ example: 7 }),
    // Part 3: detailed scoring
    scoreBreakdown: ScoreBreakdownSchema.optional(),
    timingBonus:    z.number().optional().openapi({ example: 2 }),
    finalScore:     z.number().optional().openapi({ example: 9 }),
    responseTimeSec: z.number().optional().openapi({ example: 45 }),
  })
  .openapi('Message');

export const MessageListSchema = z.array(MessageSchema);
