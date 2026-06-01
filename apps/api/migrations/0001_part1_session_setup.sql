-- Migration: Part 1 — Session Setup & Management
-- Adds: email, session_id, experience_level, difficulty, interview_type,
--       number_of_questions, start_time columns to simulations table

ALTER TABLE simulations ADD COLUMN session_id TEXT NOT NULL DEFAULT '';
ALTER TABLE simulations ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE simulations ADD COLUMN experience_level TEXT NOT NULL DEFAULT 'mid';
ALTER TABLE simulations ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'medium';
ALTER TABLE simulations ADD COLUMN interview_type TEXT NOT NULL DEFAULT 'technical';
ALTER TABLE simulations ADD COLUMN number_of_questions INTEGER NOT NULL DEFAULT 10;
ALTER TABLE simulations ADD COLUMN start_time INTEGER NOT NULL DEFAULT (unixepoch());
