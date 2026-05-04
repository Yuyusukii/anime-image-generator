import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clipboard,
  FolderOpen,
  Loader2,
  RefreshCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  WandSparkles
} from "lucide-react";

const INITIAL_GENERATION = {
  width: 1024,
  height: 1024,
  steps: 28,
  cfgScale: 7,
  sampler: "DPM++ 2M Karras",
  scheduler: "Karras",
  clipSkip: 2,
  seed: -1,
  pipelineMode: "light",
  hiresScale: 2,
  denoisingStrength: 0.38,
  hiresSteps: 12,
  hiresUpscaler: "Latent",
  ultraTileSize: 512,
  ultraTileOverlap: 64
};

const QUALITY_TAGS = ["masterpiece", "best quality", "high detail"];
const DEFAULT_API_TIMEOUT_MS = 30 * 1000;
const GENERATION_API_TIMEOUT_MS = 45 * 60 * 1000;
const PIPELINE_MODES = [
  {
    id: "normal",
    title: "Modo Normal",
    description: "Direto em resolucao segura; ativa Hi-Res em 1024+."
  },
  {
    id: "light",
    title: "Modo Leve",
    description: "Base 512 + Hi-Res Fix com Tiled VAE quando disponivel."
  },
  {
    id: "tiled",
    title: "Modo Ultra Leve",
    description: "Usa Tiled Diffusion apenas quando a extensao estiver instalada."
  }
];

async function api(path, options = {}) {
  const {
    timeoutMs = DEFAULT_API_TIMEOUT_MS,
    ...fetchOptions
  } = options;
  const controller = new AbortController();
  const timeout = timeoutMs > 0
    ? window.setTimeout(() => controller.abort(), timeoutMs)
    : null;
  let response;

  try {
    response = await fetch(path, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(fetchOptions.headers || {})
      }
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(path === "/api/generate"
        ? "Tempo limite ao aguardar a geracao. O AUTOMATIC1111 pode ainda estar processando; confira o status e tente atualizar o historico."
        : "Tempo limite ao falar com o backend local.");
    }
    throw new Error(path === "/api/generate"
      ? "A conexao com o backend foi interrompida durante a geracao. Confirme se o backend local e o AUTOMATIC1111 continuam abertos."
      : "Nao consegui conectar ao backend local. Confirme se o servidor do site esta rodando.");
  } finally {
    if (timeout) window.clearTimeout(timeout);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Erro ${response.status}`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

function clampWeight(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0.9;
  return Math.min(1.2, Math.max(0.1, numeric));
}

function formatWeight(value) {
  return clampWeight(value).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function normalizeTag(tag) {
  return String(tag || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function buildPromptPreview(character, weight, userPrompt) {
  if (!character) return "";
  const parts = [`<lora:${character.loraName}:${formatWeight(weight)}>`];
  const seen = new Set();

  if (character.triggerWord) {
    const key = normalizeTag(character.triggerWord);
    seen.add(key);
    parts.push(character.triggerWord);
  }

  for (const tag of character.tags) {
    const key = normalizeTag(tag);
    if (!seen.has(key)) {
      seen.add(key);
      parts.push(tag);
    }
  }

  for (const tag of QUALITY_TAGS) {
    const key = normalizeTag(tag);
    if (!seen.has(key)) {
      seen.add(key);
      parts.push(tag);
    }
  }

  for (const tag of String(userPrompt || "").split(",")) {
    const clean = tag.trim();
    const key = normalizeTag(clean);
    if (clean && !seen.has(key) && !key.startsWith("<lora:")) {
      seen.add(key);
      parts.push(clean);
    }
  }

  return parts.join(", ");
}

function statusCopy(status) {
  if (!status) return "verificando";
  if (status.status === "ready") return "concluido";
  if (status.status === "missing") return "faltando";
  if (status.status === "error") return "erro";
  return "pendente";
}

function formatBytes(value) {
  if (!value) return "";
  const units = ["B", "KB", "MB", "GB"];
  let size = value;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function isHighResolution(generation) {
  const width = Number(generation.width) || INITIAL_GENERATION.width;
  const height = Number(generation.height) || INITIAL_GENERATION.height;
  return width >= 896 || height >= 896 || width * height > 768 * 768;
}

function pipelineSummary(generation, sdStatus) {
  const mode = generation.pipelineMode || "light";
  const highResolution = isHighResolution(generation);
  if (mode === "normal" && !highResolution) return "Geracao direta em resolucao segura.";
  if (mode === "tiled" && !sdStatus?.extensions?.tiledDiffusion) return "Modo Ultra requer a extensao MultiDiffusion com Tiled Diffusion.";
  if (mode === "tiled") return "Base leve, Tiled VAE e Tiled Diffusion por partes.";
  return "Base 512/768, Hi-Res Fix automatico e Tiled VAE quando detectado.";
}

function Progress({ status }) {
  const progress = Number(status?.progress || (status?.status === "ready" ? 100 : 0));
  return (
    <div className="progress-wrap" aria-label="Status da LoRA local">
      <div className="progress-track">
        <div className="progress-bar" style={{ width: `${Math.min(100, progress)}%` }} />
      </div>
      <span>{Math.round(progress)}%</span>
    </div>
  );
}

export default function App() {
  const [characters, setCharacters] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [weights, setWeights] = useState({});
  const [settings, setSettings] = useState(null);
  const [settingsDraft, setSettingsDraft] = useState(null);
  const [positivePrompt, setPositivePrompt] = useState("masterpiece, best quality");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [generation, setGeneration] = useState(INITIAL_GENERATION);
  const [history, setHistory] = useState([]);
  const [currentImage, setCurrentImage] = useState(null);
  const [sdStatus, setSdStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [generationPhase, setGenerationPhase] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const phaseTimersRef = useRef([]);

  const selectedCharacter = useMemo(
    () => characters.find((character) => character.id === selectedId),
    [characters, selectedId]
  );
  const selectedWeight = weights[selectedId] ?? selectedCharacter?.defaultWeight ?? 0.9;
  const selectedStatus = selectedCharacter?.loraStatus;
  const loraReady = selectedStatus?.status === "ready";
  const sdConnected = Boolean(sdStatus?.connected);
  const ponyAvailable = Boolean(sdStatus?.ponyAvailable);
  const ponyActive = Boolean(sdStatus?.ponyActive);
  const tiledVaeAvailable = Boolean(sdStatus?.extensions?.tiledVae);
  const tiledDiffusionAvailable = Boolean(sdStatus?.extensions?.tiledDiffusion);
  const ultraModeAvailable = Boolean(sdConnected && tiledVaeAvailable && tiledDiffusionAvailable);
  const tiledExtensionMessage = !sdConnected
    ? "Conecte o AUTOMATIC1111 para detectar Tiled VAE e Tiled Diffusion."
    : !tiledVaeAvailable || !tiledDiffusionAvailable
      ? "Extensao MultiDiffusion/Tiled nao detectada. O Modo Ultra Leve fica desativado."
      : "";
  const canGenerate = Boolean(selectedCharacter && loraReady && sdConnected && ponyAvailable && !busy);
  const generateButtonLabel = !loraReady
    ? "LoRA ausente"
    : !sdConnected
      ? "SD desconectado"
      : sdStatus && !ponyAvailable
        ? "Pony ausente"
        : "Gerar";
  const generationStateText = busy
    ? generationPhase || `Gerando ${selectedCharacter?.name || "imagem"}...`
    : !selectedCharacter
      ? "Selecione um personagem para comecar."
      : !loraReady
        ? "LoRA não encontrada na pasta configurada."
        : sdConnected
          ? !ponyAvailable
            ? "Pony Diffusion V6 XL nao encontrado no AUTOMATIC1111."
            : ponyActive
              ? "Pronto para gerar com Pony Diffusion."
              : "Pony Diffusion sera ativado automaticamente antes da geracao."
          : "Stable Diffusion esta desconectado.";
  const emptyStageTitle = !selectedCharacter
    ? "Escolha um personagem"
    : !loraReady
      ? "LoRA ausente"
      : !sdConnected
        ? "Stable Diffusion desconectado"
        : !ponyAvailable
          ? "Pony Diffusion ausente"
          : "Pronto para gerar";
  const promptPreview = useMemo(
    () => buildPromptPreview(selectedCharacter, selectedWeight, positivePrompt),
    [selectedCharacter, selectedWeight, positivePrompt]
  );

  async function refreshCharacters() {
    const data = await api("/api/characters");
    setCharacters(data);
    setWeights((current) => ({
      ...Object.fromEntries(data.map((character) => [character.id, character.defaultWeight ?? 0.9])),
      ...current
    }));
    if ((!selectedId || !data.some((character) => character.id === selectedId)) && data[0]) {
      setSelectedId(data[0].id);
    }
  }

  async function loadInitialData() {
    const [settingsData, historyData, sdStatusData] = await Promise.all([
      api("/api/settings"),
      api("/api/history"),
      api("/api/stable-diffusion/status")
    ]);
    setSettings(settingsData);
    setSettingsDraft(settingsData);
    setGeneration(settingsData.generation || INITIAL_GENERATION);
    setNegativePrompt(settingsData.defaultNegativePrompt || "");
    setHistory(historyData);
    setSdStatus(sdStatusData);
    setCurrentImage(historyData[0] || null);
    await refreshCharacters();
  }

  useEffect(() => {
    loadInitialData().catch((err) => setError(err.message));
    return () => {
      clearGenerationPhaseTimers();
    };
  }, []);

  useEffect(() => {
    if (!selectedCharacter) return;
    setWeights((current) => ({
      ...current,
      [selectedCharacter.id]: current[selectedCharacter.id] ?? selectedCharacter.defaultWeight ?? 0.9
    }));
    setNegativePrompt(selectedCharacter.negativePrompt || settings?.defaultNegativePrompt || "");
    setGeneration((current) => ({
      ...current,
      ...(selectedCharacter.generation || {})
    }));
    if (selectedCharacter.loraStatus?.status === "missing") {
      setNotice("");
    }
  }, [selectedCharacter?.id]);

  useEffect(() => {
    if (generation.pipelineMode !== "tiled" || ultraModeAvailable) return;
    setGeneration((current) => current.pipelineMode === "tiled"
      ? { ...current, pipelineMode: "light", hiresScale: 2, denoisingStrength: 0.38, hiresSteps: 12 }
      : current
    );
  }, [generation.pipelineMode, ultraModeAvailable]);

  function selectCharacter(characterId) {
    setSelectedId(characterId);
    setNotice("");
  }

  function updateSelectedWeight(value) {
    setWeights((current) => ({ ...current, [selectedId]: Number(value) }));
  }

  function updateGeneration(key, value) {
    setGeneration((current) => ({ ...current, [key]: value }));
  }

  function selectPipelineMode(mode) {
    if (mode === "tiled" && !ultraModeAvailable) {
      setError("Modo Ultra Leve requer a extensao MultiDiffusion/Tiled instalada e detectada no AUTOMATIC1111.");
      return;
    }
    setGeneration((current) => ({
      ...current,
      pipelineMode: mode,
      ...(mode === "tiled"
        ? { hiresScale: 1.5, denoisingStrength: 0.32, hiresSteps: 8 }
        : {}),
      ...(mode === "light"
        ? { hiresScale: 2, denoisingStrength: 0.38, hiresSteps: 12 }
        : {})
    }));
  }

  function clearGenerationPhaseTimers() {
    for (const timer of phaseTimersRef.current) window.clearTimeout(timer);
    phaseTimersRef.current = [];
  }

  function startGenerationPhases() {
    clearGenerationPhaseTimers();
    const usesHires = (generation.pipelineMode || "light") !== "normal" || isHighResolution(generation);
    const phases = usesHires
      ? ["Gerando base...", "Refinando imagem...", "Finalizando..."]
      : ["Gerando imagem...", "Finalizando..."];
    setGenerationPhase(phases[0]);
    phaseTimersRef.current = phases.slice(1).map((phase, index) => (
      window.setTimeout(() => setGenerationPhase(phase), index === 0 ? 2600 : 7600)
    ));
  }

  async function copyPrompt() {
    if (!promptPreview) return;
    setError("");
    try {
      await navigator.clipboard.writeText(promptPreview);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = promptPreview;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (!copied) {
        setError("Nao foi possivel copiar automaticamente. Selecione o preview do prompt e copie manualmente.");
        return;
      }
    }
    setNotice("Prompt copiado.");
    window.setTimeout(() => setNotice(""), 1600);
  }

  async function saveSettings() {
    setSavingSettings(true);
    setError("");
    try {
      const saved = await api("/api/settings", {
        method: "POST",
        body: JSON.stringify({
          ...settingsDraft,
          defaultNegativePrompt: negativePrompt,
          generation
        })
      });
      setSettings(saved);
      setSettingsDraft(saved);
      setSdStatus(await api("/api/stable-diffusion/status"));
      await refreshCharacters();
      setNotice("Configuracoes salvas.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingSettings(false);
    }
  }

  async function refreshSdStatus() {
    setError("");
    try {
      setSdStatus(await api("/api/stable-diffusion/status"));
      setNotice("Status atualizado.");
      window.setTimeout(() => setNotice(""), 1600);
    } catch (err) {
      setError(err.message);
    }
  }

  async function generate() {
    setBusy(true);
    startGenerationPhases();
    setError("");
    setNotice("");
    try {
      const entry = await api("/api/generate", {
        method: "POST",
        timeoutMs: GENERATION_API_TIMEOUT_MS,
        body: JSON.stringify({
          characterId: selectedId,
          weight: selectedWeight,
          positivePrompt,
          negativePrompt,
          generation
        })
      });
      setCurrentImage(entry);
      setHistory((items) => [entry, ...items.filter((item) => item.id !== entry.id)].slice(0, 60));
      setNotice("Imagem gerada.");
    } catch (err) {
      api("/api/stable-diffusion/status").then(setSdStatus).catch(() => {});
      refreshCharacters().catch(() => {});
      setError(err.message);
    } finally {
      clearGenerationPhaseTimers();
      setGenerationPhase("");
      setBusy(false);
    }
  }

  function updateDraft(key, value) {
    setSettingsDraft((draft) => ({ ...draft, [key]: value }));
  }

  return (
    <div className="app-shell">
      <aside className="pane character-pane">
        <div className="pane-title">
          <div>
            <span className="eyebrow">Anime Image Generator</span>
            <h1>Personagens</h1>
          </div>
          <button className="icon-button" title="Atualizar lista" onClick={() => refreshCharacters().catch((err) => setError(err.message))}>
            <RefreshCcw size={18} />
          </button>
        </div>

        <div className="selected-preview">
          {selectedCharacter && <img src={selectedCharacter.preview} alt={selectedCharacter.name} />}
        </div>

        <div className="selected-block">
          <div className="selected-heading">
            <div>
              <span className="muted">Selecionado</span>
              <h2>{selectedCharacter?.name || "Carregando"}</h2>
            </div>
            <span className={`status-pill ${statusCopy(selectedStatus)}`}>
              {selectedStatus?.status === "ready" || selectedStatus?.status === "completed" ? <CheckCircle2 size={15} /> : null}
              {statusCopy(selectedStatus)}
            </span>
          </div>

          <label className="slider-label" htmlFor="weight-slider">
            Peso LoRA
            <input
              className="weight-number"
              type="number"
              min={selectedCharacter?.weightMin ?? 0.1}
              max={selectedCharacter?.weightMax ?? 1.2}
              step="0.05"
              value={selectedWeight}
              onChange={(event) => updateSelectedWeight(event.target.value)}
              aria-label="Peso LoRA numerico"
            />
          </label>
          <input
            id="weight-slider"
            type="range"
            min={selectedCharacter?.weightMin ?? 0.1}
            max={selectedCharacter?.weightMax ?? 1.2}
            step="0.05"
            value={selectedWeight}
            onInput={(event) => updateSelectedWeight(event.target.value)}
            onChange={(event) => updateSelectedWeight(event.target.value)}
          />
          <Progress status={selectedStatus} />
          <p className="download-note">
            {selectedStatus?.error || selectedStatus?.message || `Arquivo: ${selectedCharacter?.fileName || ""}`}
            {selectedStatus?.loadedBytes ? ` (${formatBytes(selectedStatus.loadedBytes)})` : ""}
          </p>
        </div>

        <div className="character-list" role="radiogroup" aria-label="Lista de personagens">
          {characters.map((character) => {
            const status = character.loraStatus;
            const active = character.id === selectedId;
            return (
              <button
                key={character.id}
                className={`character-card ${active ? "active" : ""}`}
                style={{ "--accent": character.accent }}
                onClick={() => selectCharacter(character.id)}
                role="radio"
                aria-checked={active}
              >
                <img src={character.preview} alt="" />
                <span>
                  <strong>{character.name}</strong>
                  <small>{character.fileName}</small>
                </span>
                <em>{statusCopy(status)}</em>
              </button>
            );
          })}
        </div>
      </aside>

      <main className="pane stage-pane">
        <div className="stage-head">
          <div>
            <span className="eyebrow">SDXL + Pony V6 XL</span>
            <h1>Imagem gerada</h1>
          </div>
          <button className="primary-button" disabled={!canGenerate} onClick={generate}>
            {busy ? <Loader2 className="spin" size={18} /> : <WandSparkles size={18} />}
            {generateButtonLabel}
          </button>
        </div>

        <div className={`generation-status ${busy ? "active" : ""}`}>
          {busy ? <Loader2 className="spin" size={16} /> : <Sparkles size={16} />}
          {generationStateText}
        </div>

        <section className={`image-stage ${busy ? "is-generating" : ""}`} aria-busy={busy}>
          {currentImage ? (
            <img src={currentImage.imageUrl} alt={`Geracao ${currentImage.characterName}`} />
          ) : (
            <div className="empty-stage">
              <Sparkles size={34} />
              <strong>{emptyStageTitle}</strong>
              <span>{generationStateText}</span>
            </div>
          )}
          {busy && (
            <div className="generation-overlay">
              <Loader2 className="spin" size={28} />
              <strong>{generationPhase || "Gerando imagem..."}</strong>
              <span>O resultado aparece aqui assim que o Stable Diffusion responder.</span>
            </div>
          )}
        </section>

        <section className="history-panel">
          <div className="section-title">
            <h2>Historico</h2>
            <span>{history.length} itens</span>
          </div>
          <div className="history-grid">
            {history.map((item) => (
              <button key={item.id} className="history-item" onClick={() => setCurrentImage(item)} title={item.prompt}>
                <img src={item.imageUrl} alt={item.characterName} />
                <span>{item.characterName}{item.seed !== undefined ? ` #${item.seed}` : ""}</span>
              </button>
            ))}
            {!history.length && (
              <div className="history-empty">
                As proximas imagens geradas ficam salvas aqui.
              </div>
            )}
          </div>
        </section>
      </main>

      <aside className="pane control-pane">
        <div className="pane-title compact">
          <div>
            <span className="eyebrow">Controle</span>
            <h1>Prompt</h1>
          </div>
          <button className="icon-button" title="Copiar prompt" onClick={copyPrompt} disabled={!promptPreview}>
            <Clipboard size={18} />
          </button>
        </div>

        {error && (
          <div className="notice error">
            <AlertTriangle size={17} />
            {error}
          </div>
        )}
        {notice && (
          <div className="notice ok">
            <CheckCircle2 size={17} />
            {notice}
          </div>
        )}

          <label className="field-label">
            Prompt positivo
            <textarea value={positivePrompt} onChange={(event) => setPositivePrompt(event.target.value)} rows={5} />
          </label>

        <label className="field-label">
          Prompt negativo
          <textarea value={negativePrompt} onChange={(event) => setNegativePrompt(event.target.value)} rows={4} />
        </label>

        <div className="prompt-preview">
          <div className="section-title">
            <h2>Preview final</h2>
            <button className="text-button" onClick={copyPrompt}>
              <Clipboard size={15} />
              Copiar
            </button>
          </div>
          <p>{promptPreview || "Selecione um personagem."}</p>
        </div>

        <div className="settings-block">
          <div className="section-title">
            <h2>Configuracoes</h2>
            <SlidersHorizontal size={17} />
          </div>
          <div className="mode-grid" role="radiogroup" aria-label="Modo de geracao">
            {PIPELINE_MODES.map((mode) => {
              const modeDisabled = mode.id === "tiled" && !ultraModeAvailable;
              return (
                <button
                  key={mode.id}
                  type="button"
                  className={`mode-card ${generation.pipelineMode === mode.id ? "active" : ""}`}
                  onClick={() => selectPipelineMode(mode.id)}
                  role="radio"
                  aria-checked={generation.pipelineMode === mode.id}
                  disabled={modeDisabled}
                  title={modeDisabled ? "Instale e ative a extensao MultiDiffusion/Tiled no AUTOMATIC1111." : mode.title}
                >
                  <strong>{mode.title}</strong>
                  <span>{mode.description}</span>
                </button>
              );
            })}
          </div>
          <div className="pipeline-summary">
            <Sparkles size={15} />
            {pipelineSummary(generation, sdStatus)}
          </div>
          {tiledExtensionMessage && (
            <div className="extension-warning">
              <AlertTriangle size={15} />
              {tiledExtensionMessage}
            </div>
          )}
          <div className="number-grid">
            <label>
              Largura final
              <input type="number" min="512" max="1024" step="64" value={generation.width ?? INITIAL_GENERATION.width} onChange={(event) => updateGeneration("width", Number(event.target.value))} />
            </label>
            <label>
              Altura final
              <input type="number" min="512" max="1024" step="64" value={generation.height ?? INITIAL_GENERATION.height} onChange={(event) => updateGeneration("height", Number(event.target.value))} />
            </label>
            <label>
              Steps base
              <input type="number" min="20" max="30" value={generation.steps ?? INITIAL_GENERATION.steps} onChange={(event) => updateGeneration("steps", Number(event.target.value))} />
            </label>
            <label>
              CFG
              <input type="number" min="5" max="7" step="0.5" value={generation.cfgScale ?? INITIAL_GENERATION.cfgScale} onChange={(event) => updateGeneration("cfgScale", Number(event.target.value))} />
            </label>
            <label>
              Upscale
              <input type="number" min="1.5" max="2" step="0.5" value={generation.hiresScale ?? INITIAL_GENERATION.hiresScale} onChange={(event) => updateGeneration("hiresScale", Number(event.target.value))} />
            </label>
            <label>
              Denoising
              <input type="number" min="0.3" max="0.5" step="0.05" value={generation.denoisingStrength ?? INITIAL_GENERATION.denoisingStrength} onChange={(event) => updateGeneration("denoisingStrength", Number(event.target.value))} />
            </label>
          </div>
          <label className="field-label compact-field">
            Sampler
            <input value={generation.sampler ?? INITIAL_GENERATION.sampler} onChange={(event) => updateGeneration("sampler", event.target.value)} />
          </label>
          <label className="field-label compact-field">
            Scheduler
            <input value={generation.scheduler ?? INITIAL_GENERATION.scheduler} onChange={(event) => updateGeneration("scheduler", event.target.value)} />
          </label>
          <label className="field-label compact-field">
            Clip Skip
            <input type="number" min="1" max="12" value={generation.clipSkip ?? INITIAL_GENERATION.clipSkip} onChange={(event) => updateGeneration("clipSkip", Number(event.target.value))} />
          </label>
          <label className="field-label compact-field">
            Seed
            <input type="number" value={generation.seed ?? INITIAL_GENERATION.seed} onChange={(event) => updateGeneration("seed", Number(event.target.value))} />
          </label>
        </div>

        <div className="backend-block">
          <div className="section-title">
            <h2>Backend local</h2>
            <div className="button-row">
              <button className="text-button" onClick={refreshSdStatus}>
                <RefreshCcw size={15} />
                Testar
              </button>
              <button className="text-button" onClick={saveSettings} disabled={savingSettings || !settingsDraft}>
                {savingSettings ? <Loader2 className="spin" size={15} /> : <Save size={15} />}
                Salvar
              </button>
            </div>
          </div>
          <label className="field-label compact-field">
            API AUTOMATIC1111
            <input value={settingsDraft?.stableDiffusionApiUrl || ""} onChange={(event) => updateDraft("stableDiffusionApiUrl", event.target.value)} />
          </label>
          <label className="field-label compact-field">
            Modelo base
            <input value={settingsDraft?.modelPath || ""} onChange={(event) => updateDraft("modelPath", event.target.value)} />
          </label>
          <label className="field-label compact-field">
            Pasta LoRA
            <input value={settingsDraft?.loraDirectory || ""} onChange={(event) => updateDraft("loraDirectory", event.target.value)} />
          </label>
          <div className="local-status">
            <FolderOpen size={16} />
            LoRAs locais em {settings?.loraDirectory || "LoRas"}
          </div>
          <div className={`local-status ${sdStatus?.connected ? "ok-text" : "bad-text"}`}>
            {sdStatus?.connected ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            {sdStatus?.connected ? "Stable Diffusion conectado" : "Stable Diffusion desconectado"}
          </div>
          {sdStatus?.connected && (
            <div className={`local-status ${ponyAvailable ? "ok-text" : "bad-text"}`}>
              {ponyAvailable ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              {ponyAvailable
                ? ponyActive
                  ? "Pony Diffusion V6 XL ativo"
                  : "Pony Diffusion V6 XL sera ativado ao gerar"
                : "Pony Diffusion V6 XL nao encontrado"}
            </div>
          )}
          <div className={`local-status ${tiledVaeAvailable ? "ok-text" : "bad-text"}`}>
            {tiledVaeAvailable ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            {tiledVaeAvailable ? "Tiled VAE detectado" : "Tiled VAE nao detectado"}
          </div>
          <div className={`local-status ${tiledDiffusionAvailable ? "ok-text" : "bad-text"}`}>
            {tiledDiffusionAvailable ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            {tiledDiffusionAvailable ? "Tiled Diffusion detectado" : "Tiled Diffusion nao detectado"}
          </div>
          {sdStatus && !sdStatus.modelFileExists && (
            <div className="local-status bad-text">
              <AlertTriangle size={16} />
              Modelo base nao encontrado no caminho configurado
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
