#!/usr/bin/env node
import { runHermes } from '../src/hermes-cli.mjs';
try {
  process.exitCode = await runHermes();
} catch (error) {
  process.stderr.write(`[jev-hermes] ${error.message}\n`);
  process.exitCode = 1;
}
