# ToneCanvas

**See and repaint how your characters sound.**

ToneCanvas is a writing interface for revising **character voice** in long-form fiction.
It paints the tone of every line of dialogue onto the manuscript as a **watercolor wash**.
When a character's voice drifts, you see a change in color instead of having to reread the whole book to notice it.
You can then pick up a tone, adjust it on a palette, and brush it back onto the text.

<p align="center">
  <img src="docs/figures/app-editor.png" alt="ToneCanvas editor: dialogue lines painted with watercolor washes, the Tone Palette, and the Character Layer" width="100%">
</p>

## Why

Keeping a character's voice consistent is hard to check.
Their lines are scattered across hundreds of pages, and a gradual shift (a cold character who suddenly gets wordy, a formal one who slips into slang) only shows up if you remember how they sounded fifty pages ago.
Asking a chatbot to "make this sound colder" usually changes formality, warmth, and directness all at once, with no way to say which one you meant.

ToneCanvas makes tone something you can **see**, **point at one dimension of**, and **reuse**:

- **See it.** Every line of dialogue carries a watercolor wash whose color encodes its tone. A shift in voice is a shift in color.
- **Adjust one dimension at a time.** Tone is split into seven sliders, so you can make a line warmer without also making it more formal.
- **Keep it.** Each character's voice notes, saved tones, and name variants stay next to the manuscript and are applied to every rewrite.

## Features

### Watercolor canvas

Each line of dialogue gets a wash that mixes pigments for its tone. The speaker's icon sits on the left, so you can follow who is talking and how.
Narration stays unpainted so that the dialogue stands out.

<p align="center">
  <img src="docs/figures/watercolor_polite-blue.png" alt="polite tone" height="56">
  <img src="docs/figures/watercolor_warm-playful-mix.png" alt="warm and playful tone" height="56">
  <img src="docs/figures/watercolor_cold-formal-mix.png" alt="cold and formal tone" height="56">
  <img src="docs/figures/watercolor_direct-intense-mix.png" alt="direct and intense tone" height="56">
  <img src="docs/figures/watercolor_neutral-balanced.png" alt="neutral tone" height="56">
  <br><sub>Washes for different tone mixes: polite, warm and playful, cold and formal, direct and intense, neutral</sub>
</p>

### Tone Palette

<img src="docs/figures/tone-palette.png" alt="Tone Palette with seven sliders, water bucket, blended color, and preview sentence" align="right" width="48%">

Tone is decomposed into seven bipolar dimensions:

| Pigment | Dimension |
| --- | --- |
| Red | Cold – Warm |
| Orange | Serious – Playful |
| Yellow | Calm – Intense |
| Green | Indirect – Direct |
| Blue | Blunt – Polite |
| Indigo | Casual – Formal |
| Violet | Hesitant – Assertive |

- **Sliders** show the tone of the selected line, and you drag them to set the tone a rewrite should have.
- **The water bucket** dilutes the tone, pulling every dimension toward neutral.
- **The preview** rewrites the character's reference sentence at the current slider values, so you can hear the tone before you apply it.
- **Tone Chips** save the current slider state under a name (for example "cold monologue") so you can reapply a character's typical tones in one click.

<br clear="right">

### Painting tools

| Tool | Key | What it does |
| --- | --- | --- |
| **Select** | `V` | Click a line to inspect its tone and speaker. |
| **Brush** | `B` | Drag over lines to rewrite them in the palette's tone. Each change appears as an inline diff that you accept or reject. |
| **Spoid** | `I` | Pick up a line's tone and load it onto the palette, to compare it with another line or save it as a Tone Chip. |
| **Sponge** | `S` | Smooth the tone across adjacent lines, for example to soften an abrupt transition. |
| **Stamp** | `T` | Select a name or term to see every variant form, how often each appears, which speaker uses which form, and a consistency score. Step through each occurrence and keep it or replace it. |

### Character Layer

Each character has a layer with:

- **Character Brief:** age, description, how they address others, and voice notes. The brief is included in every rewrite, so you never have to restate the character's register.
- **Tone Presets:** the character's saved Tone Chips.
- **Stamp Terms:** the name and term variants tracked for that character.
- **Eye and focus buttons:** show or hide one character's washes, or gather all of their lines into one view.

## How it works

<p align="center">
  <img src="docs/figures/pipeline.png" alt="ToneCanvas pipeline: preprocessing, canvas and layers, interaction tools, user iteration" width="100%">
</p>

1. **Preprocessing.** A language model splits the manuscript into blocks, labels each as dialogue, thought, or narration, assigns speakers, and scores each block on the tone dimensions. It also builds character profiles and groups variant forms of names and recurring terms.
2. **Canvas and layers.** Dialogue blocks are painted with their tone. Characters, their briefs, and the term variants fill the Character Layer.
3. **Interaction tools.** Each tool invocation is compiled into one prompt from four parts: the target tone vector from the palette, the speaker's Character Brief, any Stamp terms that occur in the selected text, and an example of the character's reference sentence at the target tone (the same rewrite shown in the palette preview).
4. **Review.** The model returns a rewrite (Brush, Sponge) or replacement suggestions (Stamp). Every change is shown inline and applied only when you accept it.

Term statistics for the Stamp (counts, per-speaker forms, consistency score) are computed locally. Only the short usage comment is generated by the model.

<details>
<summary><b>Language model calls</b></summary>

| Call | Used by | Default model |
| --- | --- | --- |
| Preprocessing | Opening or analyzing a manuscript | `gpt-5.4` |
| Tone rewrite | Brush, Sponge, palette preview | `gpt-5.4-nano` |
| Variant suggestion | Stamp, while you review each occurrence | `gpt-5.4-nano` |
| Variant search | Stamp, when you select a new term | `gpt-5.4-mini` |
| Usage comment | Stamp summary | `gpt-5.4-mini` |
| Tone Chip naming | Saving a Tone Chip | `gpt-5.4-nano` |

The prompts live in `lib/extraction-prompts.ts`, `lib/tone-rewrite-api.ts`, and `lib/stencil-*.ts`.

</details>

## Getting started

**Requirements:** Node.js 18 or later. An OpenAI API key is needed only for rewrites and for analyzing your own text.

```bash
git clone https://github.com/hanaisreal/tonecanvas.git
cd tonecanvas
npm install
npm run dev
```

Open <http://localhost:3000>.
The *Alice in Wonderland* sample opens right away at the tea-party dialogue, and a short tutorial walks you through the screen.
The sample ships with a precomputed analysis, so you can explore it without an API key.

### Interactive tutorial

<p align="center">
  <img src="docs/figures/app-tutorial.png" alt="Interactive tutorial highlighting the manuscript with a Next button" width="80%">
</p>

On your first visit, an on-screen tutorial highlights each part of the interface in eight steps.
Use **Next** and **Back** (or the arrow keys) to move through it.
You can replay it from **?** → *Start the interactive tutorial*, which also opens a short written guide.

### Your own manuscript

The header works like a document editor:

| Button | What it does |
| --- | --- |
| **New** | Opens a blank page in the editor. Type or paste your text directly. |
| **Import** | Loads a `.txt` or `.md` file into the editor. |
| **Analyze** | Detects who is speaking, adds character icons, and paints each line's tone. Needs an OpenAI API key. |
| **?** | Short guide and the interactive tutorial. |
| **Gear** | Settings, where you add your OpenAI API key. |

<table>
  <tr>
    <td width="50%"><img src="docs/figures/app-new-manuscript.png" alt="A blank manuscript ready for typing or pasting"></td>
    <td width="50%"><img src="docs/figures/app-settings.png" alt="Settings dialog for the OpenAI API key"></td>
  </tr>
  <tr>
    <td align="center"><sub>New: a blank page with all tools ready</sub></td>
    <td align="center"><sub>Settings: add your OpenAI API key</sub></td>
  </tr>
</table>

### API key

Add an OpenAI API key in one of two ways:

- Click the **gear icon** in the header and paste your key. It is kept only in your browser's localStorage.
- Or copy `.env.example` to `.env.local` and set `VITE_OPENAI_API_KEY`.

| Variable | Description |
| --- | --- |
| `VITE_AI_PROVIDER` | `openai` (default) or `gemini` |
| `VITE_OPENAI_API_KEY` | OpenAI API key |
| `VITE_OPENAI_MODEL` | Optional. Overrides the default model for story-level analysis |
| `VITE_GEMINI_API_KEY` | Gemini API key, used when `VITE_AI_PROVIDER=gemini` |

> [!WARNING]
> ToneCanvas is meant to run locally. The dev server proxies OpenAI calls through `/openai-proxy`, and Vite bundles `VITE_*` variables into the client code.
> Do not deploy a production build that contains your real API key.

### Study mode

Open <http://localhost:3000/?study> to run the study setup.
It asks for a participant ID first and records interactions during each task.
When a task ends, the app downloads an interaction log (`log_<id>_<task>_<time>.txt`) to your machine.
Nothing is uploaded anywhere except the language model calls.

## Project structure

```
components/   UI: watercolor editor, palette, character layer, Stamp, dialogs, tutorial
engine/       watercolor rendering engine (pigment mixing, bleed, paper texture)
renderers/    canvas renderers for washes and stamp shapes
lib/          preprocessing pipeline, prompts, tone rewrite, Stamp analysis, API key handling
services/     language model provider wrappers and text parsing
store/        Zustand stores
samples/      sample text with its precomputed analysis
docs/figures/ README figures
```

Built with React, TypeScript, Vite, Zustand, and the HTML canvas.

## Sample text

The bundled sample is Chapter VII, "A Mad Tea-Party", of Lewis Carroll's *Alice's Adventures in Wonderland* (public domain).
