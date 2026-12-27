// The AI runs here, away from the screen, so the app never freezes while KOVA thinks.
import { WebWorkerMLCEngineHandler } from "./lib/web-llm.js";

const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (message) => handler.onmessage(message);
