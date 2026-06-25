import type { AppEnv } from '@/lib/env';
import { parseEnv } from '@/lib/env';
import { MockAIProvider } from './mock-provider';
import { OpenAICompatibleProvider } from './openai-compatible-provider';
import type { AIProvider } from './provider';

export type AIProviderConfig = Pick<
  AppEnv,
  'AI_PROVIDER' | 'AI_BASE_URL' | 'AI_API_KEY' | 'AI_MODEL'
>;

export function createAIProvider(config: AIProviderConfig): AIProvider {
  if (config.AI_PROVIDER === 'mock') {
    return new MockAIProvider();
  }

  return new OpenAICompatibleProvider({
    baseUrl: requireConfigValue(config.AI_BASE_URL, 'AI_BASE_URL'),
    apiKey: requireConfigValue(config.AI_API_KEY, 'AI_API_KEY'),
    model: requireConfigValue(config.AI_MODEL, 'AI_MODEL')
  });
}

export function createAIProviderFromEnv(
  input: Record<string, string | undefined> = process.env
) {
  return createAIProvider(parseEnv(input));
}

function requireConfigValue(value: string | undefined, key: string) {
  if (!value) {
    throw new Error(`${key} is required`);
  }

  return value;
}
