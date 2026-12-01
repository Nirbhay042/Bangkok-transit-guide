import { GoogleGenAI } from "@google/genai";

export const DIRECT_GEMINI_MODEL = "gemini-3.8-flash";

type GenerateContentRequest = Parameters<GoogleGenAI["models"]["generateContent"]>[0];
type GenerateContentResponse = Awaited<ReturnType<GoogleGenAI["models"]["generateContent"]>>;

let client: GoogleGenAI | undefined;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GOOGLE_GEMINI_API_KEY;
  if (!apiKey) throw new Error("GOOGLE_GEMINI_API_KEY is not configured.");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

export function getGoogleApiErrorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

export async function generateDirectGeminiContent(
  request: GenerateContentRequest,
): Promise<GenerateContentResponse> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await getClient().models.generateContent(request);
    } catch (error) {
      const status = getGoogleApiErrorStatus(error);
      const transientServerError = status === 500 || status === 502 || status === 503 || status === 504;
      if (!transientServerError || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 750 * 2 ** attempt));
    }
  }
  throw new Error("Gemini generation did not return a response.");
}
