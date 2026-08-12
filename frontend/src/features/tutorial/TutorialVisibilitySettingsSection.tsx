import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLocalizer } from "../../i18n/useLocalizer";
import {
  saveTutorialNavigationVisibility,
  subscribeToTutorialVisibility,
  tutorialNavigationIsVisible,
} from "./tutorialVisibilityPreference";

export function TutorialVisibilitySettingsSection() {
  const l = useLocalizer();
  const [visible, setVisible] = useState(tutorialNavigationIsVisible);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => subscribeToTutorialVisibility(setVisible), []);

  const updateVisibility = (next: boolean) => {
    if (!saveTutorialNavigationVisibility(next)) {
      setStorageError(true);
      return;
    }
    setStorageError(false);
    setVisible(next);
  };

  return (
    <section
      id="settings-tutorial"
      className="card scroll-mt-48 overflow-hidden min-[560px]:scroll-mt-36 md:scroll-mt-28"
      aria-labelledby="tutorial-visibility-settings-title"
    >
      <div className="flex items-start gap-4 p-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-panel-2 text-ink-2">
          <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3.5 4.5A2.5 2.5 0 0 1 6 2h2.5A1.5 1.5 0 0 1 10 3.5V17a2 2 0 0 0-2-2H3.5V4.5Z" />
            <path d="M16.5 4.5A2.5 2.5 0 0 0 14 2h-2.5A1.5 1.5 0 0 0 10 3.5V17a2 2 0 0 1 2-2h4.5V4.5Z" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="tutorial-visibility-settings-title" className="text-sm font-semibold">
            {l("教程显示", "Tutorial visibility")}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-3">
            {l(
              "隐藏入口不会删除教程内容，直接链接仍可访问。",
              "Hiding the entry does not delete tutorial content; direct links remain available.",
            )}
          </p>
        </div>
      </div>
      <div className="border-t border-line bg-panel-2/35 px-5 py-4">
        <div className="flex items-center gap-4">
          <label htmlFor="show-tutorial-navigation" className="min-w-0 flex-1 cursor-pointer">
            <span className="block text-sm font-medium text-ink">
              {l("在导航中显示教程", "Show Tutorial in navigation")}
            </span>
          </label>
          <input
            id="show-tutorial-navigation"
            type="checkbox"
            role="switch"
            className="h-5 w-5 shrink-0 cursor-pointer accent-[var(--accent)]"
            checked={visible}
            onChange={(event) => updateVisibility(event.target.checked)}
          />
        </div>
        {storageError && (
          <p role="alert" className="mt-3 text-xs text-bad">
            {l(
              "当前浏览器不允许保存此偏好，导航显示状态没有改变。",
              "Your browser could not save this preference, so navigation visibility was not changed.",
            )}
          </p>
        )}
        {!visible && (
          <Link className="mt-3 inline-flex text-xs font-medium text-ink underline underline-offset-4" to="/tutorial">
            {l("仍然进入产品重构", "Open Product rebuild anyway")}
          </Link>
        )}
      </div>
    </section>
  );
}
