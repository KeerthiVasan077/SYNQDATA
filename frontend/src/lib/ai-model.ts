import { anthropic } from "@ai-sdk/anthropic";
import { google, createGoogleGenerativeAI } from "@ai-sdk/google";
import { openai } from "@ai-sdk/openai";
import { gateway, type LanguageModel } from "ai";

export function resolveLanguageModel(): LanguageModel {
  const modelOverride = process.env.LLM_MODEL?.trim();

  if (process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN) {
    return gateway(modelOverride || "google/gemini-3.5-flash-lite");
  }

  const geminiKey =
    process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (geminiKey) {
    if (process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      return google(modelOverride || "gemini-3.5-flash-lite");
    }
    const customGoogle = createGoogleGenerativeAI({ apiKey: geminiKey });
    return customGoogle(modelOverride || "gemini-3.5-flash-lite");
  }

  if (process.env.OPENAI_API_KEY) {
    return openai(modelOverride || "gpt-4.1-mini");
  }

  if (process.env.ANTHROPIC_API_KEY) {
    return anthropic(modelOverride || "claude-sonnet-4-5");
  }

  throw new Error(
    "No LLM API key configured. Set AI_GATEWAY_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY in frontend/.env.local."
  );
}
