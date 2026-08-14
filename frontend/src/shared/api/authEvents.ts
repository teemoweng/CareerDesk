export const AUTH_EXPIRED_EVENT = "careerdesk:auth-expired";

const publishedResponses = new WeakSet<Response>();

function browserEventTarget(): EventTarget | null {
  return typeof window === "undefined" ? null : window;
}

export function publishAuthExpired(
  response: Response,
  target: EventTarget | null = browserEventTarget(),
): boolean {
  if (
    response.status !== 401
    || publishedResponses.has(response)
    || target === null
  ) {
    return false;
  }
  publishedResponses.add(response);
  target.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  return true;
}

export function subscribeToAuthExpired(
  listener: () => void,
  target: EventTarget | null = browserEventTarget(),
): () => void {
  if (target === null) return () => {};
  target.addEventListener(AUTH_EXPIRED_EVENT, listener);
  return () => target.removeEventListener(AUTH_EXPIRED_EVENT, listener);
}
