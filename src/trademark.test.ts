import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(import.meta.dirname, '..');
const FORBIDDEN_TERM = ['yah', 'tzee'].join('');
const FORBIDDEN_REGEX = new RegExp(FORBIDDEN_TERM, 'i');

const SCAN_TARGETS = ['src', 'public', 'index.html', 'package.json', 'README.md', 'docs'];

function collectFiles(targetPath: string): string[] {
  const fullPath = join(REPO_ROOT, targetPath);
  let stats;
  try {
    stats = statSync(fullPath);
  } catch {
    return [];
  }
  if (stats.isFile()) {
    return [fullPath];
  }
  const results: string[] = [];
  for (const entry of readdirSync(fullPath, { withFileTypes: true })) {
    const child = join(targetPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(child));
    } else if (entry.isFile()) {
      results.push(join(REPO_ROOT, child));
    }
  }
  return results;
}

describe('trademark constraint', () => {
  it('never uses the forbidden dice-game trademark anywhere in project files', () => {
    const violations: string[] = [];
    for (const target of SCAN_TARGETS) {
      for (const filePath of collectFiles(target)) {
        if (filePath.endsWith('.png') || filePath.endsWith('.ico')) continue;
        const content = readFileSync(filePath, 'utf8');
        if (FORBIDDEN_REGEX.test(content)) {
          violations.push(filePath.replace(`${REPO_ROOT}/`, ''));
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
