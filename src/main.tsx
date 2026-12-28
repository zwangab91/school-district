import { createRoot } from "react-dom/client";
import { StrictMode } from "react";
import "./styles/base.css";
import "./styles/map.css";
import { App } from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
