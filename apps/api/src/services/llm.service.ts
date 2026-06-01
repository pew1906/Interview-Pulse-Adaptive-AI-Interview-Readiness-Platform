import { ChatCloudflareWorkersAI } from "@langchain/cloudflare";
import { CloudflareD1MessageHistory } from "@langchain/cloudflare";
import { BufferMemory } from "langchain/memory";
import {
  ChatPromptTemplate,
  MessagesPlaceholder,
} from "@langchain/core/prompts";
import { RunnableSequence } from "@langchain/core/runnables";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { RunnablePassthrough } from "langchain/runnables";

type Difficulty = 'easy' | 'medium' | 'hard';

const CATEGORIES = ['technical', 'behavioral', 'problem-solving', 'system-design', 'situational'];

export function pickCategory(questionNumber: number): string {
  return CATEGORIES[(questionNumber - 1) % CATEGORIES.length];
}

type GenerateQuestionParams = {
  sessionId: string;
  role: string;
  message: string;
  cloudflareAccountId: string;
  cloudflareApiToken: string;
  difficulty?: Difficulty;
  questionNumber?: number;
};

export const generateQuestion = async (params: GenerateQuestionParams, db: D1Database) => {
  const { role, message, sessionId } = params;
  const difficulty = params.difficulty ?? 'medium';
  const questionNumber = params.questionNumber ?? 1;
  const category = pickCategory(questionNumber);

  const difficultyGuide: Record<Difficulty, string> = {
    easy: 'Ask a straightforward, introductory-level question appropriate for a junior candidate.',
    medium: 'Ask a moderately challenging question appropriate for a mid-level candidate.',
    hard: 'Ask a complex, in-depth question appropriate for a senior or lead-level candidate.',
  };

  const memory = new BufferMemory({
    returnMessages: true,
    chatHistory: new CloudflareD1MessageHistory({
      tableName: "conversations",
      sessionId,
      database: db,
    }),
  });

  const model = new ChatCloudflareWorkersAI({
    model: "@cf/meta/llama-2-7b-chat-fp16",
    cloudflareAccountId: params.cloudflareAccountId,
    cloudflareApiToken: params.cloudflareApiToken
    // baseUrl: `https://gateway.ai.cloudflare.com/v1/{YOUR_ACCOUNT_ID}/{GATEWAY_NAME}/workers-ai/`,
  });
  const prompt = ChatPromptTemplate.fromMessages([
    ["system",  `Act as the interviewer asking me the interview questions for the ${role} position. I want you to answer only as the interviewer. Answer in English only. Ask me the questions one at a time and wait for my answers. Do not write explanations, be concrete and direct, and generate the question directly as an answer. Create the response in a paragraph of 200 characters or less. This is question #${questionNumber} and it should be a ${category} question. ${difficultyGuide[difficulty]}`],
    new MessagesPlaceholder("history"),
    ["human", "{input}"],
  ]);

  const chain = RunnableSequence.from([
    {
      input: (initialInput) => initialInput.input,
      memory: () => memory.loadMemoryVariables({}),
    },
    {
      input: (previousOutput) => previousOutput.input,
      history: (previousOutput) => previousOutput.memory.history,
    },
    prompt,
    model,
    new StringOutputParser(),
  ]);
  const chainInput = {
    input: message
  }

  const response = await chain.invoke(chainInput);
  await memory.saveContext(chainInput, {
    output: response,
  });
  return { text: response, category };
}

type GenerateFeedbackParams = {
  role: string;
  question: string;
  answer: string;
  responseTimeSec?: number;
  difficulty?: string;
  cloudflareAccountId: string;
  cloudflareApiToken: string;
};

export const generateFeedback = async (params: GenerateFeedbackParams) => {
  const { role, question, answer } = params;
  const model = new ChatCloudflareWorkersAI({
    model: "@cf/meta/llama-2-7b-chat-fp16",
    cloudflareAccountId: params.cloudflareAccountId,
    cloudflareApiToken: params.cloudflareApiToken
    // Pass a custom base URL to use Cloudflare AI Gateway
    // baseUrl: `https://gateway.ai.cloudflare.com/v1/{YOUR_ACCOUNT_ID}/{GATEWAY_NAME}/workers-ai/`,
  });

  const systemPrompt = `You are an interviewer evaluating a candidate's response for the ${role} position.
Score the answer on FIVE dimensions, each from 1-10, then give brief feedback (max 200 characters).
Respond EXACTLY in this format and nothing else:
ACCURACY: <1-10>
COMMUNICATION: <1-10>
COMPLETENESS: <1-10>
CONFIDENCE: <1-10>
RELEVANCE: <1-10>
FEEDBACK: <brief feedback text>`;

  const response = await model.invoke([
    ["system", systemPrompt],
    ["human", `Question: ${question}\nCandidate answer: ${answer}`],
  ]);
  return response;
}

export interface ScoreBreakdown {
  accuracy: number;
  communication: number;
  completeness: number;
  confidence: number;
  relevance: number;
}

export interface FeedbackResult {
  scoreBreakdown: ScoreBreakdown;
  score: number;         // weighted composite 1-10
  timingBonus: number;   // +2, 0, or -2
  finalScore: number;    // score + timingBonus (clamped 1-10)
  feedback: string;
  responseTimeSec: number;
}

/**
 * Weights: Accuracy 40%, Communication 20%, Completeness 20%,
 *          Confidence 10%, Relevance 10%
 * Timing: ≤30 sec → +2 bonus, >120 sec → -2 penalty
 */
export function parseDetailedFeedback(text: string, responseTimeSec = 0): FeedbackResult {
  const clamp = (n: number) => Math.min(10, Math.max(1, n));
  const extract = (key: string): number => {
    const match = text.match(new RegExp(`${key}\\s*:\\s*(\\d+)`, 'i'));
    return match ? clamp(parseInt(match[1], 10)) : 5;
  };

  const accuracy = extract('ACCURACY');
  const communication = extract('COMMUNICATION');
  const completeness = extract('COMPLETENESS');
  const confidence = extract('CONFIDENCE');
  const relevance = extract('RELEVANCE');

  const feedbackMatch = text.match(/FEEDBACK\s*:\s*(.+)/i);
  const feedback = feedbackMatch ? feedbackMatch[1].trim() : text.split('\n').pop()?.trim() ?? '';

  // Weighted composite score
  const weighted =
    accuracy      * 0.40 +
    communication * 0.20 +
    completeness  * 0.20 +
    confidence    * 0.10 +
    relevance     * 0.10;
  const score = Math.round(weighted);

  // Timing bonus / penalty
  let timingBonus = 0;
  if (responseTimeSec > 0 && responseTimeSec <= 30) {
    timingBonus = 2;
  } else if (responseTimeSec > 120) {
    timingBonus = -2;
  }

  const finalScore = Math.min(10, Math.max(1, score + timingBonus));

  return {
    scoreBreakdown: { accuracy, communication, completeness, confidence, relevance },
    score,
    timingBonus,
    finalScore,
    feedback,
    responseTimeSec,
  };
}

// Kept for backward compatibility
export function parseScoreFromFeedback(text: string): { score: number; feedback: string } {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  let score = 5;
  let feedbackLines = lines;
  const scoreLine = lines.find(l => /^SCORE\s*:/i.test(l));
  if (scoreLine) {
    const match = scoreLine.match(/\d+/);
    if (match) {
      score = Math.min(10, Math.max(1, parseInt(match[0], 10)));
    }
    feedbackLines = lines.filter(l => l !== scoreLine);
  }
  return { score, feedback: feedbackLines.join(' ') };
}
