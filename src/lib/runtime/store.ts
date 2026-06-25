import { MemoryStore, getMemoryStore } from './memory-store';
import { PrismaRuntimeStore } from './prisma-runtime-store';

const globalRuntime = globalThis as typeof globalThis & {
  __aiPptPrismaRuntimeStore?: PrismaRuntimeStore;
};

export type RuntimeStore = MemoryStore | PrismaRuntimeStore;

export function getRuntimeStore(): RuntimeStore {
  if (!shouldUsePrismaRuntime()) {
    return getMemoryStore();
  }

  globalRuntime.__aiPptPrismaRuntimeStore ??= new PrismaRuntimeStore();
  return globalRuntime.__aiPptPrismaRuntimeStore;
}

export function shouldUsePrismaRuntime() {
  return (
    process.env.RUNTIME_STORE === 'prisma' ||
    process.env.NODE_ENV === 'production'
  );
}
