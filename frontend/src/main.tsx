import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { App } from "./app/App";
import { AuthGate } from "./features/auth/AuthGate";
import { initializeTheme } from "./features/theme/initializeTheme";
import { initializeLocale } from "./i18n/localePreference";
import "./index.css";

initializeTheme();
initializeLocale();

createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <AuthGate>
      <App />
    </AuthGate>
  </HashRouter>,
);
