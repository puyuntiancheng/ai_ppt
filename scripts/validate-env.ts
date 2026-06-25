import { createRequire } from 'node:module';
import { ZodError } from 'zod';
import { parseEnv } from '@/lib/env';

const require = createRequire(import.meta.url);
const { loadEnvConfig } = require('@next/env') as typeof import('@next/env');

loadEnvConfig(process.cwd());

try {
  parseEnv();
  console.log('Environment variables are valid.');
} catch (error) {
  if (error instanceof ZodError) {
    console.error('Environment variables are invalid:');
    for (const issue of error.issues) {
      console.error(`- ${issue.path.join('.') || '(root)'}: ${issue.message}`);
    }
    process.exit(1);
  }

  throw error;
}
