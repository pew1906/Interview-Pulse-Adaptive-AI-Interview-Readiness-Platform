import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '@env/environment';
import { Message } from '@models/message.model';
import { map } from 'rxjs/operators';

export interface CreateSimulationDto {
  name: string;
  email: string;
  role: string;
  experienceLevel: string;
  difficulty: string;
  interviewType: string;
  numberOfQuestions: number;
}

export interface SimulationResponse {
  id: number;
  sessionId: string;
  name: string;
  email: string;
  role: string;
  experienceLevel: string;
  difficulty: string;
  interviewType: string;
  numberOfQuestions: number;
  startTime: string;
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {

  private http = inject(HttpClient);

  createSimulation(data: CreateSimulationDto) {
    return this.http.post<SimulationResponse>(`${environment.apiUrl}/simulations`, data);
  }

  createQuestion(simulationId: string, message: string, currentDifficulty?: string, questionNumber?: number) {
    return this.http.post<Message>(`${environment.apiUrl}/questions`, {
      message,
      simulationId,
      currentDifficulty,
      questionNumber,
    });
  }

  createFeedback(simulationId: string, question: string, answer: string, responseTimeSec?: number) {
    return this.http.post<Message>(`${environment.apiUrl}/feedback`, {
      question,
      answer,
      simulationId,
      responseTimeSec,
    });
  }

  createTranscript(file: Blob) {
    const formData = new FormData();
    const filename = `file-${Date.now()}.webm`;
    formData.append('file', file, filename);
    return this.http.post<Message>(`${environment.apiUrl}/transcript`, formData)
    .pipe(
      map((response) => ({
        ...response,
        file: URL.createObjectURL(file),
      })),
    );
  }
}
