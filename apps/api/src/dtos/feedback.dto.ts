import { z } from '@hono/zod-openapi';

export const GenerateFeedbackSchema = z.object({
  answer: z
    .string()
    .min(3)
    .openapi({
      example: 'Message',
    }),
  question: z
    .string()
    .min(3)
    .openapi({
      example: 'Message',
    }),
  simulationId: z.string().openapi({
    example: '1',
  }),
  responseTimeSec: z.number().int().min(0).optional().openapi({
    example: 45,
    description: 'How many seconds the candidate took to answer. Used for timing bonus/penalty.',
  }),
});
