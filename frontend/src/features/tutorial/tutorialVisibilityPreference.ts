const TUTORIAL_VISIBILITY_KEY = "careerdesk.tutorial.navigation.v1"; // gitleaks:allow -- public localStorage identifier
export const TUTORIAL_VISIBILITY_EVENT = "careerdesk:tutorial-visibility-change";

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

export function tutorialNavigationIsVisible(
  storage: ReadableStorage = window.localStorage,
): boolean {
  try {
    return storage.getItem(TUTORIAL_VISIBILITY_KEY) !== "hidden";
  } catch {
    return true;
  }
}

export function saveTutorialNavigationVisibility(
  visible: boolean,
  storage: WritableStorage = window.localStorage,
  notify: () => void = () => window.dispatchEvent(new Event(TUTORIAL_VISIBILITY_EVENT)),
): boolean {
  try {
    storage.setItem(TUTORIAL_VISIBILITY_KEY, visible ? "visible" : "hidden");
    notify();
    return true;
  } catch {
    return false;
  }
}

export function subscribeToTutorialVisibility(
  listener: (visible: boolean) => void,
  runtime: Pick<Window, "addEventListener" | "removeEventListener" | "localStorage"> = window,
): () => void {
  const refresh = () => listener(tutorialNavigationIsVisible(runtime.localStorage));
  runtime.addEventListener(TUTORIAL_VISIBILITY_EVENT, refresh);
  runtime.addEventListener("storage", refresh);
  return () => {
    runtime.removeEventListener(TUTORIAL_VISIBILITY_EVENT, refresh);
    runtime.removeEventListener("storage", refresh);
  };
}
