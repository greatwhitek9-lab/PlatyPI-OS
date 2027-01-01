declare module 'react-dom/client' {
  import { Root } from 'react-dom';
  export function createRoot(container: Element | DocumentFragment | null, options?: any): Root;
}
