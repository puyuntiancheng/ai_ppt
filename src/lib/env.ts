import { z } from 'zod';

const baseEnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  RUNTIME_STORE: z.enum(['memory', 'prisma']).default('memory'),
  JOB_EXECUTION_MODE: z.enum(['inline', 'queue']).default('inline'),
  NEXTAUTH_SECRET: z.string().min(1),
  NEXTAUTH_URL: z.string().min(1),
  INTERNAL_APP_URL: z.string().optional(),
  S3_ENDPOINT: z.string().min(1),
  S3_REGION: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  AI_PROVIDER: z.enum(['mock', 'openai-compatible']).default('mock'),
  AI_BASE_URL: z.string().optional(),
  AI_API_KEY: z.string().optional(),
  AI_MODEL: z.string().optional(),
  EXPORT_PREVIEW_TOKEN_SECRET: z.string().min(1)
});

export const envSchema = baseEnvSchema.superRefine((env, context) => {
  if (env.AI_PROVIDER !== 'openai-compatible') {
    return;
  }

  for (const key of ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL'] as const) {
    if (!env[key]) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `${key} is required when AI_PROVIDER=openai-compatible`
      });
    }
  }
}).transform((env) => ({
  ...env,
  INTERNAL_APP_URL: env.INTERNAL_APP_URL ?? env.NEXTAUTH_URL
}));

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(
  input: Record<string, string | undefined> = process.env
) {
  return envSchema.parse(input);
}
