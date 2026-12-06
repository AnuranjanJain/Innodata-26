import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/ibm-plex-mono/latin-400.css";
import App from "./App.tsx";
import "./style.css";
import "./workbench.css";

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
