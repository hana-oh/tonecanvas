# ToneCanvas

ToneCanvas is an interactive writing interface for revising **character tone** in long-form fiction.
Writers often have to reread a whole manuscript to check whether each character still sounds like themselves.
ToneCanvas paints the tone of every line onto the text as a persistent **watercolor gradient**, so changes in a character's voice can be seen, compared, and adjusted inside the editor.

<p align="center">
  <img src="docs/figures/tone-palette.png" alt="Tone Palette and Character Layer next to a watercolor-annotated manuscript" width="85%">
</p>

## Features

- **Watercolor overlay.** Each dialogue or narration block gets a watercolor wash whose color mixes the block's tone values. Tone shifts across a chapter show up as shifts in color.
- **Tone Palette.** Tone is split into seven adjustable dimensions: Cold–Warm, Serious–Playful, Calm–Intense, Indirect–Direct, Blunt–Polite, Casual–Formal, and Hesitant–Assertive. A live preview rewrites a reference sentence as you move the sliders.
- **Painting tools.**
  - **Spoid** picks up the tone of an existing line.
  - **Brush** applies a target tone to a line and asks the LLM for a rewrite.
  - **Sponge** softens or removes tone.
  - **Stamp** replaces a term or name variant across the text.
- **Character Layer.** Character profiles, saved tone presets, and term variants stay next to the manuscript. You can filter the view to a single character.

<p align="center">
  <img src="docs/figures/watercolor_polite-blue.png" alt="polite tone" height="60">
  <img src="docs/figures/watercolor_warm-playful-mix.png" alt="warm and playful tone" height="60">
  <img src="docs/figures/watercolor_cold-formal-mix.png" alt="cold and formal tone" height="60">
  <img src="docs/figures/watercolor_direct-intense-mix.png" alt="direct and intense tone" height="60">
  <img src="docs/figures/watercolor_neutral-balanced.png" alt="neutral tone" height="60">
  <br><sub>Watercolor washes for different tone mixes</sub>
</p>

## How it works

<p align="center">
  <img src="docs/figures/pipeline.png" alt="ToneCanvas pipeline: preprocessing, canvas and layers, interaction tools, user iteration" width="100%">
</p>

1. **Preprocessing.** An LLM splits the narrative text into dialogue and narration blocks, assigns speakers, scores each block on the tone dimensions, and extracts characters and recurring terms.
2. **Canvas & layers.** The blocks are rendered on the canvas with watercolor tones. Characters and terms populate the Character Layer.
3. **Interaction tools.** Spoid, Brush, Sponge, and Stamp send a target tone, a character brief, a demo rewrite, and stamp terms to a prompt composer.
4. **User iteration.** The LLM returns a rewrite (tone path) or a term replacement (stencil path). The writer accepts or rejects it, and the canvas and layers update.

## Getting started

**Requirements:** Node.js 18 or later. An OpenAI API key is needed only for live rewrites.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The *Alice in Wonderland* sample opens right away, starting at the tea-party dialogue.

The sample ships with a precomputed extraction, so you can browse it without an API key.
For live rewrites, re-extraction, or your own text, add an OpenAI API key in one of two ways:

- Click the **gear icon** (Settings) in the header and paste your key. It is kept only in your browser's localStorage.
- Or copy `.env.example` to `.env.local` and set `VITE_OPENAI_API_KEY`.

### Environment variables

| Variable | Description |
| --- | --- |
| `VITE_AI_PROVIDER` | `openai` (default) or `gemini` |
| `VITE_OPENAI_API_KEY` | OpenAI API key |
| `VITE_OPENAI_MODEL` | Optional. Overrides the default OpenAI model |
| `VITE_GEMINI_API_KEY` | Gemini API key, used when `VITE_AI_PROVIDER=gemini` |

> [!WARNING]
> Vite bundles `VITE_*` variables into the client code.
> ToneCanvas is meant to run locally, and the dev server proxies OpenAI calls through `/openai-proxy`.
> Do not deploy a production build that contains your real API key.

## Using the app

1. The app opens on the *Alice in Wonderland* sample, and an on-screen tutorial walks you through the interface. Click **Next** to move through it. You can replay it any time from **?** → *Start the interactive tutorial*.
2. Select a line to see its tone on the palette. Then use the tools in the left toolbar to repaint it.
3. Dialogue lines show the speaker's icon on the left.

### Your own manuscript

The header works like a document editor:

| Button | What it does |
| --- | --- |
| **New** | Opens a blank page in the editor. Type or paste your text directly. |
| **Import** | Loads a `.txt` or `.md` file into the editor. |
| **Analyze** | Detects who is speaking, adds character icons, and paints each line's tone. Needs an OpenAI API key. |
| **?** | Short guide and the interactive tutorial. |
| **Gear** | Settings, where you add your OpenAI API key. |

### Study mode

Open <http://localhost:3000/?study> to run the study setup.
It asks for a participant ID first, and it records interactions during each task.
When a task ends, the app downloads an interaction log (`log_<id>_<task>_<time>.txt`) to your machine.
Nothing is uploaded anywhere except the LLM API calls.

## Project structure

```
components/   UI: watercolor editor, palette, character layer, stencil/stamp, experiment screens
engine/       watercolor rendering engine (pigment mixing, bleed, paper texture)
renderers/    canvas renderers for washes and stencil shapes
lib/          LLM extraction pipeline, prompts, tone rewrite, stencil search, interaction logger
services/     LLM provider wrappers (OpenAI / Gemini) and text parsing
store/        Zustand stores
samples/      sample texts and precomputed extractions
docs/figures/ README figures
```

## Sample text

The bundled sample is Chapter VII, "A Mad Tea-Party", of Lewis Carroll's *Alice's Adventures in Wonderland* (public domain).
