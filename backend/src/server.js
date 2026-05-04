import "dotenv/config";
import express from "express";
import path from "node:path";
import { findCharacter, getCharacters } from "./characters.js";
import { getConfig, updateConfig } from "./config.js";
import { LORA_MISSING_MESSAGE, getLoraStatus } from "./loraStatus.js";
import { readHistory } from "./history.js";
import { buildPositivePrompt } from "./prompt.js";
import { ROOT_DIR, resolveFromRoot } from "./paths.js";
import { GENERATION_TIMEOUT_MS, REQUIRED_CHECKPOINT_FILE, generateImage, getSdUpscalers, getStableDiffusionStatus } from "./sdApi.js";
import { buildGenerationPayload } from "./generationPipeline.js";
import { LOG_FILE, logError, logInfo, serializeError } from "./logger.js";

const app = express();
const PORT = Number(process.env.PORT) || 8787;
const SERVER_TIMEOUT_MS = GENERATION_TIMEOUT_MS + 60 * 1000;

app.use(express.json({ limit: "2mb" }));
app.use("/outputs", express.static(resolveFromRoot("outputs"), { fallthrough: false }));

function asyncRoute(handler) {
  return (request, response, next) => Promise.resolve(handler(request, response, next)).catch(next);
}

async function charactersWithStatus(config) {
  const characters = await getCharacters();
  return Promise.all(characters.map(async (character) => {
    return {
      ...character,
      loraStatus: await getLoraStatus(character, config)
    };
  }));
}

app.get("/api/health", asyncRoute(async (_request, response) => {
  const config = await getConfig();
  response.json({
    ok: true,
    name: "Anime Image Generator",
    stableDiffusionApiUrl: config.stableDiffusionApiUrl
  });
}));

app.get("/api/settings", asyncRoute(async (_request, response) => {
  response.json(await getConfig());
}));

app.post("/api/settings", asyncRoute(async (request, response) => {
  response.json(await updateConfig(request.body));
}));

app.get("/api/characters", asyncRoute(async (_request, response) => {
  const config = await getConfig();
  response.json(await charactersWithStatus(config));
}));

app.get("/api/lora/:characterId/status", asyncRoute(async (request, response) => {
  const character = await findCharacter(request.params.characterId);
  if (!character) return response.status(404).json({ error: "Personagem nao encontrado." });
  const config = await getConfig();
  const status = await getLoraStatus(character, config);
  response.status(status.status === "ready" ? 200 : 404).json(status);
}));

app.post("/api/prompt/preview", asyncRoute(async (request, response) => {
  const character = await findCharacter(request.body.characterId);
  if (!character) return response.status(404).json({ error: "Personagem nao encontrado." });
  response.json({
    prompt: buildPositivePrompt(character, request.body.weight, request.body.positivePrompt)
  });
}));

app.get("/api/history", asyncRoute(async (_request, response) => {
  response.json(await readHistory());
}));

app.get("/api/stable-diffusion/status", asyncRoute(async (_request, response) => {
  const config = await getConfig();
  response.json(await getStableDiffusionStatus(config));
}));

app.post("/api/generation/plan", asyncRoute(async (request, response) => {
  const config = await getConfig();
  const character = await findCharacter(request.body.characterId);
  if (!character) return response.status(400).json({ error: "Personagem invalido para planejar geracao." });

  const prompt = buildPositivePrompt(character, request.body.weight ?? character.defaultWeight, request.body.positivePrompt);
  const availableUpscalers = await getSdUpscalers(config, { force: true });
  const plan = buildGenerationPayload({
    prompt,
    negativePrompt: request.body.negativePrompt || character.negativePrompt || config.defaultNegativePrompt,
    generation: {
      ...config.generation,
      ...(character.generation || {}),
      ...(request.body.generation || {})
    },
    config,
    checkpointTitle: REQUIRED_CHECKPOINT_FILE,
    availableScripts: request.body.availableScripts || {},
    availableUpscalers
  });

  response.json(plan);
}));

app.post("/api/generate", asyncRoute(async (request, response) => {
  const requestId = `${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`;
  const startedAt = Date.now();
  const config = await getConfig();
  const character = await findCharacter(request.body.characterId);
  if (!character) return response.status(400).json({ error: "Selecione exatamente 1 personagem valido." });

  logInfo("API /api/generate recebida.", {
    requestId,
    characterId: character.id,
    characterName: character.name,
    apiUrl: config.stableDiffusionApiUrl
  });

  const loraStatus = await getLoraStatus(character, config);
  if (loraStatus.status !== "ready") {
    logInfo("Geracao bloqueada por LoRA ausente.", { requestId, characterId: character.id, loraStatus });
    return response.status(409).json({
      error: LORA_MISSING_MESSAGE,
      loraStatus
    });
  }

  const prompt = buildPositivePrompt(character, request.body.weight ?? character.defaultWeight, request.body.positivePrompt);
  const entry = await generateImage({
    config,
    character,
    prompt,
    negativePrompt: request.body.negativePrompt || character.negativePrompt || config.defaultNegativePrompt,
    generation: {
      ...config.generation,
      ...(character.generation || {}),
      ...(request.body.generation || {})
    }
  });

  logInfo("API /api/generate concluida.", {
    requestId,
    imageUrl: entry.imageUrl,
    elapsedMs: Date.now() - startedAt
  });
  response.json(entry);
}));

const distDir = path.join(ROOT_DIR, "frontend", "dist");
app.use(express.static(distDir));
app.get(/.*/, (_request, response) => {
  response.sendFile(path.join(distDir, "index.html"));
});

app.use((error, request, response, _next) => {
  logError("Erro em rota do backend.", {
    method: request.method,
    path: request.path,
    error: serializeError(error)
  });

  const message = error.message === "fetch failed"
    ? `Falha de rede no backend. Confirme se o AUTOMATIC1111 esta aberto em http://127.0.0.1:7860 e veja ${LOG_FILE}.`
    : error.message || "Erro interno.";

  response.status(error.status || 500).json({
    error: message,
    logFile: LOG_FILE
  });
});

const server = app.listen(PORT, "0.0.0.0", () => {
  logInfo("Backend iniciado.", {
    url: `http://127.0.0.1:${PORT}`,
    serverTimeoutMs: SERVER_TIMEOUT_MS,
    logFile: LOG_FILE
  });
});

server.timeout = SERVER_TIMEOUT_MS;
server.requestTimeout = SERVER_TIMEOUT_MS;
server.keepAliveTimeout = 65 * 1000;
