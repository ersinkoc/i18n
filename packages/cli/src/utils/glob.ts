// Zero-dependency glob implementation
import { readdir, stat } from 'fs/promises';
import { join, relative, sep } from 'path';

export async function glob(pattern: string, cwd = process.cwd()): Promise<string[]> {
  const results: string[] = [];
  
  // Convert glob pattern to regex
  const regex = globToRegex(pattern);
  
  async function walk(dir: string): Promise<void> {
    try {
      const entries = await readdir(dir);
      
      for (const entry of entries) {
        const fullPath = join(dir, entry);
        const stats = await stat(fullPath);
        
        if (stats.isDirectory()) {
          // Check if we should descend into this directory
          if (shouldDescend(pattern, relative(cwd, fullPath))) {
            await walk(fullPath);
          }
        } else if (stats.isFile()) {
          const relativePath = relative(cwd, fullPath).replace(/\\/g, '/');
          if (regex.test(relativePath)) {
            results.push(fullPath);
          }
        }
      }
    } catch (error) {
      // Ignore permission errors and continue
    }
  }
  
  await walk(cwd);
  return results.sort();
}

export function globToRegex(pattern: string): RegExp {
  // Normalize separators and a leading "./" (paths are matched relative to cwd).
  const normalized = pattern.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
  let source = '';
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    if (char === '*') {
      if (normalized[i + 1] === '*') {
        if (normalized[i + 2] === '/') {
          // "**/" matches zero or more directories: src/**/*.ts matches src/a.ts too.
          source += '(?:.*/)?';
          i += 2;
        } else {
          source += '.*';
          i += 1;
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else if (char === '{') {
      const end = normalized.indexOf('}', i);
      if (end === -1) {
        source += '\\{';
      } else {
        const options = normalized
          .slice(i + 1, end)
          .split(',')
          .map(option => option.replace(/[.+^$()|[\]\\]/g, '\\$&'));
        source += `(?:${options.join('|')})`;
        i = end;
      }
    } else {
      source += char.replace(/[.+^$()|[\]\\{}]/g, '\\$&');
    }
  }
  return new RegExp(`^${source}$`);
}

function shouldDescend(rawPattern: string, currentPath: string): boolean {
  const pattern = rawPattern.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
  // Never walk into dependency folders unless the pattern asks for them explicitly.
  if (/(^|[\\/])node_modules$/.test(currentPath) && !pattern.includes('node_modules')) return false;

  // If pattern contains **, we should descend into all directories
  if (pattern.includes('**')) return true;
  
  // Check if current path is a prefix of the pattern
  const patternParts = pattern.split('/');
  const currentParts = currentPath.split(sep);
  
  if (currentParts.length >= patternParts.length) return false;
  
  for (let i = 0; i < currentParts.length; i++) {
    const patternPart = patternParts[i];
    const currentPart = currentParts[i];
    
    if (patternPart === '**') return true;
    if (patternPart !== currentPart && !isGlobMatch(patternPart, currentPart)) {
      return false;
    }
  }
  
  return true;
}

function isGlobMatch(pattern: string, text: string): boolean {
  const regex = globToRegex(pattern);
  return regex.test(text);
}

// Multiple patterns support
export async function globMultiple(patterns: string[], cwd = process.cwd()): Promise<string[]> {
  const allResults = new Set<string>();
  
  for (const pattern of patterns) {
    const results = await glob(pattern, cwd);
    results.forEach(result => allResults.add(result));
  }
  
  return Array.from(allResults).sort();
}