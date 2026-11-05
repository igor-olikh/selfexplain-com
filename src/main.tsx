import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { keepFocus } from "./keepFocus";
import "./styles.css";

const root = document.getElementById("root")!;
keepFocus(root);
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
);
