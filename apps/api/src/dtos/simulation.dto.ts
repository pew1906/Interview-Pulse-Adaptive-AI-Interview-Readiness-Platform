import { z } from '@hono/zod-openapi';

export const SimulationIdSchema = z.object({
  id: z
    .string()
    .min(1)
    .openapi({
      param: {
        name: 'id',
        in: 'path',
      },
      example: '1',
    }),
});

export const CreateSimulationSchema = z.object({
  name: z.string().min(2).openapi({ example: 'Jane Doe' }),
  email: z.string().email().openapi({ example: 'jane@company.com' }),
  role: z.string().min(2).openapi({ example: 'Backend Developer' }),
  experienceLevel: z.enum(['junior', 'mid', 'senior', 'lead']).openapi({ example: 'mid' }),
  difficulty: z.enum(['easy', 'medium', 'hard']).openapi({ example: 'medium' }),
  interviewType: z.enum(['technical', 'hr', 'mixed']).openapi({ example: 'technical' }),
  numberOfQuestions: z.number().int().min(1).max(50).default(10).openapi({ example: 10 }),
});

export type CreateSimulationDto = z.infer<typeof CreateSimulationSchema>;

export const SimulationSchema = z
  .object({
    id: z.number().openapi({ example: 1 }),
    sessionId: z.string().openapi({ example: 'sess_abc123xyz' }),
    name: z.string().openapi({ example: 'Jane Doe' }),
    email: z.string().openapi({ example: 'jane@company.com' }),
    role: z.string().openapi({ example: 'Backend Developer' }),
    experienceLevel: z.string().openapi({ example: 'mid' }),
    difficulty: z.string().openapi({ example: 'medium' }),
    interviewType: z.string().openapi({ example: 'technical' }),
    numberOfQuestions: z.number().openapi({ example: 10 }),
    startTime: z.date().openapi({ example: new Date().toISOString() }),
  })
  .openapi('Simulation');

export const SimulationListSchema = z.array(SimulationSchema);
