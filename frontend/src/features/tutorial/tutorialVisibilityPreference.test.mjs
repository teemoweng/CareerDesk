import assert from "node:assert/strict";
import { test } from "node:test";
import {
  subscribeToTutorialVisibility,
  saveTutorialNavigationVisibility,
  TUTORIAL_VISIBILITY_EVENT,
  tutorialNavigationIsVisible,
} from "./tutorialVisibilityPreference.ts";

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("tutorial stays visible unless the exact hidden value is stored", () => {
  assert.equal(tutorialNavigationIsVisible(memoryStorage()), true);
  assert.equal(tutorialNavigationIsVisible(memoryStorage({
    "careerdesk.tutorial.navigation.v1": "hidden",
  })), false);
  assert.equal(tutorialNavigationIsVisible(memoryStorage({
    "careerdesk.tutorial.navigation.v1": "unexpected",
  })), true);
});

test("tutorial visibility persists before notifying the shell", () => {
  const storage = memoryStorage();
  const observed = [];
  assert.equal(saveTutorialNavigationVisibility(false, storage, () => {
    observed.push(tutorialNavigationIsVisible(storage));
  }), true);
  assert.deepEqual(observed, [false]);
});

test("blocked storage keeps tutorial visible and never notifies", () => {
  const blocked = {
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("blocked"); },
  };
  assert.equal(tutorialNavigationIsVisible(blocked), true);
  assert.equal(saveTutorialNavigationVisibility(false, blocked, () => assert.fail()), false);
});

test("subscription refreshes from custom and storage events then cleans up", () => {
  const storage = memoryStorage();
  const eventTarget = new EventTarget();
  const runtime = {
    addEventListener: eventTarget.addEventListener.bind(eventTarget),
    removeEventListener: eventTarget.removeEventListener.bind(eventTarget),
    localStorage: storage,
  };
  const observed = [];
  const cleanup = subscribeToTutorialVisibility((visible) => observed.push(visible), runtime);

  storage.setItem("careerdesk.tutorial.navigation.v1", "hidden");
  eventTarget.dispatchEvent(new Event(TUTORIAL_VISIBILITY_EVENT));
  storage.setItem("careerdesk.tutorial.navigation.v1", "visible");
  eventTarget.dispatchEvent(new Event("storage"));
  cleanup();
  storage.setItem("careerdesk.tutorial.navigation.v1", "hidden");
  eventTarget.dispatchEvent(new Event(TUTORIAL_VISIBILITY_EVENT));
  eventTarget.dispatchEvent(new Event("storage"));

  assert.deepEqual(observed, [false, true]);
});
