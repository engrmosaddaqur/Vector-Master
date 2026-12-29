/**
 * Minimal browser-safe shim for Node's built-in "module" import referenced inside harfbuzzjs.
 * Prevents Rolldown/Vite externalization warnings during browser production builds.
 */
export function createRequire(): () => never {
  return () => {
    throw new Error('Node dynamic require is unavailable in browser builds.');
  };
}

export default {
  createRequire,
};
