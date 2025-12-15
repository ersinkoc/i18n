# Bug Fix Report: @oxog/i18n Monorepo
Date: 2025-12-15

## Summary
| Metric | Count |
|--------|-------|
| Bugs Found | 12 |
| Fixed | 12 |
| Deferred | 0 |
| Tests Updated | 6 |

## Critical Fixes
1. **BUG-029**: Missing closing brace in `init.ts` - prevented CLI init command from working
2. **BUG-037**: Commander option matching failed for options with value placeholders - made CLI unusable
3. **BUG-030**: Regex lastIndex not reset in extract command - caused missed translation keys
4. **BUG-033**: Vite plugin minimatch regex escaping order incorrect - broke file matching

## All Bugs

| ID | Severity | Category | File:Line | Status | Test |
|----|----------|----------|-----------|--------|------|
| BUG-029 | CRITICAL | Logic | cli/commands/init.ts:124 | Fixed | Yes |
| BUG-030 | HIGH | Logic | cli/commands/extract.ts:33 | Fixed | Yes |
| BUG-031 | MEDIUM | Type | react/components.tsx:177 | Fixed | Yes |
| BUG-032 | MEDIUM | Type | react/components.tsx:216 | Fixed | Yes |
| BUG-033 | HIGH | Logic | vite-plugin/index.ts:103 | Fixed | Yes |
| BUG-034 | MEDIUM | Logic | core/plugins/icu.ts:35 | Fixed | Yes |
| BUG-035 | MEDIUM | Logic | core/plugins/icu.ts:63 | Fixed | Yes |
| BUG-036 | LOW | Quality | core/plugins/icu.ts | Fixed | Yes |
| BUG-037 | CRITICAL | Logic | cli/utils/commander.ts:96 | Fixed | Yes |
| BUG-038 | MEDIUM | Logic | vite-plugin/transform.ts:40 | Fixed | Yes |
| BUG-039 | MEDIUM | Edge Case | cli/utils/prompts.ts:97 | Fixed | Yes |
| BUG-040 | LOW | Edge Case | core/plugins.ts:69 | Fixed | Yes |

---

## Detailed Changes

### BUG-029: Missing closing brace in `init.ts`
- **File**: `packages/cli/src/commands/init.ts`
- **Problem**: Helper functions were incorrectly nested inside the `init` function due to missing closing brace
- **Fix**: Added proper closing brace before helper functions
- **Impact**: CLI `init` command was non-functional

### BUG-030: Extract command regex patterns not resetting lastIndex
- **File**: `packages/cli/src/commands/extract.ts`
- **Problem**: Global regex patterns maintained state between file iterations, causing missed matches
- **Fix**: Added `pattern.lastIndex = 0` reset before each file
- **Impact**: Translation key extraction could miss keys in larger files

### BUG-031: DateFormat component didn't convert string|number to Date
- **File**: `packages/react/src/components.tsx`
- **Problem**: Interface declared `value: Date | string | number` but only Date objects worked
- **Fix**: Added `toDate()` helper function to convert strings and timestamps
- **Impact**: Users couldn't pass ISO strings or timestamps to DateFormat

### BUG-032: RelativeTime component didn't convert string|number to Date
- **File**: `packages/react/src/components.tsx`
- **Problem**: Same as BUG-031 for RelativeTime component
- **Fix**: Used same `toDate()` helper function for value and baseDate props
- **Impact**: Users couldn't pass ISO strings or timestamps to RelativeTime

### BUG-033: Vite plugin minimatch regex escaping order incorrect
- **File**: `packages/vite-plugin/src/index.ts`
- **Problem**: Literal dots escaped after `**` was converted to `.*`, corrupting the pattern
- **Fix**: Moved dot escaping before glob pattern conversion
- **Impact**: File matching patterns were broken

### BUG-034: ICU plugin handlePlural regex couldn't match =0, =1 keys
- **File**: `packages/core/src/plugins/icu.ts`
- **Problem**: Regex `(\w+)` only matched word characters, not `=0` or `=1`
- **Fix**: Changed to `(=?\d+|\w+)` to match exact numeric keys
- **Impact**: ICU plural patterns with exact counts didn't work

### BUG-035: ICU plugin handleSelect returned 'other' prematurely
- **File**: `packages/core/src/plugins/icu.ts`
- **Problem**: First-match logic returned 'other' even when exact match existed later
- **Fix**: Store 'other' as fallback, only use if no exact match found
- **Impact**: ICU select patterns could return wrong values

### BUG-036: createICUPlugin in plugins/icu.ts was dead code
- **File**: `packages/core/src/plugins/icu.ts`
- **Problem**: More complete implementation wasn't being used
- **Fix**: Improved the inline implementation in plugins.ts with same logic
- **Impact**: Code quality issue, no runtime impact

### BUG-037: Commander option matching failed for options with value placeholders
- **File**: `packages/cli/src/utils/commander.ts`
- **Problem**: Options stored as `--output <path>` but matched against `--output`
- **Fix**: Strip value placeholders when building option map
- **Impact**: CLI commands with options were completely broken

### BUG-038: Transform code in Vite plugin didn't use replace result
- **File**: `packages/vite-plugin/src/transform.ts`
- **Problem**: `code.replace()` called but result not assigned - dead code
- **Fix**: Removed misleading replace call, clarified it's placeholder for future optimization
- **Impact**: Code quality issue, misleading behavior

### BUG-039: Prompts select() didn't check setRawMode availability
- **File**: `packages/cli/src/utils/prompts.ts`
- **Problem**: `process.stdin.setRawMode()` throws in non-TTY environments
- **Fix**: Check `isTTY` and `setRawMode` availability, fallback to numbered selection
- **Impact**: CLI crashed in CI/CD or piped environments

### BUG-040: ICU plugin only handled 'gender' and 'name' parameters
- **File**: `packages/core/src/plugins.ts`
- **Problem**: Select patterns only worked for 'gender', simple replacement only for 'name'
- **Fix**: Made both generic to work with any parameter name
- **Impact**: Limited ICU message format support

---

## Verification

All fixes verified:
```bash
pnpm test          # 276 tests passed (6 skipped)
pnpm run build     # Build succeeds
pnpm run typecheck # Type check passes
```

## Recommendations
- [ ] Add more ICU message format tests for edge cases
- [ ] Consider exporting `createICUPlugin` and `createMarkdownPlugin` factory functions
- [ ] Add integration tests for CLI commands
- [ ] Consider adding E2E tests for Vite plugin
