import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

// Pas de StrictMode : le double montage casse la gestion des clics de deck.gl.
createRoot(document.getElementById("root")!).render(<App />);
