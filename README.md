# Anime Image Generator

A local web interface for generating anime-style images with AUTOMATIC1111, Pony Diffusion V6 XL, SDXL-compatible LoRAs, Hi-Res Fix, and optional tiled generation for low-VRAM machines.

This repository contains the website and backend code only. It does not include Stable Diffusion checkpoints, LoRA files, generated images, personal configuration files, or AUTOMATIC1111 itself.

## What You Get In This Repository

- React/Vite frontend
- Node.js/Express backend
- Character system powered by `characters.json`
- Local LoRA detection
- Prompt builder for Pony/SDXL LoRAs
- Low-VRAM generation pipeline with Hi-Res Fix
- Optional Ultra Light Mode for Tiled Diffusion
- Local image history support
- Example configuration files

## What Is Not Included

The following files are intentionally not included because they are large, machine-specific, generated locally, or sensitive:

| Missing item | Why it is not included | What you need to do |
| --- | --- | --- |
| `ponyDiffusionV6XL.safetensors` | Large checkpoint file | Download it yourself and place it in `models/Stable-diffusion/` |
| LoRA files | Large character model files | Place your LoRAs in `LoRas/` |
| AUTOMATIC1111 WebUI | External Stable Diffusion app | Install it separately and run it with `--api` |
| `config/app.config.json` | Local machine paths/settings | Create it from `config/app.config.example.json` or let the app generate it |
| `.env` | Local environment settings | Create it from `.env.example` |
| `outputs/` images | Generated content | Generated automatically while using the app |
| `data/` history files | Local app history | Generated automatically while using the app |
| `node_modules/` | Installed dependencies | Created by `npm install` |

## Features

- Modern three-panel image generation dashboard
- Character cards with preview image, LoRA status, and weight slider
- One active LoRA per generation
- Automatic prompt assembly with LoRA, trigger word, character tags, and quality tags
- Editable positive and negative prompts
- Character-specific generation presets
- Pony Diffusion V6 XL enforced as the default checkpoint
- Automatic validation of the active AUTOMATIC1111 checkpoint
- Hi-Res Fix pipeline to avoid direct high-resolution generation
- Tiled VAE support in Light Mode when the extension is available
- Tiled Diffusion support in Ultra Light Mode when the extension is available
- Automatic upscaler validation with safe fallbacks
- Local generation history
- Clear status messages for missing LoRAs, missing checkpoints, API errors, and long generations

## Technologies Used

- React 19
- Vite
- Node.js
- Express
- Lucide React
- AUTOMATIC1111 Stable Diffusion WebUI API
- Pony Diffusion V6 XL / SDXL-compatible checkpoints

## Project Structure

```text
anime-image-generator/
  backend/src/                 Express API and Stable Diffusion integration
  frontend/src/                React application
  frontend/public/             Static frontend assets
  config/app.config.example.json
  characters.json              Character, LoRA, trigger, tag, and preset definitions
  LoRas/                       Local LoRA folder, ignored by Git
  models/Stable-diffusion/     Local checkpoint folder, ignored by Git
  outputs/                     Generated images, ignored by Git
  data/                        Local history data, ignored by Git
```

## Requirements

- Windows, Linux, or macOS
- Node.js 20 or newer
- npm
- Python 3.10.x for AUTOMATIC1111
- Git for installing AUTOMATIC1111
- AUTOMATIC1111 Stable Diffusion WebUI running locally with API enabled
- Pony Diffusion V6 XL checkpoint
- Character LoRA files for the characters you want to use

## Quick Start

1. Clone this repository.

```bash
git clone https://github.com/Yuyusukii/anime-image-generator.git
cd anime-image-generator
```

2. Install the website dependencies.

```bash
npm install
```

3. Create your local environment file.

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

4. Add the Pony Diffusion V6 XL checkpoint.

Expected default path:

```text
models/Stable-diffusion/ponyDiffusionV6XL.safetensors
```

If your checkpoint is somewhere else, update the path in the app settings panel or in `config/app.config.json`.

5. Add your LoRA files.

Expected default folder:

```text
LoRas/
```

The initial character library expects:

```text
LoRas/frieren.safetensors
LoRas/makima.safetensors
```

If a LoRA is missing, the character still appears in the UI, but generation is blocked for that character until the file exists.

6. Start AUTOMATIC1111 with API enabled.

7. Start this app.

```bash
npm run dev
```

8. Open the website:

```text
http://127.0.0.1:5173
```

## AUTOMATIC1111 Setup

This project needs AUTOMATIC1111 running separately. The backend talks to it through the local API.

Recommended default URL:

```text
http://127.0.0.1:7860
```

Start AUTOMATIC1111 with API enabled. A typical `webui-user.bat` configuration looks like this:

```bat
set COMMANDLINE_ARGS=--api --lora-dir "C:\path\to\anime-image-generator\LoRas"
```

Then run:

```bat
webui-user.bat
```

After it starts, confirm that AUTOMATIC1111 is available at:

```text
http://127.0.0.1:7860
```

The app checks the active checkpoint before generation. If Pony Diffusion V6 XL is available but not active, the backend attempts to switch to:

```text
ponyDiffusionV6XL.safetensors
```

SDXL Base is not selected automatically by this app.

## Local Configuration

The app creates `config/app.config.json` automatically on first run. This file is ignored by Git because it can contain local machine paths.

You can also create it manually:

```bash
cp config/app.config.example.json config/app.config.json
```

On Windows PowerShell:

```powershell
Copy-Item config/app.config.example.json config/app.config.json
```

Default settings:

```text
AUTOMATIC1111 API: http://127.0.0.1:7860
Backend API:       http://127.0.0.1:8787
Frontend:          http://127.0.0.1:5173
Checkpoint path:   models/Stable-diffusion/ponyDiffusionV6XL.safetensors
LoRA folder:       LoRas
Outputs folder:    outputs
```

## Character And LoRA Setup

Characters are defined in `characters.json`.

Each character includes:

- Display name
- Preview image
- Expected LoRA filename
- Default LoRA weight
- Trigger word
- Automatic tags
- Negative prompt
- Recommended generation settings

The default characters are:

| Character | Required LoRA file | Default weight | Trigger word |
| --- | --- | --- | --- |
| Frieren | `LoRas/frieren.safetensors` | `0.85` | `frieren` |
| Makima | `LoRas/makima.safetensors` | `0.9` | `makima` |

The app does not download LoRAs automatically. You must provide the files yourself.

Final prompt format:

```text
<lora:lora_file_name_without_extension:weight>, trigger, character tags, quality tags, user prompt
```

Example:

```text
<lora:frieren:0.85>, frieren, white hair, elf ears, green eyes, masterpiece, best quality, high detail, forest background
```

## Generation Modes

The app avoids heavy direct high-resolution generation by default.

| Mode | Behavior | Best for |
| --- | --- | --- |
| Normal | Standard generation parameters | Faster tests or lower target resolution |
| Light | Base generation plus Hi-Res Fix | Recommended default |
| Ultra Light | Tiled Diffusion plus Tiled VAE when available | Low-VRAM GPUs |

Light Mode uses a lower-cost base generation and then refines with Hi-Res Fix.

Ultra Light Mode requires the MultiDiffusion extension for AUTOMATIC1111. If the extension is missing, the UI disables Ultra Light Mode and shows a warning.

## Optional Tiled Generation

For low-VRAM systems, install the MultiDiffusion extension for AUTOMATIC1111:

```text
https://github.com/pkuliyi2015/multidiffusion-upscaler-for-automatic1111
```

Install it inside:

```text
stable-diffusion-webui/extensions/multidiffusion-upscaler-for-automatic1111
```

Restart AUTOMATIC1111 after installation.

After restarting, the app detects:

- Tiled VAE: used in Light Mode when available
- Tiled Diffusion: used only in Ultra Light Mode

## Running Locally

Start backend and frontend together:

```bash
npm run dev
```

Start only the backend:

```bash
npm run server
```

Start only the frontend:

```bash
npm run client
```

Create a production frontend build:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

## Environment Variables

Create `.env` from `.env.example`.

```text
PORT=8787
```

## First Generation Checklist

Before clicking Generate, make sure:

- AUTOMATIC1111 is open at `http://127.0.0.1:7860`
- AUTOMATIC1111 was started with `--api`
- Pony Diffusion V6 XL exists at the configured model path
- The selected character LoRA exists in `LoRas/`
- The backend is running at `http://127.0.0.1:8787`
- The frontend is open at `http://127.0.0.1:5173`

If generation fails, check the message shown in the UI and the backend terminal logs.

## Common Problems

### The site says the LoRA is missing

Put the required `.safetensors` file in `LoRas/` or update the LoRA folder path in the app settings.

### The site cannot connect to Stable Diffusion

Start AUTOMATIC1111 and make sure it is running with `--api` at `http://127.0.0.1:7860`.

### Pony Diffusion is not found

Place `ponyDiffusionV6XL.safetensors` in `models/Stable-diffusion/` or update the configured model path.

### Ultra Light Mode is disabled

Install the MultiDiffusion extension in AUTOMATIC1111 and restart the WebUI.

### Hi-Res Fix fails because of an upscaler

The backend asks AUTOMATIC1111 for available upscalers before generation. If the configured upscaler does not exist, it falls back to a safe option such as `Latent`.

## Screenshots

Add screenshots here after cloning the project and generating your first images.

```text
docs/screenshots/dashboard.png
docs/screenshots/generation-history.png
```

## Files Ignored By Git

The following paths are ignored intentionally:

- `node_modules/`
- `frontend/dist/`
- `.env`
- `.env.local`
- `.env.*.local`
- `config/app.config.json`
- `LoRas/*`
- `models/**/*.safetensors`
- `models/**/*.ckpt`
- `models/**/*.pt`
- `models/**/*.pth`
- `models/**/*.bin`
- `models/**/*.onnx`
- `outputs/*`
- `data/*`
- `logs/`
- `*.log`

This keeps the repository small, safe, and easy to clone.

## Credits

- AUTOMATIC1111 Stable Diffusion WebUI
- Pony Diffusion V6 XL
- MultiDiffusion Upscaler for AUTOMATIC1111
- React, Vite, Express, and Lucide

## License

MIT. See [LICENSE](LICENSE) for details.
