import { ApiError, request } from "./client";

export type DictionaryDefinition = {
  id: string | null;
  part_of_speech: string | null;
  definition: string;
  example: string | null;
  synonyms: string[];
  antonyms: string[];
};

export type DictionaryEntry = {
  word: string;
  phonetic: string | null;
  audio_url: string | null;
  definitions: DictionaryDefinition[];
};

export async function lookupDictionary(
  word: string,
): Promise<DictionaryEntry> {
  try {
    return await request<DictionaryEntry>(
      `/dictionary/lookup/${encodeURIComponent(word)}`,
    );
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404) {
        throw new ApiError(404, "Word not found");
      }

      if (error.status === 502) {
        throw new ApiError(502, "Dictionary service is temporarily unavailable");
      }

      if (error.status !== 0) {
        throw new ApiError(error.status, "Unable to search for this word");
      }
    }

    throw error;
  }
}
