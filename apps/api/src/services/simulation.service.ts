import { simulations } from '@src/db/schema';
import { HTTPException } from 'hono/http-exception';
import { CreateSimulationDto } from '@src/dtos/simulation.dto';
import { DB } from '@src/types';
import { eq } from "drizzle-orm";

function generateSessionId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const randomPart = Array.from({ length: 16 }, () =>
    chars[Math.floor(Math.random() * chars.length)]
  ).join('');
  return `sess_${Date.now()}_${randomPart}`;
}

export const getAllSimulations = (db: DB) => {
  return db.query.simulations.findMany();
};

export const getSimulationById = async (db: DB, id: number) => {
  const entity = await db.query.simulations.findFirst({
    where: eq(simulations.id, id),
  });
  if (!entity) {
    throw new HTTPException(400, { message: `Simulation with id ${id} not found.` });
  }
  return entity;
};

export const createSimulation = async (db: DB, dto: CreateSimulationDto) => {
  const sessionId = generateSessionId();
  const startTime = new Date();

  const results = await db
    .insert(simulations)
    .values({
      sessionId,
      startTime,
      name: dto.name,
      email: dto.email,
      role: dto.role,
      experienceLevel: dto.experienceLevel,
      difficulty: dto.difficulty,
      interviewType: dto.interviewType,
      numberOfQuestions: dto.numberOfQuestions ?? 10,
    })
    .returning();

  if (results.length === 0) {
    throw new HTTPException(400, { message: 'Failed to create simulation.' });
  }

  const [newEntity] = results;
  return newEntity;
};
