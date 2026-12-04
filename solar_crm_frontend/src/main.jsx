import { installSelectReleaseGuard } from './utils/selectReleaseGuard';
import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import "./App.css";
import "./mobile.css";
import { registerPwa } from "./pwa";

if (document.readyState === "complete") void registerPwa();
else window.addEventListener("load", () => void registerPwa(), { once: true });

const removeSelectReleaseGuard = installSelectReleaseGuard();
if (import.meta.hot) import.meta.hot.dispose(removeSelectReleaseGuard);

// Route/assistant boundaries show an explicit reload action after failed chunks.
// Never force reload an active CRM form on a transient asset request failure.

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
