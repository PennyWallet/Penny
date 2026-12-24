#!/usr/bin/env node
// Runs the TypeScript source directly (tsx), so a clone needs `pnpm install` and no build step.
import { register } from 'tsx/esm/api';

register();
await import('../src/index.ts');
