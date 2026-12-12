// Safe browser no-op stub for Vite virtual modules and server-only node:* imports
// referenced alongside shared string constants when bundling the offline Android APK.
export function registerSW(_options?: { immediate?: boolean }): () => void {
  return () => {};
}

export function deflateRawSync(buf: Uint8Array): Uint8Array {
  return buf;
}

export default {
  registerSW,
  deflateRawSync,
};
