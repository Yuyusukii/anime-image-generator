import fs from "node:fs";
import path from "node:path";
import { ROOT_DIR } from "./paths.js";

const LOG_DIR = path.join(ROOT_DIR, "logs");
const LOG_FILE = path.join(LOG_DIR, "backend.log");

function safeJson(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return JSON.stringify({ unserializable: true });
  }
}

export function serializeError(error) {
  if (!error) return null;
  return {
    name: error.name,
    message: error.message,
    stack: error.stack,
    cause: error.cause ? {
      name: error.cause.name,
      message: error.cause.message,
      code: error.cause.code,
      errno: error.cause.errno,
      syscall: error.cause.syscall,
      address: error.cause.address,
      port: error.cause.port
    } : null
  };
}

export function logEvent(level, message, meta = {}) {
  const entry = {
    time: new Date().toISOString(),
    level,
    message,
    ...meta
  };
  const line = safeJson(entry);

  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, `${line}\n`, "utf8");
  } catch {
    // Logging must never break generation.
  }

  const output = `[Anime Image Generator] ${message}${Object.keys(meta).length ? ` ${safeJson(meta)}` : ""}`;
  if (level === "error") console.error(output);
  else if (level === "warn") console.warn(output);
  else console.info(output);
}

export function logInfo(message, meta) {
  logEvent("info", message, meta);
}

export function logWarn(message, meta) {
  logEvent("warn", message, meta);
}

export function logError(message, meta) {
  logEvent("error", message, meta);
}

export { LOG_FILE };
