# Sibyl import implementation notes

These are the T0 findings for the Strata/Sibyl integration at `9c41f6f`.

1. **Rotation interpolation:** `to.rotation` is converted from degrees to a quaternion and interpolated with quaternion slerp. The Euler constructor uses Three.js's default `XYZ` order. Camera keys can therefore preserve roll; quaternion signs should be made continuous before conversion. See `docs/editor/js/intelligence/animationRecipes.js:249-251,352-355,390-391`.
2. **Dense tracks:** there is no measured 1,500-event limit or benchmark in this revision. Timeline parsing counts events and compilation iterates sorted events, but performance at 25 fps × 60 seconds is unverified. The Sibyl math helper can build 1,500 frame records and 1,499 events; that does not benchmark the editor's timeline compile or UI. Keep the shot track locked and do not claim a UI/compile threshold until measured. See `docs/editor/js/Timeline.js:811-845` and `docs/editor/js/intelligence/timeline.js:810-845,928-974`.
3. **Camera-parented layers:** the offline renderer renders the selected camera against the scene, and Three.js cameras can have renderable children. The existing code does not contain a test for a mesh parented to an animated shot camera in both the viewport and offline renderer, so this integration needs a regression check. See `docs/editor/js/Sidebar.Render.js:2117-2144` and `docs/editor/js/intelligence/timelineController.js:86-112`.
4. **Imported GLB cameras:** imported object trees are traversed and camera objects are registered with the editor; Camera Sequence reads the registered cameras. A Sibyl shot camera can use that sequence mechanism. See `docs/editor/js/Editor.js:270-291,468-475` and `docs/editor/js/Sidebar.Render.js:656-680`.

For the supplied reference package, use the newer `~/Downloads/example1(1).zip`: it contains the required `manteia.sibyl.layers/1` package, 100 frames at 25 fps, and `solve.scene_depth`. The archive has no alpha PNG sequence. Actor media must come from its transparent VP9 WebM (`AlphaMode=1`); the green-screen MP4 is not an allowed fallback.

## Importing (T1/T3/T5)

Drop the zip or its extracted folder onto the editor, or use the Shell:

```js
await importSibyl('/path/to/package.zip', { name: 'take', scale: 'auto', upAlign: true })
$S('#sibyl_take_cam').sibylFov('per-frame') // or 'constant'
$S('#sibyl_take_actor_01').sibylDepth([[0, 1.6], [2, 2.0]]) // or a positive number
$S('#shot_take').sibylWorld({up:'auto', floor:'feet', actorHeight:1.75})
$S('#shot_take').sibylPlate(true) // include the alignment plate in final renders
```

`importSibyl` also accepts a `FileList`/array of files, zip `Uint8Array`, or zip
`ArrayBuffer`. URLs must serve a zip with normal browser CORS permissions.
`scale` accepts a positive uniform scale or `'auto'`; `upAlign:false` preserves
the solve axes. World edits accept `up:false` and a numeric unscaled floor
height. Floor translation is `-floorY * scale`, after gravity alignment.
Automatic actor-height fitting fails explicitly if there are no usable
fully-visible actor frames; use a numeric import scale in that case.

One undoable import adds `#shot_<name>`, its locked `sibyl_<name>_cam`, full-frame
camera-parented plate and transparent actor cards, a hidden origin helper, a ground
plane and basic lights. It creates dense camera events from `sibylCore`, retains
roll/intrinsics, selects the shot in Render Camera Sequence, and sets source FPS
and output dimensions. `simplifyCameras()` excludes locked Sibyl cameras.
The synchronous timeline hook floors time to the source frame for projection,
visibility and card dimensions; offline drawing additionally awaits all video
textures and propagates decode errors. The plate remains available for viewport
alignment but is **excluded from final video renders by default**. `sibylPlate`
changes only that render policy and is undoable, like the other Sibyl twins.
Choose the Sibyl camera in the viewport camera dropdown for full-frame alignment.
Render retains its normal two-second final hold; to export only the reference
package's source frames, set the Render frame range to `0` through `99`.

### Local-only media persistence

Source MP4/WebM blobs are stored only in this browser origin's IndexedDB database
`strata-sibyl-media`, store `blobs`, keyed by SHA-256. Scene/history JSON contains
asset names, hashes, byte lengths and MIME types, never media bytes, data URIs or
canvas snapshots. No upload is performed. Import requires a secure context
(HTTPS or localhost), WebCodecs, SHA-256 and working IndexedDB; storage, decoder
and missing-asset errors are explicit, not placeholder success.

Saving/loading in the same browser and origin resolves and verifies those
local hashes. **Git commits capture references and metadata, not video bytes.**
Another browser, clone, port/origin, or cleared/evicted browser storage needs
the original package reimported before opening the saved shot. Reimporting
repopulates the same content hashes; use a new/empty scene or a different name
if that shot name already exists. Keep the original package: IndexedDB is not
a durable media backup.

The importer requires `plate.mp4`, each transparent `actors/<id>.webm` and
positive `solve.scene_depth`. The plate uses `FrameSequenceTexture.fromMP4`;
actors require `FrameSequenceTexture.fromWebMAlpha` (dual VP8/VP9 color/alpha
decoders with explicit compositing). Missing decoder support or unsupported
alpha structures are import failures, never opaque video or chroma-key
fallbacks. Alpha PNG sequences, ProRes/MOV alternatives, occlusion/depth
reconstruction and a reconstructed backdrop are not imported. Ground and
lights are ordinary editable 3D objects; add your own scene objects around
them, then render through the JSON-driven shot camera.

### Sharing an actor as HLS (stacked alpha)

Local-only media means another browser cannot open the scene until the package is
reimported. To avoid that, publish the transparent actor as HLS and pin it in the
scene; any browser then fetches, verifies and decodes it with no local import.

H.264 has no alpha channel, so the release is one opaque stream with the picture
on top and its matte (grey, limited range) underneath. Height is padded to the
1080p rung so the ladder keeps the full-size rung exactly (a smaller source would
be rescaled and blur the matte):

```sh
ffmpeg -c:v libvpx-vp9 -i actors/actor_01.webm -filter_complex \
  "[0:v]format=yuva420p,split=2[c][a];[c]format=yuv420p[cc];\
[a]alphaextract,scale=in_range=pc:out_range=tv,format=yuv420p[aa];\
[cc][aa]vstack=inputs=2,pad=854:1080:0:0:color=black,setsar=1[v]" \
  -map "[v]" -r 25 -c:v libx264 -preset slow -crf 12 -profile:v high -pix_fmt yuv420p \
  -g 50 -keyint_min 50 -sc_threshold 0 -bf 0 \
  -colorspace smpte170m -color_primaries smpte170m -color_trc smpte170m -color_range tv \
  -movflags +faststart -an actor_stacked.mp4
```

Upload `actor_stacked.mp4` at <https://hls.webcli.app> keeping only the 1080 rung,
and publish to the scene repository. The tool writes
`<name>/{master.m3u8,files.sha256,1080p25/…}` and tags `<name>/v<N>`. (The `libvpx-vp9`
decoder is needed; ffmpeg's native VP9 decoder drops the alpha plane.) Then pin the
release on the asset, from the Shell or a script:

```js
$S('#shot_example1').sibylStream( 'actors/actor_01.webm', {
  type: 'hls-stacked-alpha',
  master: 'https://cdn.jsdelivr.net/gh/<owner>/<repo>@<name>/v1/<name>/master.m3u8',
  manifest: '<sha256 of the release files.sha256>',   // the receipt's files_sha256
  width: 854, height: 480, matteY: 480, stackedHeight: 1080, frames: 100,
  mirrors: [ 'https://raw.githubusercontent.com/<owner>/<repo>/<name>/v1/<name>/' ]   // optional
} );
```

`sibylStream( asset, null )` removes the pin. When an asset has a stream it is the
shared source: `files.sha256` must hash to `manifest`, and every playlist, init and
media segment is checked against it before decoding, so a republished or altered
release is refused. A CDN that has not propagated a brand-new tag yet is retried,
then each mirror is tried. Only if the stream cannot be loaded and the local
original is present is the original used instead, with a console warning. The
decoded pixels differ slightly from the VP9 original (a second lossy encode:
roughly 6–13 levels mean error on the picture, under 1 level on alpha overall, with
larger differences confined to semi-transparent edge pixels), so a render made
from the stream is not bit-identical to one from the original.

### Checks

```sh
node --test docs/editor/js/intelligence/__tests__/sibylImport.test.mjs \
  docs/editor/js/intelligence/__tests__/sibylCore.test.mjs \
  docs/editor/js/intelligence/__tests__/sibylVideo.test.mjs
```

The import integration test uses real Three.js scene/timeline/command code with
mocked IndexedDB requests and decoder textures. Separate browser checks exercised
real IndexedDB, single-step undo/redo, scene JSON reload, explicit missing-blob
rejection and WebGL readback with/without the plate.

The attached editor browser reported `Code/Electron`, not the installed Google
Chrome executable. A separate Playwright check explicitly launched
`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` and CDP identified
**Chrome 158.0.8127.108** with VP9 support. The original VP9-alpha package then
imported successfully through the real importer: one undo, four-second
timeline, frames 0/49/99 with transparent/partial/opaque pixels, IndexedDB JSON
reload, and no canvas snapshots in scene JSON. WebGL readback at frame 0 retained
exactly 402110 transparent / 3281 partial / 4529 opaque pixels, with no GL error;
projection intrinsics also survived saving. No MOV conversion, green video or
PNG sequence was used in that check. Repeated random-order seeks `0,49,99,0`
returned the same frame-0 RGBA hash (`948381931`) after the decoder's canvas
rounding fix. The attached Electron runtime has no VP9 support and explicitly
rejects the supplied package; use a VP9-capable Chrome for this original source.
Import never transcodes or chooses a different source automatically.
Adding a real 3D sphere behind the actor exposed 153043 sphere pixels through
fully transparent actor pixels; the frame-49 camera translation matched JSON
within `2e-8`. The same check confirmed import changes flat-render FPS from 60
to 25 and undo restores 60.

The Render tab was also exercised end-to-end in standalone Chrome 158. With an
editable blue sphere added to the scene, an offline H.264 render of frames 0–99
completed at 854×480 and 25 fps. `ffprobe` confirmed 100 frames and a 4-second
duration. Extracted frames show the JSON-driven camera move, the transparent
VP9 actor over the 3D scene, and no green-screen fallback; the browser reported
no render errors. The source MP4 is kept outside the repository in accordance
with its media policy.

The repository's media policy prohibits tracking encoded video here. Per the user's storage choice, imported media is browser-local; scene data should retain only content hashes and references, so reopening on another browser or clone requires importing the package again, unless the actor is pinned to an HLS stream (see above).
