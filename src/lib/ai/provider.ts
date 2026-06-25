import type { ZodType } from 'zod';

export type GenerateJsonInput<T> = {
  systemPrompt: string;
  userPrompt: string;
  schemaName: string;
  schema: ZodType<T>;
  temperature?: number;
  timeoutMs?: number;
};

export interface AIProvider {
  generateJson<T>(input: GenerateJsonInput<T>): Promise<T>;
}
