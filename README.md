# Strata: A CSS-like language for 3D scenes

<img width="100%" src='docs/demo.gif'/>

**A deterministic, human-readable selector language for editing and versioning 3D scenes. Sovereign, browser-native, no build. Optional AI that stays within bounds.**

**[About](https://tejaswigowda.com/strata-editor/about/) · [Paper](https://arxiv.org/abs/2608.28950) · [3DOM](https://github.com/tejaswigowda/3dom)**

**The language is the workhorse.** Strata puts a small, familiar interface over a 3D scene: address parts with CSS-like selectors, change them with a closed set of command-backed ops, and version the result with git. The interface is deterministic and works entirely **by hand, without any AI**. It is the primary product. Every mutation is undoable, git-tracked, and human-readable.

**AI is a slim optional front door.** Because the language is small and explicit, a stock on-device model can map natural language onto it. No task-specific training is needed. The layer is **model-agnostic: bring your own AI**. Run a stock model on-device (WebGPU / WebLLM), or connect any external API (Ollama, OpenAI, Claude) through `fetchAPI`. The same scaffolding, harness, and constrained decoding wrap every model, so they lift both local small models and frontier APIs onto the language. It is the natural-language layer *over* the deterministic interface, not the foundation. It debuts most vividly at **animation**: "make it bounce" becomes a real keyframe clip. Generation (blocking out a scene from a prompt) is kept as **scaffolding**, not the headline.

**Production ships validated AI only.** Development mode (`DEV=1`) exposes all models for research. Production mode (default) shows only models that have passed the edit eval matrix. This confirms the zero-training claim.

> **The thesis.** 3D editing = deterministic shell (selector language + ops) + optional model for the genuinely fuzzy residue: **argument-extraction, labeling, and ambiguous op-selection/segmentation**. Selector-resolution and op-selection (unambiguous verbs) are capability-bound tasks that run host-side instead — parity by construction, confirmed at 22/22 fixture-level agreement between a 1.5B and a frontier model. The shell is the standalone [3DOM library](https://github.com/tejaswigowda/3dom) ("jQuery for 3D"); Strata consumes it via host adapter. **Separation:** 3DOM = durable library; Strata = one consumer. On-device model suffices, zero training.

**Sovereign by default.** Nothing leaves the device except by your explicit action (git sync, `fetchAPI`). Inference is local. Scene state stays on-device.

---

## Quick start

```bash
npx serve docs       # local dev. Or go to: https://tejaswigowda.com/strata-editor/
```

or

```bash
node server.js
```

The editor and language run in any modern browser (WebGL renderer, no special requirements). **On-device AI** (WebLLM) additionally requires **Chrome 113+** (WebGPU) — verify at [webgpureport.org](https://webgpureport.org). Hand-editing, git, and rendering are unaffected on hardware that can't run the local model; external AI (Ollama, OpenAI, Claude via `fetchAPI`) works everywhere too.

**With external AI models (Ollama, OpenAI, Claude):**

```bash
# Terminal 1: start the server with dev mode enabled
export ANTHROPIC_API_KEY="sk-ant-..."  # or OPENAI_API_KEY
DEV=1 node server.js

# Terminal 2: open http://127.0.0.1:5500 in Chrome
# External models now appear in the model dropdown
```

Beyond device-local (browser WebLLM), Strata runs org-sovereign: a local model on an on-prem/institutional GPU (ollama), an agent harness in VS Code, driving the live editor — no cloud AI, no per-token cost. (Setup guide: TBD link.)

---

## Documentation

### Editing the tutorials

The complete [tutorial site](https://strataeditor.dev/about/tutorials/) is published
with [blog-webCLI](https://blog.webcli.app/#repo=tejaswigowda/strata-editor/docs/about/tutorials&tab=pages).
Its root is [`docs/about/tutorials`](docs/about/tutorials): `blog.json`, the
Markdown sources in `pages/`, and generated HTML live together. `pages/home.md`
is the searchable tutorial index. Sign in, choose **Pages**, edit, then publish;
the editor commits the source and regenerates the static site. GitHub Pages
continues to serve `main:/docs`, without an Actions deployment.

All original `.html` URLs, screenshots, credits and scene links are retained.
Simple headings, paragraphs and isolated code blocks are native editor content;
styled structures remain editable HTML. Scene examples use sandboxed iframe
widgets; the demonstration video uses native controls. The original catalogue
in `tutorials.json` remains available to other consumers.

The first-party tutorial theme under `docs/about/tutorials/theme` is MIT
licensed. Its CSS and the site enhancement scripts are pinned to an immutable
commit, with script integrity hashes. Changing them requires committing the
new files and repinning; normal content editing does not. This does not change
the licensing of Strata or any credited assets.

Run `node scripts/tutorial-policy.cjs lint` after changes to check the published
catalogue links, metadata and preserved credit text and destinations.
Embedded presentation mode loads public scenes without authoring persistence;
the iframe remains opaque and cannot access storage. Tutorial embeds opt in to
popup permissions so **Remix** opens the same pinned scene in a separate full-editor
tab. Play, stop, seek and time controls appear only when animations are present.
With `docs/` served locally, run
`node scripts/check-sandbox-presentation.mjs http://127.0.0.1:5597/` to verify
scene rendering in the sandbox and normal editor persistence outside it.

This README is the landing page and the thesis. The reference material is split into focused guides, each listed once below. For **what exists and what is still open**, start with the Roadmap (the single status source, first row of the last group below); the Audit is a dated, code-level snapshot behind it. Link health: `node scripts/check-doc-links.mjs`.

### Start here: the language and the shell

| Guide | What's inside |
|-------|---------------|
| [**The language**](guides/LANGUAGE.md) | Selector grammar, name normalization, the closed op set, the `$S()` query/traversal API, class & id authoring, lasso, and host-enforced guards. |
| [**`$S()` method reference**](guides/API.md) | The chainable `$S()` methods by group: edit ops, looping / entrance / exit / attention animations, utility methods and live transform accessors, with examples. |
| [**`$S` / 3DOM library**](https://github.com/tejaswigowda/3dom) | The standalone "jQuery for 3D" extraction (selectors + auto-labelling + op-chaining over any three.js scene, three as a peer dependency, its own undo). Versioned surface in [SPEC.md](https://github.com/tejaswigowda/3dom/blob/main/SPEC.md); package `@tejaswigowda/3dom`, consumed here from a pinned CDN build. Docs: http://tejaswigowda.com/3dom/, [live demo](http://tejaswigowda.com/3dom/examples/bare.html). |
| [**JS Shell**](guides/JS_SHELL.md) | The primary editing surface: Monaco integration, core globals, object lookup, spatial helpers, modeling ops, Edit Mode, and `fetchAPI`. |
| [**Lasso tool**](guides/LASSO_TOOL_GUIDE.md) | Freehand-boundary selection in the viewport: how it draws, samples objects and multi-selects. |
| [**Mesh segmentation (`SEG`)**](guides/MESH_SEGMENT.md) | Cut a one-piece textured model into named, classed parts from its UV islands and painted colours, in one undo step; what it refuses and what it cannot decide. For a whole scene (one mesh, hundreds of islands) it joins the islands that touch into components, measures them in the world frame, places everything you did not name on the nearest anchor you did, and checks the cut. Tutorials: [Cut any textured mesh into named parts](docs/about/tutorials/segment-any-mesh.html), [Cut a scene into named parts](docs/about/tutorials/segment-a-scene.html). |
| [**Attribution**](guides/ATTRIBUTION.md) | Who drove each operation (GUI, Shell, agent) and whose decisions are present in the finished work: the operation log, attribution by survival weighted by consequence, `tools/attribution.mjs`, the diorama measurement and its limits. Authorship as a property of a record, kept apart from the scene. |
| [**CDN independence**](guides/CDN_INDEPENDENCE.md) | Published renders are addressed at `strataeditor.dev/video/<name>/v<N>/`, which names no provider: the repo is the source of truth, a Cloudflare Worker serves it from R2, and jsDelivr and the Internet Archive are mirrors checked against `files.sha256`. The runbook, and what is and is not verified. |
| [**Scene intelligence**](guides/SCENE_INTELLIGENCE.md) | Descriptor-derived classes, symmetry pairs, texture-color naming, and `findByDescription`. No vision model. |

### Animation, camera and render

| Guide | What's inside |
|-------|---------------|
| [**Animation**](guides/ANIMATION.md) | The scene-wide universal timeline: `.animate()` / `.at()` sugar over CSS-style 3D transforms, keyframe editor and code panel in the Animations tab (toolbar with **+ Key**, and a draggable splitter that shares the tab's height between the tracks and the code), recipes, imported glTF clips (`play` / `pause` / `stop` / `seek`), and the Render tab's video export. |
| [**Camera paths**](guides/CAMERA_PATHS.md) | Edit a shot camera's move by hand: capture keys from the Edit Camera view, drag the path and aim points, play a smooth curve, simplify a baked move (**Simplify** in the Animations toolbar or in a camera key's popover, with Tight / Normal / Loose and a live "195 → 27 keys" preview, **Simplify all cameras** / `simplifyCameras()` in one undo, **Keep beats** so shot cuts and ease points survive); the same edits are shell verbs. |
| [**Sibyl package import**](guides/SIBYL_IMPORT_NOTES.md) | Import a Sibyl camera solve and transparent VP9 actor, add editable 3D objects, and render the camera-driven shot; media stays in browser-local storage. |
| [**Viewport look**](guides/VIEWPORT_LOOK.md) | Viewport-only polish, all off by default and never in exports: letterbox + title/action-safe guides (16:9, 2.39:1, 1.85:1, 4:3, 1:1, 9:16, or match the Render tab), vignette / film grain / soft glow, a hide-toon-outlines toggle, Auto / Light / Dark theme, and saved panel sizes. |
| [**Shaders**](guides/SHADERS.md) | Any shader on any object: MToon, stock material types, TSL presets or your own material, from the Shader tab or the shell `shader()` / `mtoon()` / `unshader()` / `shaders()`. |
| [**Toon look**](guides/TOON_LOOK.md) | Anime render mode for the WebGPU renderer: light-responsive banded toon, rim and outlines, honouring a VRM's own MToon parameters; `look` spec, customize op, shell `toon()`. |
| [**The call card**](guides/CALLCARD.md) | The `/about` page and the living `/about/callcard` end-card every short can embed: living vs. baked, the trust boundary, and how to add it to a scene. |

### Characters and faces

| Guide | What's inside |
|-------|---------------|
| [**Character customizer**](guides/CUSTOMIZER.md) | Look / wardrobe / expression for any rigged GLB over one rig-safe op set (tint, recolor, hide, ARKit blendshapes, tags, bone-attached props); rig safety verified by fingerprint. |
| [**The authored face**](guides/FACE_TRACK.md) | Expression and gaze as keyed timeline channels with a seeded idle layer; shell and GUI drive the same keys. Includes the facebind morph-delta gate result (open). |
| [**Face refine**](guides/FACE_REFINE.md) | Shell `refineFace(vrm)`: nudge a VRoid-style VRM face toward a real-face reference's proportions and skin tone without touching any blendshape; reversible. |
| [**Face bind**](guides/FACE_BIND.md) | Photo to bound VRM, on device: an on-device face model makes a face-blendshape GLB and binds it to a base VRM's expressions, optionally matching face shape, colours and hair; shell `driveFace()`. Cut out as the zero-egress webCLI tools [portrait-webCLI](https://github.com/tejaswigowda/portrait-webCLI) and [look-webCLI](https://github.com/tejaswigowda/look-webCLI) ([webcli.app](https://webcli.app) contract). |
| [**Face bind privacy audit**](guides/FACE_BIND_PRIVACY.md) | The zero-egress audit of the face-bind page: data inventory, every network request, controls, threat model, and how to verify it yourself. |

### Mesh editing

| Guide | What's inside |
|-------|---------------|
| [**Mesh editing: quick start**](guides/MESH_EDITING_QUICK_START.md) | One-page, copy-paste reference for Edit Mode, booleans and sculpting. |
| [**Mesh editing: guide**](guides/MESH_EDITING_GUIDE.md) | The full user guide: operations, selection, shortcuts, recipes, plus the milestone status, limits and developer checklist (the former implementation status). |
| [**Mesh editing: technical**](guides/MESH_EDITING_TECHNICAL.md) | Architecture, half-edge structures, op registry, integration points, performance and debugging. |
| [**Implementation status (pointer)**](guides/IMPLEMENTATION_STATUS.md) | Short redirect: the old mesh-editing handover now lives in the mesh editing guide. |

### AI, git and architecture

| Guide | What's inside |
|-------|---------------|
| [**Optional AI acceleration**](guides/AI_GUIDE.md) | The agentic loop, AI scene context, model configuration (WebLLM / external / client-side), cost tracking, and the generation eval. |
| [**Dev Mode API**](guides/DEV_MODE_API.md) | Server-side external-model proxy and its security model. |
| [**Git versioning**](guides/GIT_VERSIONING.md) | Repository sync, the merge-conflict viewport, access-token scope, and `#repo=owner/repo&file=path` URL hash preload. |
| [**Architecture**](guides/ARCHITECTURE.md) | Two-form scene representation (git-diffable round-trip) and the full module map. |
| [**Strata as a universal substrate**](guides/STRATA_UNIVERSAL_SUBSTRATE.md) | The thesis in one artifact: a labeled GLB feeding linear renderers and interactive runtimes, with an honesty ledger of what is verified vs. expected. |

### Status, audits and policy

| Guide | What's inside |
|-------|---------------|
| [**Roadmap**](guides/ROADMAP.md) | The one status source: what is done, what is in progress this week, next / then, and the known gaps. |
| [**Audit**](guides/AUDIT.md) | A dated point-in-time, code-level audit (implemented ≠ validated), re-verified 2026-10-21. |
| [**Selector engine audit**](guides/SELECTOR_ENGINE_AUDIT.md) | CSS-compliance audit of the selector engine (2026-09-09): implemented and missing features, type / id / class matching, combinators, traversal order and edge cases. |
| [**Keyboard shortcuts audit**](guides/KEYBOARD_SHORTCUTS_AUDIT.md) | Map of every keyboard listener and shortcut handler, with where text-input focus checks belong. |
| [**Tutorial & demo policy**](guides/TUTORIAL_POLICY.md) | Name and frame public tutorials after the capability, never the character; named or protected IP is a private-lane test only; the publication gate every tutorial generator must call. |

---

## The two-way gate (host ↔ model)

The language is the primary interface. You edit by hand or with AI — same surface, one execution stack.

**By hand:**
```js
$S('.rims').recolor('#111')         // selector + op → execute
$S('.wheel.front').spin('y', 1, 2)  // compound selector + animation
op({ type:'recolor', selector:'.rims', color:'red' })   // explicit op-JSON
```

**With optional AI:** The host (deterministic) and model (user-chosen) form a gate.

```js
// "make the wheels black"
// → Host resolves ".wheels", validates
// → Model fills op-JSON (if needed)
// → execute, scene updates, git records
```

**Task split:** The eval showed selector-resolution caps at 77% even at Opus (capability-bound). It moved to the host — and so did op-selection, once the eval showed the SAME closed-set pattern for verbs ("paint"/"make it red" is always `recolor`, never a fuzzy call). The design: **decompose, don't expand the model's job.**

| Task | Handler | Why |
|------|---------|-----|
| **Selector resolution** | **HOST** (deterministic) | Resolved from request TEXT alone — the model is never asked for a selector, only shown the resolved target as fixed context. Model-independent by construction: **22/22** fixture-level agreement between Haiku and the 1.5B. When genuinely ambiguous, host clarifies (pick-don't-compose). |
| **Op-selection — unambiguous verbs** | **HOST** (deterministic) | Verb→op is a closed mapping (paint/color → `recolor`, spin/turn → `rotate`, lift/move → `move`, ...), assigned host-side and dropped from the model's schema. Same parity: **22/22** agreement. |
| **Multi-op segmentation** | **HOST** (deterministic), residual ambiguity on the model | Host decides how many ops to emit and their order. **11/13** fixture agreement — 2 fixtures carry genuine segmentation ambiguity neither model resolves consistently. |
| **Argument extraction** | **MODEL** | Fill in the values: the color for `recolor`, the scale factor for `scale`. Host normalizes/clamps (incl. collapsing a color-only `setMaterial` into `recolor`). **22/22** agreement — the values differ by request, not by which model is running. |
| **Op-selection — ambiguous verbs** | **MODEL** | "make it pop", "fix the front" — no deterministic verb mapping; the model picks from the constrained enum. |
| **Labeling** | **MODEL** | Pure generation: name an unlabeled shape. The one genuinely model-bound task — frontier leads (100% vs 67% at 1.5B); the only place capability shows. |

The host enforces: clone-on-write (shared materials), normalization ("black" → `#111`), texture-tint warnings, merged-mesh graceful-fail, subset-sanity flags, color-only-`setMaterial`→`recolor` canonicalization. The model fills in whatever the host doesn't resolve — values always, selector/op-type only on genuine ambiguity — and the host validates. See [AI guide](guides/AI_GUIDE.md).

---

## Features

| | |
|---|---|
| **Selector-based language** | Address parts by CSS-like selector (`$S('.wheel.front')`). Edit with guarded ops: `recolor`, `scale`, `spin`, etc. Deterministic resolution. See [LANGUAGE.md](guides/LANGUAGE.md). |
| **Git versioning** | Auto-load, commit, split-screen merge-conflict resolution. AI writes diff-aware messages. Diffable JSON. Reads (scene + assets) resolve through CDN edges (jsDelivr, raw.githubusercontent.com) rather than the GitHub API, so a shared classroom IP or a widely-shared link never trips GitHub's anonymous rate limit — the API is only a last-resort fallback, never required to view a public repo. **Shareable links:** `#repo=owner/repo[@ref]&file=path.json[&branch=name]` in the URL preloads that scene straight from a git repo on page load (a token is only ever needed to commit). Add `&commit=<sha-or-tag>` to pin a read to an exact commit (overrides `&branch=`); the Git tab has an optional Commit pin field and caret pickers for branch, commit, and scene file. **Large scenes are chunked:** any geometry buffer, image, or scene file over 8 MiB is committed as `<path>.partNNNN` pieces (and a small `{ "$chunked" }` manifest for `scene.json`), so big mocap scenes get past GitHub's blob size limit and jsDelivr's 20 MB cap; loading reassembles them transparently, and older scenes load unchanged. See [GIT_VERSIONING.md](guides/GIT_VERSIONING.md). |
| **Present mode** | Append `&present=true` to the URL hash to hide the menubar, toolbar, and sidebar and show a minimal play/pause/stop/seek bar. Combines with the `#repo=…&file=…` preload for embeds and classroom links. |
| **JS Shell** | REPL: type queries, edit manually, or ask AI. Every command undoable and versioned. See [JS_SHELL.md](guides/JS_SHELL.md). |
| **Sovereign by default** | On-device inference (WebGPU/WebLLM). Nothing leaves the device except by your explicit action (git, `fetchAPI`). |
| **Universal timeline** | Scene-wide absolute clock. Tracks addressed by selector (objects + camera). Keyframe P/S/R editor in the Animations tab: stage a pose (rotation deferrable to a look-at target), key it at the playhead (toolbar **+ Key**, next to delete), or select a block and edit it in place; the tab fills the sidebar and the tracks and code panel share its height through a resizable splitter. Tracks are colour-coded by kind (camera, character, prop, light, group) with icons and camera shot markers; `[` / `]` step between keys, a mini-map pans a zoomed view, a snap toggle shows a grid, a hover card describes each block, and the toolbar collapses to one row. The play bar shows the current shot's camera, fades out of the way, and keeps the Strata logo visible. Events versioned in JSON and glTF. AI authors via deterministic recipes. **Imported glTF/GLB animation clips** (e.g. mocap) ride the same clock and the same grammar: playback is authored with `$S(sel).at(t).play(clip, { loop, speed, weight, fade })` (and `pause`/`stop`/`seek`), run through the one `execute()`/undo/timeline path, serialized in the scene JSON, and shown in the Animations tab as an editable statement. Only the baked keyframe **tracks** are read-only; clips with no directive auto-play exactly as before. See [ANIMATION.md](guides/ANIMATION.md). |
| **Video render** | Render tab: export the universal timeline as video (mp4/webm, up to 1080p, 24/30/60 fps) through any camera — or a **camera sequence**: draggable shot blocks with cut/crossfade transitions, versioned with the scene. Built-in **subtitle editor**: add/import/export timed caption cues, hard-burn them into the exported frames, or download a matching `.srt` sidecar for downstream muxing. Every export carries a silent audio track (so it never breaks a downstream `ffmpeg -map 0:a`). Progress bar, live preview, one-click download. Imported glTF/GLB clips (full skinned mocap included) count toward the render duration and render through the same pipeline, and new shots cycle through the scene's cameras. |
| **The call card** | A living end-card (`/about/callcard`) any short can embed via **Stencils → Call card** — tagline, mark, QR to the editor, version stamp. Live views always show the current card; renders bake a fresh snapshot at render time, so updating the card once updates every future render without touching a single scene. The scene stores a reference, never a copy. Reveal it with a cinematic push-in that ends with the card filling the whole frame — see [CALLCARD.md](guides/CALLCARD.md). |
| **Mesh segmentation** | `SEG.describe('#model')` lists a mesh's UV islands and painted colours; `SEG.split('#model', plan)` cuts it into named, classed meshes (one undo step), so `$S('#Duck_Beak')` and `$S('.eye.left')` reach parts a one-piece model did not have. You decide what each piece is; the tool never loses a triangle, and the asset records the plan, the evidence and the source licence, so the cut can be replayed. It works on animated, skinned models too: the parts share the skeleton, so the animations still play (the fox in the tutorial). See [MESH_SEGMENT.md](guides/MESH_SEGMENT.md). |
| **Scene intelligence** | Geometry/color/symmetry descriptors → auto-classes (no vision model). Resolve descriptive references on imported GLBs. See [SCENE_INTELLIGENCE.md](guides/SCENE_INTELLIGENCE.md). |
| **Optional AI** | Natural language → selector + op. Model-agnostic (WebLLM, Ollama, OpenAI, Claude). Bounded 5-task decomposition. Self-correcting loop. Production ships validated models. See [AI_GUIDE.md](guides/AI_GUIDE.md). |
| **Modeling ops** | Boolean CSG, mirror, array, subdivide. Undoable, command-backed. |
| **Lasso & selection** | Freehand draw to select. Interactive or programmatic: `lasso([[x,y],…]).recolor('#f00')`. First-class pseudo-selectors `$S(':lasso')` / `$S(':selected')`. |
| **Class & id authoring** | jQuery-style: `.addClass()`, `.removeClass()`, `.editID()`. Names normalize; auto-derived and hand-typed tokens always match. |
| **Edit Mode** | Half-edge mesh editing: vertex/edge/face select, extrude, inset, bevel, delete, weld, UV. |

---

## Where Strata sits

**The authoring layer.** Build fast (AI + WebGL, no render wait), iterate with full undo/git, hand off to any renderer or engine.

- **Author here:** Structure + design (selectors / ops, labels, clips), versioned in git.
- **Hand off via glTF + labels** to any renderer (Blender / Unreal / media) or engine (three.js / Unity / runtime), where behavior attaches to the labels.

**Why the boundary matters:** No runtime, no interaction, no render-wait-during-iteration. Once a task needs one of those, it belongs downstream.

**Export & interoperability.** Strata exports the scene to glTF/GLB: geometry, PBR materials, multiple named cameras, and animation — including **camera animation** — as standard glTF node animation. The Render tab additionally exports the timeline as video (mp4/webm) directly in-editor — multi-camera shot sequences with transitions, hard-burned or sidecar-`.srt` subtitles, and a silent audio track for ffmpeg compatibility. Label strings ride along on `userData → extras`; auto-classes don't yet serialize.

**Verified round-trips (Sept 2026).** The exported file imports into **Blender 4.5** with cameras and full object- and camera-animation intact — the animated camera drives the view — and into **Apple Quick Look** (via GLB→USDZ) with cameras and animation playing. Two independent renderer pipelines, glTF-native and USD, carrying the same file: the *interchange* does the work, not a Strata-specific integration. That's the idea outlasting the engine, concretely.

**What round-trips:** geometry, transforms, PBR material parameters, named cameras, object- and camera-animation.

**What is authored per-renderer (by design):** the *look*. World/background, fog, ambient/hemisphere light, tone mapping, and exposure are not part of glTF, and punctual-light intensities follow per-renderer unit conventions. glTF is a geometry/animation interchange, not a look interchange — lighting and grade in the target renderer are a deliberate, separate step.

**Not yet verified:** Unreal Engine and Unity. Both are expected to work through the FBX or USD bridge each imports best, but this has not been tested, and is not claimed here until it is.

---

## The eval matrix: the editing gate

**The matrix ran, and it set the production model size.** Per-task, per-model-size, per-scaffolding, with resolved-correct-node scoring. 0.5B / 1.5B / 3B / 7B Qwen, plus Haiku/Opus ceilings. Run it yourself:

```js
await evalEditMatrix('scaffolded')   // then 'bare'
```

**Results (scaffolded — the pre-decomposition baseline, before host resolution existed):**

| task | 0.5B | 1.5B | 3B | Haiku | Opus |
|------|------|------|-----|-------|------|
| op-selection | 8% | **77%** | 69% | 85% | 92% |
| selector-resolution | 8% | 54% | 38% | 46% | 77% |
| arg-extraction | 46% | **92%** | 85% | 85% | 92% |
| labeling | 33% | 67% | 78% | 100% | 89% |
| multi-op | 0% | **75%** | 25% | 75% | 100% |
| **overall** | 19% | **73%** | 59% | 78% | 90% |

**Host-resolved, final clean result (run 20, both models, instrumented).** Moving selector-resolution AND unambiguous op-selection to the host doesn't change either model's architecture — it changes which **tasks need a model at all**. On the resulting mechanical tasks the two models are **interchangeable**: they agree on every fixture, because the host resolves the target and the verb before the model is ever consulted for them.

| task | Haiku | 1.5B | fixture-level agreement | mechanism |
|------|-------|------|--------------------------|-----------|
| op-selection | 86% | 86% | **22/22** | host assigns unambiguous verbs; model only for ambiguous ones |
| selector-resolution | 91% | 91% | **22/22** | host resolves from request text; model never sees a selector |
| arg-extraction | 91% | 91% | **22/22** | model fills values; host normalizes/clamps |
| multi-op | 77% | 77% | 11/13 | host segments; 2 fixtures carry genuine ambiguity (see below) |
| labeling | 100% | 67% | 6/9 | pure generation — the one model-bound task |
| **overall** | **89%** | **85%** | | |

**Parity by construction.** On the three fully-decomposed tasks — selector-resolution, op-selection (unambiguous verbs), arg-extraction — Haiku and the 1.5B agree on **every fixture (22/22)**. This isn't a measured coincidence, it's a structural guarantee: the host resolves the selector from request text and assigns the op for unambiguous verbs *before* the model is asked anything, so the model's identity cannot change the outcome. The model's remaining job — filling argument values — differs by REQUEST, not by which model is running it.

**Where the two models still disagree — the honest edge, exactly where the thesis predicts it:**
- **Labeling (3 of 9 fixtures).** Pure generation: naming an unlabeled shape from its descriptors. The one genuinely model-bound task, and the frontier leads (100% vs 67%). Correct and expected — labeling isn't decomposable into lookup, so capability should (and does) show here.
- **Multi-op (2 of 13 fixtures — `everything-red`, `wheels-and-rims`).** The models SPLIT: each gets one of the two right and the other wrong. Residual segmentation ambiguity, not a systematic gap — neither model is "better" at it.

Everything mechanical is parity-by-construction; the only disagreements are the one genuinely model-bound task and two genuinely ambiguous fixtures.

**The overall 89 vs 85 gap is almost entirely labeling.** Strip labeling out and the two models are near-identical. Sufficiency, not parity, precisely located: the 1.5B is sufficient because the mechanical tasks left the model entirely; it trails only on the generative residue — exactly where a frontier model should lead.

**The honest multi-op tradeoff.** Multi-op is 77/77 — down from an earlier 85 (1.5B, pre-op-assist). Reported as a real cost, not hidden: making resolution genuinely host-side removed the model's selector as a fallback, and that fallback had been papering over real segmentation ambiguity on 2 fixtures. The number now reflects the true difficulty instead of being propped up by a lucky model guess — never-silently-wrong applied to the eval's own result.

**Dose-response, reframed.** Where a task is decomposed (selector-resolution, op-selection, arg-extraction, mostly multi-op), the model-size curve is FLAT by construction — not because small models got good, but because no model resolves them at all. Where a task is NOT decomposable (labeling), capability shows in full, sloped: 0.5B 33% / 1.5B 67% / Haiku 100%. (Op-selection and multi-op weren't re-run at 0.5B under the current host-assist mechanism, so those cells aren't restated here rather than asserting numbers never measured under this code path.)

**The clearest flat-line evidence: a 0.5B that scored 8% on selector-resolution scaffolded (reverted to boilerplate — under-capacity) reaches 91% host-resolved — identical to the 1.5B and to Haiku.** That is the decompose-don't-expand principle made concrete: task performance stops depending on model size once the hard part moves off the model.

**Quantization:** q4f16 (~1GB) == q4f32 (~1.9GB) byte-identical on all 88 fixtures. Host-side decomposition made the system quantization-insensitive too; model properties stop mattering once the task is off the model.

**Ship decision:** Production shows 1.5B+ only; 0.5B excluded (under-capacity scaffolded, redundant host-resolved). Host-resolution is production-ready on the current model lineup, now confirmed at 22/22 fixture-level parity on every mechanical task. The eval demonstrated it; the gate proves it.

---

## Design principles

- **Sovereignty is a property, not a mode.** On-device by default (WebLLM). User picks the model: local ~1GB 1.5B (sovereign) or API (their key). Never silently escalates. Sovereignty falls out of the architecture.
- **Language is the workhorse. AI is optional.** Manual editing is first-class. You can edit entirely by hand. The model is not the subject.
- **Model-agnostic.** Wrap any model (WebLLM, Ollama, OpenAI, Claude) in the same scaffolding. Both local small models and frontier APIs lift from the same architecture.
- **Decompose, don't expand.** If a task caps out (selector-resolution at 77% even at Opus), move it host-side. Once decomposed, model capability becomes irrelevant.
- **One execution surface.** Manual code, AI code, eval fixtures all run through the same `execute()` binding and undo stack.
- **Never silently wrong.** Ambiguous resolution, lossy codegen, merged-mesh GLBs are flagged. Implemented ≠ validated. This README says which is which.
- **No build step.** Plain ES modules, importmap, three.js peer dependency. Serve and run.

---

## Prior art

Selector-over-graph exists (three-query-selector, querySelectorAll). NL-to-3D exists (Cypher, BBQ, FreeQ-Graph). Strata's synthesis: descriptor-derived classes, user-verified labels, selector editing + versioning, bounded optional AI. Integrated extension, not invention.

---

## Roadmap (at a glance)

- **Done.** Deterministic language (selectors + ops), `$S()` API, universal timeline (absolute keyframes + `.animate()`/`.at()` sugar), git versioning, scene intelligence, constrained decoding, **eval matrix** (1.5B is viable floor), multi-op segmentation, bulk property ops, standalone [3DOM library](https://github.com/tejaswigowda/3dom) (Strata consumes via host adapter), host-side selector + op-type resolution (parity by construction, 22/22 fixture agreement, clean Haiku re-run), plus the shader / toon-look system, camera paths, the character customizer and face tools (face bind, authored face, face refine), and the timeline key popover with key↔code sync, camera key simplification (tolerances, preview, simplify-all, keep-beats), the re-laid-out Animations tab (colour-coded tracks, mini-map, snap grid, hover card, splitter), and the viewport look options (letterbox and safe guides, vignette / grain / glow, theme, saved panel sizes).
- **In progress this week (not done).** Autosave + dirty indicator + recover-on-load; a "Preview as render" viewport mode and a render-vs-viewport comparison script; timeline zoom / pan / snapping / multi-select / collapsed baked camera tracks / render performance; shell API normalisation (nested + flat shader params, `help()` from the schema, generated shader docs).
- **Known open items.** The face-bind morph-delta gate (`morphDeltas.test.mjs` prints `GATE FAIL`); the Render tab draws MToon through WebGL stand-ins (close to, not identical to, the viewport); the eval matrix ran but is not exhaustive. Listed in [ROADMAP.md → Known gaps](guides/ROADMAP.md#known-gaps).
- **Next.** Resolve the 2 residual multi-op segmentation-ambiguity fixtures. Alien-syntax ablation.
- **Then.** glTF label export, optional vision layer, renderer-agnostic pipeline, capture integration, sovereignty dashboard.

Full details in [ROADMAP.md](guides/ROADMAP.md); the dated code audit is [AUDIT.md](guides/AUDIT.md).
