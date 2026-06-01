export interface ReadinessReport {
  readinessScore: number;
  level: 'Excellent' | 'Ready' | 'Needs Improvement' | 'Not Ready';
  strengths: string[];
  weaknesses: string[];
  technicalAvg: number;
  communicationAvg: number;
  consistencyScore: number;
  timingScore: number;
  terminationReason: 'completed' | 'consecutive_low_scores' | 'candidate_quit';
}

export interface ScoreBreakdown {
  accuracy:      number;
  communication: number;
  completeness:  number;
  confidence:    number;
  relevance:     number;
}

export interface Message {
  id: string;
  from: 'user' | 'bot';
  type: 'feedback' | 'response';
  text: string;
  audio?: string;
  file?: string;
  questionNumber?: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  category?: string;
  // Legacy composite score
  score?: number;
  // Part 3: detailed scoring
  scoreBreakdown?: ScoreBreakdown;
  timingBonus?: number;
  finalScore?: number;
  responseTimeSec?: number;
}
