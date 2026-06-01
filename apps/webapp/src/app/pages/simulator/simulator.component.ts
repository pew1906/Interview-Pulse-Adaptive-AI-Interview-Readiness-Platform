import {
  Component, inject, input, signal, OnInit, OnDestroy,
  ViewChild, ElementRef, computed
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Dialog, DialogModule } from '@angular/cdk/dialog';
import { Message, ReadinessReport } from '@models/message.model';
import { ApiService } from '@services/api.service';
import { ModalRecordingComponent } from '@components/modal-recording/modal-recording.component';
import { MarkdownModule } from 'ngx-markdown';
import { MatIconModule } from '@angular/material/icon';
import { ToastrService } from 'ngx-toastr';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';

type Difficulty = 'easy' | 'medium' | 'hard';

const QUESTION_TIME_SECONDS = 120; // 2 minutes per question
const MAX_CONSECUTIVE_LOW = 3;     // terminate after 3 consecutive scores < 3

function adaptDifficulty(current: Difficulty, score: number): Difficulty {
  if (score > 8) {
    return current === 'easy' ? 'medium' : 'hard';
  } else if (score < 4) {
    return current === 'hard' ? 'medium' : 'easy';
  }
  return current;
}

/** Compute readiness score from aggregated per-question data */
function computeReadiness(params: {
  technicalAvg: number;
  communicationAvg: number;
  consistencyScore: number;
  timingScore: number;
}): number {
  const { technicalAvg, communicationAvg, consistencyScore, timingScore } = params;
  // normalise 1-10 scores to 0-100 range then apply weights
  const t = (technicalAvg / 10) * 100;
  const c = (communicationAvg / 10) * 100;
  const co = (consistencyScore / 10) * 100;
  const ti = (timingScore / 10) * 100;
  return Math.round(t * 0.5 + c * 0.2 + co * 0.2 + ti * 0.1);
}

function readinessLevel(score: number): ReadinessReport['level'] {
  if (score >= 90) return 'Excellent';
  if (score >= 75) return 'Ready';
  if (score >= 60) return 'Needs Improvement';
  return 'Not Ready';
}

@Component({
  selector: 'app-simulator',
  standalone: true,
  imports: [DialogModule, MarkdownModule, RouterLink, MatIconModule, FormsModule, CommonModule],
  templateUrl: './simulator.component.html',
})
export default class SimulatorComponent implements OnInit, OnDestroy {

  id = input.required<string>();
  messages = signal<Message[]>([]);
  mode = signal<'recording' | 'typing' | 'question' | 'loading' | 'report'>('loading');
  answer = signal<string | null>(null);
  textAnswer = signal<string>('');
  textAnswerValue = ''; // plain property for ngModel binding
  answerMode = signal<'voice' | 'text'>('text');

  // Adaptive engine state
  currentDifficulty = signal<Difficulty>('medium');
  questionNumber = signal<number>(1);
  totalQuestions = signal<number>(10);
  currentCategory = signal<string>('');
  currentScore = signal<number | null>(null);
  currentQuestion = signal<string>('');

  // Timer state
  timeLeft = signal<number>(QUESTION_TIME_SECONDS);
  elapsedSec = signal<number>(0);
  private timerInterval: ReturnType<typeof setInterval> | null = null;

  // Part 4: tracking for final report
  private feedbackHistory: Message[] = [];
  private consecutiveLowScores = 0;
  readinessReport = signal<ReadinessReport | null>(null);
  terminationReason = signal<ReadinessReport['terminationReason']>('completed');

  @ViewChild('scroll', { static: false }) scroll!: ElementRef<HTMLDivElement>;
  private apiService = inject(ApiService);
  private dialog = inject(Dialog);
  private toastr = inject(ToastrService);

  timerDisplay = computed(() => {
    const t = this.timeLeft();
    const m = Math.floor(t / 60).toString().padStart(2, '0');
    const s = (t % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  });

  difficultyColor = computed(() => {
    const d = this.currentDifficulty();
    return d === 'easy' ? 'badge-success' : d === 'medium' ? 'badge-warning' : 'badge-error';
  });

  /** Progress bar fill for the readiness score */
  readinessBarWidth = computed(() => {
    const r = this.readinessReport();
    return r ? r.readinessScore : 0;
  });

  ngOnInit() {
    const message = 'Please ask me the first question.';
    this.createQuestion(message);
  }

  ngOnDestroy() {
    this.clearTimer();
  }

  startTimer() {
    this.clearTimer();
    this.timeLeft.set(QUESTION_TIME_SECONDS);
    this.elapsedSec.set(0);
    this.timerInterval = setInterval(() => {
      const t = this.timeLeft();
      this.elapsedSec.update(e => e + 1);
      if (t <= 1) {
        this.clearTimer();
        this.timeLeft.set(0);
        if (this.mode() === 'typing') {
          if (!this.textAnswerValue.trim()) {
            this.textAnswerValue = 'No answer provided (time ran out).';
          }
          this.submitTextAnswer();
        }
      } else {
        this.timeLeft.set(t - 1);
      }
    }, 1000);
  }

  clearTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  openModalRecording() {
    const lastMessage = this.messages().slice(-1)[0];
    const dialogRef = this.dialog.open<{ file: File }>(ModalRecordingComponent, {
      minWidth: '300px',
      data: { message: lastMessage },
    });
    dialogRef.closed.subscribe((response) => {
      if (response) {
        this.clearTimer();
        this.createTranscript(response.file, lastMessage.text);
      } else {
        this.mode.set('recording');
      }
    });
  }

  submitTextAnswer() {
    const text = this.textAnswerValue.trim();
    if (!text) {
      this.toastr.warning('Please type an answer before submitting.', 'Answer required');
      return;
    }
    this.clearTimer();
    const question = this.currentQuestion();
    const elapsed = this.elapsedSec();
    const userMsg: Message = {
      id: `${Date.now()}`,
      from: 'user',
      type: 'response',
      text,
    };
    this.messages.update(msgs => [...msgs, userMsg]);
    this.textAnswerValue = '';
    this.textAnswer.set('');
    this.scrollToBottom();
    this.createFeedback(question, text, elapsed);
  }

  createFeedback(question: string, transcript: string, responseTimeSec = 0) {
    const id = this.id();
    this.mode.set('loading');
    this.apiService.createFeedback(id, question, transcript, responseTimeSec).subscribe({
      next: (newMessage) => {
        this.messages.update((messages) => [...messages, newMessage]);
        this.feedbackHistory.push(newMessage);
        this.scrollToBottom();
        const adaptScore = newMessage.finalScore ?? newMessage.score;
        if (adaptScore !== undefined) {
          this.currentScore.set(adaptScore);
          const nextDifficulty = adaptDifficulty(this.currentDifficulty(), adaptScore);
          this.currentDifficulty.set(nextDifficulty);

          // Track consecutive low scores for termination
          if (adaptScore < 3) {
            this.consecutiveLowScores++;
          } else {
            this.consecutiveLowScores = 0;
          }
        }

        // Check termination conditions
        const qNum = this.questionNumber();
        const total = this.totalQuestions();
        if (this.consecutiveLowScores >= MAX_CONSECUTIVE_LOW) {
          this.terminationReason.set('consecutive_low_scores');
          this.generateReport();
          return;
        }
        if (qNum >= total) {
          this.terminationReason.set('completed');
          this.generateReport();
          return;
        }

        this.mode.set('question');
      },
      error: () => {
        this.mode.set('recording');
      },
    });
  }

  createTranscript(file: Blob, question: string) {
    const elapsed = this.elapsedSec();
    this.mode.set('loading');
    this.apiService.createTranscript(file).subscribe({
      next: (newMessage) => {
        this.messages.update((messages) => [...messages, newMessage]);
        this.scrollToBottom();
        this.answer.set(newMessage.text);
        this.createFeedback(question, newMessage.text, elapsed);
      },
      error: () => {
        const messageError = 'Ups, something went wrong with the transcription. Please try again.';
        this.toastr.error(messageError, 'Error!');
        this.mode.set('recording');
      },
    });
  }

  createQuestion(message: string | null) {
    if (!message) return;
    const id = this.id();
    const qNum = this.questionNumber();
    const difficulty = this.currentDifficulty();
    this.mode.set('loading');
    this.apiService.createQuestion(id, message, difficulty, qNum).subscribe({
      next: (response) => {
        this.messages.update((messages) => [...messages, response]);
        if (response.category) this.currentCategory.set(response.category);
        if (response.difficulty) this.currentDifficulty.set(response.difficulty as Difficulty);
        this.currentQuestion.set(response.text);
        this.scrollToBottom();
        this.answer.set(null);
        this.mode.set('typing');
        this.startTimer();
      },
      error: () => {
        this.mode.set('question');
      },
    });
  }

  nextQuestion() {
    const next = this.questionNumber() + 1;
    const total = this.totalQuestions();
    if (next > total) {
      this.terminationReason.set('completed');
      this.generateReport();
      return;
    }
    this.questionNumber.set(next);
    this.createQuestion('Next question please.');
  }

  /** Candidate manually quits the interview */
  quitInterview() {
    this.clearTimer();
    this.terminationReason.set('candidate_quit');
    this.generateReport();
  }

  // ─── Part 4: Report Generation ────────────────────────────────────────────

  generateReport() {
    const history = this.feedbackHistory;

    if (history.length === 0) {
      // No answers given — show minimal report
      const report: ReadinessReport = {
        readinessScore: 0,
        level: 'Not Ready',
        strengths: [],
        weaknesses: ['No questions answered'],
        technicalAvg: 0,
        communicationAvg: 0,
        consistencyScore: 0,
        timingScore: 0,
        terminationReason: this.terminationReason(),
      };
      this.readinessReport.set(report);
      this.mode.set('report');
      return;
    }

    // Aggregate dimension scores
    const accuracyScores = history.map(m => m.scoreBreakdown?.accuracy ?? m.score ?? 5);
    const commScores = history.map(m => m.scoreBreakdown?.communication ?? 5);
    const compScores = history.map(m => m.scoreBreakdown?.completeness ?? 5);
    const confScores = history.map(m => m.scoreBreakdown?.confidence ?? 5);
    const relScores = history.map(m => m.scoreBreakdown?.relevance ?? 5);
    const finalScores = history.map(m => m.finalScore ?? m.score ?? 5);
    const timingBonuses = history.map(m => m.timingBonus ?? 0);

    const avg = (arr: number[]) =>
      arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

    // Technical = weighted composite of accuracy + completeness + relevance (matches LLM rubric)
    const technicalAvg = avg([...accuracyScores, ...compScores, ...relScores]);

    // Communication = communication + confidence average
    const communicationAvg = avg([...commScores, ...confScores]);

    // Consistency: 10 minus normalised std-dev of final scores (higher = more consistent)
    const mean = avg(finalScores);
    const variance = avg(finalScores.map(s => Math.pow(s - mean, 2)));
    const stdDev = Math.sqrt(variance);
    const consistencyScore = Math.max(1, Math.min(10, 10 - stdDev));

    // Timing score: map average timing bonus to 1-10 scale
    const avgBonus = avg(timingBonuses); // ranges from -2 to +2
    const timingScore = Math.min(10, Math.max(1, 5 + avgBonus * 2.5));

    const readinessScore = computeReadiness({
      technicalAvg,
      communicationAvg,
      consistencyScore,
      timingScore,
    });
    const level = readinessLevel(readinessScore);

    // Derive strengths & weaknesses from dimension averages
    const dimensions: { label: string; value: number }[] = [
      { label: 'Technical Accuracy', value: avg(accuracyScores) },
      { label: 'Communication', value: avg(commScores) },
      { label: 'Completeness', value: avg(compScores) },
      { label: 'Confidence', value: avg(confScores) },
      { label: 'Relevance', value: avg(relScores) },
      { label: 'Response Timing', value: timingScore },
    ];
    const sorted = [...dimensions].sort((a, b) => b.value - a.value);
    const strengths = sorted.filter(d => d.value >= 6).slice(0, 3).map(d => d.label);
    const weaknesses = sorted.filter(d => d.value < 6).slice(-3).map(d => d.label);
    if (weaknesses.length === 0 && sorted.length > 0) {
      weaknesses.push(sorted[sorted.length - 1].label);
    }

    const report: ReadinessReport = {
      readinessScore,
      level,
      strengths,
      weaknesses,
      technicalAvg: Math.round(technicalAvg * 10) / 10,
      communicationAvg: Math.round(communicationAvg * 10) / 10,
      consistencyScore: Math.round(consistencyScore * 10) / 10,
      timingScore: Math.round(timingScore * 10) / 10,
      terminationReason: this.terminationReason(),
    };

    this.readinessReport.set(report);
    this.mode.set('report');
  }

  levelColor(level: ReadinessReport['level'] | undefined): string {
    switch (level) {
      case 'Excellent': return 'text-success';
      case 'Ready': return 'text-primary';
      case 'Needs Improvement': return 'text-warning';
      case 'Not Ready': return 'text-error';
      default: return '';
    }
  }

  levelBadgeClass(level: ReadinessReport['level'] | undefined): string {
    switch (level) {
      case 'Excellent': return 'badge-success';
      case 'Ready': return 'badge-primary';
      case 'Needs Improvement': return 'badge-warning';
      case 'Not Ready': return 'badge-error';
      default: return '';
    }
  }

  downloadReport() {
    const report = this.readinessReport();
    if (!report) return;
    const json = JSON.stringify(report, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `readiness-report-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ─── Existing helpers ──────────────────────────────────────────────────────

  /** Bar width % for a score 1-10 */
  barWidth(score: number): number {
    return Math.round((score / 10) * 100);
  }

  /** Timing bonus label */
  timingLabel(bonus: number): string {
    if (bonus > 0) return `+${bonus} Timing Bonus`;
    if (bonus < 0) return `${bonus} Timing Penalty`;
    return 'No timing adjustment';
  }

  scrollToBottom() {
    if (this.scroll) {
      setTimeout(() => {
        this.scroll.nativeElement.scrollTop = this.scroll.nativeElement.scrollHeight;
      }, 100);
    }
  }
}
