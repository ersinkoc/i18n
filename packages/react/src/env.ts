/**
 * True when NODE_ENV is not "production". Bundlers replace `process.env.NODE_ENV`
 * statically; where no `process` global exists (ESM loaded directly in a browser)
 * this returns false instead of throwing a ReferenceError.
 * @internal
 */
export function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}
