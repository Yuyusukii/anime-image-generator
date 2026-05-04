import fs from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { URL } from "node:url";
import { buildGenerationPayload, detectTiledCapabilities } from "./generationPipeline.js";
import { appendHistory } from "./history.js";
import { logError, logInfo, logWarn, serializeError } from "./logger.js";
import { normalizeSlashes, publicOutputUrl, resolveFromRoot } from "./paths.js";

const SD_MODELS_TTL_MS = 30 * 1000;
const LORA_REFRESH_TTL_MS = 60 * 1000;
export const REQUIRED_CHECKPOINT_FILE = "ponyDiffusionV6XL.safetensors";
export const GENERATION_TIMEOUT_MS = 45 * 60 * 1000;
const DEFAULT_SD_REQUEST_TIMEOUT_MS = 60 * 1000;
const CHECKPOINT_SWITCH_TIMEOUT_MS = 180 * 1000;
const CHECKPOINT_SWITCH_POLL_MS = 2000;
const sdModelsCache = new Map();
const sdScriptsCache = new Map();
const sdUpscalersCache = new Map();
const lastLoraRefreshByApi = new Map();

function normalizeModelName(value) {
  return normalizeSlashes(value).toLowerCase().replace(/\.safetensors$|\.ckpt$/i, "");
}

const REQUIRED_CHECKPOINT_STEM = normalizeModelName(path.basename(REQUIRED_CHECKPOINT_FILE));

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRequiredCheckpoint(value) {
  return normalizeModelName(value).includes(REQUIRED_CHECKPOINT_STEM);
}

function findPonyCheckpoint(models = []) {
  if (!Array.isArray(models)) return null;
  const matches = models.filter((model) => (
    isRequiredCheckpoint(model.filename)
    || isRequiredCheckpoint(model.model_name)
    || isRequiredCheckpoint(model.title)
  ));

  return matches.find((model) => isRequiredCheckpoint(path.basename(model.filename || "")))
    || matches.find((model) => isRequiredCheckpoint(model.title))
    || matches[0]
    || null;
}

function formatDuration(ms) {
  return `${Math.round(ms / 1000)}s`;
}

function stableDiffusionNetworkError(config, route, error, timeoutMs) {
  const cause = error?.cause || {};
  const causeText = [cause.code, cause.message || error.message].filter(Boolean).join(" - ");
  const apiUrl = config.stableDiffusionApiUrl;
  let message = `Falha de rede ao chamar o AUTOMATIC1111 em ${apiUrl}${route}.`;

  if (error.name === "AbortError" || error.code === "SITE_GEN_IMG_TIMEOUT") {
    message = `Tempo limite ao aguardar o AUTOMATIC1111 em ${apiUrl}${route}. A geracao pode ter continuado no WebUI. Timeout: ${formatDuration(timeoutMs)}.`;
  } else if (cause.code === "ECONNREFUSED") {
    message = `AUTOMATIC1111 recusou a conexao em ${apiUrl}. Confirme se o WebUI esta aberto em http://127.0.0.1:7860 com --api.`;
  } else if (cause.code === "ECONNRESET" || cause.code === "UND_ERR_SOCKET") {
    message = `A conexao com o AUTOMATIC1111 foi encerrada durante a geracao. O WebUI pode ter reiniciado, travado ou fechado a resposta.`;
  }

  const wrapped = new Error(causeText ? `${message} Detalhe tecnico: ${causeText}` : message);
  wrapped.cause = error;
  return wrapped;
}

async function sdRequest(config, route, options = {}) {
  const {
    timeoutMs = DEFAULT_SD_REQUEST_TIMEOUT_MS,
    method = "GET",
    headers = {},
    body
  } = options;
  const baseUrl = config.stableDiffusionApiUrl.replace(/\/$/, "");
  const url = new URL(`${baseUrl}${route}`);
  const transport = url.protocol === "https:" ? https : http;
  const requestBody = body == null ? null : String(body);

  return new Promise((resolve, reject) => {
    const request = transport.request(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(requestBody ? { "Content-Length": Buffer.byteLength(requestBody) } : {}),
        ...headers
      },
      timeout: timeoutMs
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");

        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new Error(`AUTOMATIC1111 respondeu HTTP ${response.statusCode} em ${route}. ${text.slice(0, 900)}`));
          return;
        }

        const contentType = response.headers["content-type"] || "";
        if (String(contentType).includes("application/json")) {
          try {
            resolve(JSON.parse(text || "{}"));
          } catch (error) {
            reject(new Error(`AUTOMATIC1111 respondeu JSON invalido em ${route}. Detalhe: ${error.message}`));
          }
          return;
        }

        resolve(text);
      });
    });

    request.on("timeout", () => {
      const timeoutError = new Error(`Timeout depois de ${formatDuration(timeoutMs)}`);
      timeoutError.code = "SITE_GEN_IMG_TIMEOUT";
      request.destroy(timeoutError);
    });

    request.on("error", (error) => {
      reject(stableDiffusionNetworkError(config, route, error, timeoutMs));
    });

    if (requestBody) request.write(requestBody);
    request.end();
  });
}

async function getSdModels(config, { force = false } = {}) {
  const cacheKey = config.stableDiffusionApiUrl;
  const cached = sdModelsCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.cachedAt < SD_MODELS_TTL_MS) {
    return cached.models;
  }

  const models = await sdRequest(config, "/sdapi/v1/sd-models");
  sdModelsCache.set(cacheKey, { cachedAt: Date.now(), models });
  return models;
}

async function getSdScripts(config, { force = false } = {}) {
  const cacheKey = config.stableDiffusionApiUrl;
  const cached = sdScriptsCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.cachedAt < SD_MODELS_TTL_MS) {
    return cached.scripts;
  }

  try {
    const scripts = await sdRequest(config, "/sdapi/v1/scripts");
    sdScriptsCache.set(cacheKey, { cachedAt: Date.now(), scripts });
    return scripts;
  } catch {
    return {};
  }
}

export async function getSdUpscalers(config, { force = false } = {}) {
  const cacheKey = config.stableDiffusionApiUrl;
  const cached = sdUpscalersCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.cachedAt < SD_MODELS_TTL_MS) {
    return cached.upscalers;
  }

  try {
    const upscalers = await sdRequest(config, "/sdapi/v1/upscalers");
    const list = Array.isArray(upscalers) ? upscalers : [];
    sdUpscalersCache.set(cacheKey, { cachedAt: Date.now(), upscalers: list });
    return list;
  } catch (error) {
    logWarn("Nao foi possivel consultar /sdapi/v1/upscalers no A1111.", {
      error: serializeError(error)
    });
    return [];
  }
}

export async function getStableDiffusionStatus(config) {
  const modelPath = resolveFromRoot(config.modelPath);
  let modelFileExists = false;

  try {
    const stats = await fs.stat(modelPath);
    modelFileExists = stats.isFile() && stats.size > 0;
  } catch {
    modelFileExists = false;
  }

  try {
    const [options, models, scripts, upscalers] = await Promise.all([
      sdRequest(config, "/sdapi/v1/options"),
      getSdModels(config),
      getSdScripts(config),
      getSdUpscalers(config)
    ]);
    const tiled = detectTiledCapabilities(scripts);
    const currentCheckpoint = options.sd_model_checkpoint || null;
    const ponyCheckpoint = findPonyCheckpoint(models);

    return {
      connected: true,
      apiUrl: config.stableDiffusionApiUrl,
      modelFileExists,
      currentCheckpoint,
      requiredCheckpoint: REQUIRED_CHECKPOINT_FILE,
      ponyActive: isRequiredCheckpoint(currentCheckpoint),
      ponyAvailable: Boolean(ponyCheckpoint),
      ponyCheckpoint: ponyCheckpoint?.title || REQUIRED_CHECKPOINT_FILE,
      availableModels: Array.isArray(models) ? models.length : 0,
      upscalers: upscalers.map((upscaler) => upscaler.name).filter(Boolean),
      extensions: {
        multiDiffusionInstalled: tiled.multiDiffusionInstalled,
        tiledVae: tiled.tiledVae,
        tiledDiffusion: tiled.tiledDiffusion
      }
    };
  } catch (error) {
    return {
      connected: false,
      apiUrl: config.stableDiffusionApiUrl,
      modelFileExists,
      currentCheckpoint: null,
      requiredCheckpoint: REQUIRED_CHECKPOINT_FILE,
      ponyActive: false,
      ponyAvailable: false,
      ponyCheckpoint: REQUIRED_CHECKPOINT_FILE,
      availableModels: 0,
      upscalers: [],
      extensions: {
        multiDiffusionInstalled: false,
        tiledVae: false,
        tiledDiffusion: false
      },
      error: error.message
    };
  }
}

async function refreshLoras(config) {
  const now = Date.now();
  const lastRefresh = lastLoraRefreshByApi.get(config.stableDiffusionApiUrl) || 0;
  if (now - lastRefresh < LORA_REFRESH_TTL_MS) return;

  try {
    await sdRequest(config, "/sdapi/v1/refresh-loras", { method: "POST", body: "{}" });
    lastLoraRefreshByApi.set(config.stableDiffusionApiUrl, now);
  } catch (error) {
    logWarn("Nao foi possivel atualizar a lista de LoRAs no A1111; continuando com cache do WebUI.", {
      error: serializeError(error)
    });
    // Older API builds may not expose this route; generation can still succeed if WebUI scans the folder.
  }
}

async function chooseCheckpoint(config) {
  const models = await getSdModels(config);
  const match = findPonyCheckpoint(models);

  if (!match) {
    return {
      title: REQUIRED_CHECKPOINT_FILE,
      warning: `Pony Diffusion V6 XL nao apareceu na lista da API. Tentando pelo nome ${REQUIRED_CHECKPOINT_FILE}.`
    };
  }

  return { title: match.title || match.model_name || REQUIRED_CHECKPOINT_FILE, warning: null };
}

async function getCurrentCheckpoint(config) {
  const options = await sdRequest(config, "/sdapi/v1/options");
  return options.sd_model_checkpoint || "";
}

async function waitForRequiredCheckpoint(config) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < CHECKPOINT_SWITCH_TIMEOUT_MS) {
    await sleep(CHECKPOINT_SWITCH_POLL_MS);
    const currentCheckpoint = await getCurrentCheckpoint(config);
    if (isRequiredCheckpoint(currentCheckpoint)) return currentCheckpoint;
  }

  const currentCheckpoint = await getCurrentCheckpoint(config).catch(() => "");
  throw new Error(
    `Timeout ao ativar Pony Diffusion V6 XL. Modelo ativo atual: ${currentCheckpoint || "desconhecido"}.`
  );
}

async function ensureRequiredCheckpoint(config) {
  const checkpoint = await chooseCheckpoint(config);
  const currentCheckpoint = await getCurrentCheckpoint(config);

  if (isRequiredCheckpoint(currentCheckpoint)) {
    return {
      ...checkpoint,
      currentCheckpoint,
      switched: false
    };
  }

  logInfo("Modelo ativo nao e Pony Diffusion; alternando checkpoint.", {
    currentCheckpoint: currentCheckpoint || "nenhum",
    targetCheckpoint: checkpoint.title
  });

  await sdRequest(config, "/sdapi/v1/options", {
    method: "POST",
    body: JSON.stringify({ sd_model_checkpoint: checkpoint.title })
  });

  const loadedCheckpoint = await waitForRequiredCheckpoint(config);
  logInfo("Pony Diffusion ativo.", { loadedCheckpoint });

  return {
    ...checkpoint,
    currentCheckpoint: loadedCheckpoint,
    previousCheckpoint: currentCheckpoint,
    switched: true,
    warning: [
      checkpoint.warning,
      "Modelo ativo alterado automaticamente para Pony Diffusion V6 XL antes da geracao."
    ].filter(Boolean).join(" ")
  };
}

function imageBufferFromBase64(image) {
  const raw = String(image || "");
  const encoded = raw.includes(",") ? raw.split(",").pop() : raw;
  return Buffer.from(encoded, "base64");
}

function logPipelinePlan(character, payload, pipeline) {
  const meta = { characterId: character.id, characterName: character.name };
  logInfo("Gerando base (baixa resolucao).", {
    ...meta,
    width: payload.width,
    height: payload.height,
    steps: payload.steps,
    cfg: payload.cfg_scale
  });

  if (pipeline.hiresFix) {
    logInfo("Aplicando upscale.", {
      ...meta,
      targetWidth: pipeline.target.width,
      targetHeight: pipeline.target.height,
      scale: pipeline.hiresScale,
      denoise: pipeline.denoisingStrength,
      hiresSteps: pipeline.hiresSteps
    });
  }

  if (pipeline.tiled.requested && pipeline.tiled.enabled.length) {
    logInfo("Usando modo tiled.", {
      ...meta,
      scripts: pipeline.tiled.enabled,
      tileSize: pipeline.tiled.tileSize,
      overlap: pipeline.tiled.overlap
    });
  }

  if (pipeline.tiled.vaeEnabled && !pipeline.tiled.diffusionEnabled) {
    logInfo("Tiled VAE ativo; Tiled Diffusion desativado.", meta);
  }

  if (pipeline.tiled.requested && !pipeline.tiled.diffusionEnabled) {
    logWarn("Modo Ultra Leve solicitado sem Tiled Diffusion; usando Hi-Res Fix leve como fallback.", meta);
  }

  for (const warning of pipeline.warnings) {
    logWarn(warning, meta);
  }
}

export async function generateImage({
  config,
  character,
  prompt,
  negativePrompt,
  generation
}) {
  const generationId = `${Date.now().toString(36)}-${character.id}`;
  const startedAt = Date.now();
  logInfo("Inicio da geracao.", {
    generationId,
    characterId: character.id,
    characterName: character.name,
    apiUrl: config.stableDiffusionApiUrl
  });

  let checkpoint = null;
  let availableScripts = {};
  let availableUpscalers = [];
  try {
    await refreshLoras(config);
    [checkpoint, availableScripts, availableUpscalers] = await Promise.all([
      ensureRequiredCheckpoint(config),
      getSdScripts(config),
      getSdUpscalers(config, { force: true })
    ]);
  } catch (error) {
    logError("Falha ao validar checkpoint antes da geracao.", {
      generationId,
      error: serializeError(error)
    });
    throw new Error(
      `Nao consegui validar o checkpoint Pony Diffusion V6 XL no AUTOMATIC1111 em ${config.stableDiffusionApiUrl}. ` +
      `Inicie o WebUI com --api, confirme que ${REQUIRED_CHECKPOINT_FILE} existe na pasta de modelos e tente novamente. ` +
      `Detalhe: ${error.message}`
    );
  }

  const { payload, pipeline } = buildGenerationPayload({
    prompt,
    negativePrompt,
    generation,
    config,
    checkpointTitle: checkpoint.title,
    availableScripts,
    availableUpscalers
  });
  logPipelinePlan(character, payload, pipeline);

  logInfo("Enviando geracao para o AUTOMATIC1111.", {
    generationId,
    checkpoint: checkpoint.title,
    width: payload.width,
    height: payload.height,
    steps: payload.steps,
    cfg: payload.cfg_scale,
    sampler: payload.sampler_name,
    hiresFix: Boolean(payload.enable_hr),
    hiresUpscaler: payload.hr_upscaler || null,
    timeoutMs: GENERATION_TIMEOUT_MS
  });

  let result;
  try {
    result = await sdRequest(config, "/sdapi/v1/txt2img", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: GENERATION_TIMEOUT_MS
    });
  } catch (error) {
    logError("Erro durante chamada txt2img no AUTOMATIC1111.", {
      generationId,
      elapsedMs: Date.now() - startedAt,
      error: serializeError(error)
    });
    throw error;
  }

  logInfo("Resposta recebida do AUTOMATIC1111.", {
    generationId,
    elapsedMs: Date.now() - startedAt,
    images: Array.isArray(result.images) ? result.images.length : 0
  });

  if (!Array.isArray(result.images) || !result.images[0]) {
    throw new Error("A API de Stable Diffusion nao retornou imagem.");
  }

  const outputDir = resolveFromRoot(config.outputDirectory);
  await fs.mkdir(outputDir, { recursive: true });
  const fileName = `${Date.now()}-${character.id}.png`;
  const outputPath = path.join(outputDir, fileName);
  await fs.writeFile(outputPath, imageBufferFromBase64(result.images[0]));
  logInfo("Imagem salva no historico local.", {
    generationId,
    outputPath,
    elapsedMs: Date.now() - startedAt
  });

  let info = {};
  try {
    info = typeof result.info === "string" ? JSON.parse(result.info || "{}") : (result.info || {});
  } catch {
    info = {};
  }
  const entry = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    createdAt: new Date().toISOString(),
    characterId: character.id,
    characterName: character.name,
    imageUrl: publicOutputUrl(fileName),
    prompt,
    negativePrompt: negativePrompt || "",
    settings: payload,
    pipeline,
    seed: info.seed ?? payload.seed,
    checkpoint: checkpoint.title,
    warning: [checkpoint.warning, ...pipeline.warnings].filter(Boolean).join(" ")
  };

  await appendHistory(entry);
  return entry;
}
