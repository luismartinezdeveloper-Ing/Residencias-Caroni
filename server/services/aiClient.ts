import { GoogleGenAI } from '@google/genai';

let aiClient: GoogleGenAI | null = null;
let v1BetaClient: GoogleGenAI | null = null;

export function getAIClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiClient;
}

/**
 * Cliente Gemini dedicado con apiVersion "v1beta" requerido por Live API (BidiGenerateContent)
 * y Text-to-Speech (speechConfig / speechMetadata).
 */
export function getV1BetaAIClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  if (!v1BetaClient) {
    v1BetaClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return v1BetaClient;
}

export function sanitizeInput(value: string): string {
  return String(value || '').replace(/<[^>]*>/g, '').replace(/[<>"'`]/g, '').trim();
}
