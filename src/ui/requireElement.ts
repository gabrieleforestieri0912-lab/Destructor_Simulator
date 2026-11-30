export function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (el === null) {
    throw new Error(`Required DOM element not found: #${id}`);
  }
  return el as T;
}
