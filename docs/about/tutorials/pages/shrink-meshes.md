---
slug: shrink-meshes
title: Shrink a model's meshes, one mesh at a time
status: published
description: Weigh every mesh of a model in the JS Shell, find what each one wastes (vertices that are not shared, attributes nothing reads, 32-bit numbers where 16 bits will do), shrink one mesh to see the saving, then shrink them all as one undo step each. Takes a cut knight from 54.8 MB of geometry to 6.5 MB with the same 255,986 triangles and a picture that differs by at most 2 in 255. Uses only the Shell and three.js.
image: asset:images/thumbs/shrink-meshes.jpg
---

<div class="strata-tutorial-segment-a-scene"></div>

# Shrink a model's meshes, one mesh at a time

[All tutorials](https://strataeditor.dev/about/tutorials/)

<p class="tagline">Much of what a model costs to load can be bytes it does not need, and in the knight below it was: vertices stored once per triangle instead of once, texture-coordinate sets that are copies of each other, and 32-bit numbers where 16 bits draw the same picture. All of that is visible mesh by mesh, and all of it can be fixed without touching a triangle. This page does it with the JS Shell, on 25 meshes, and checks that the picture did not change.</p>

<div class="note"><strong>Who ran this.</strong> The code, the measurements and the figures on this page are from an AI agent working in the editor at a human&#39;s request; every block below was pasted into the Shell and every output shown was printed by it. <strong>Not measured:</strong> load time itself. The page reports bytes and vertices, which are what loading has to read, upload and draw, not seconds.</div>

<div class="note"><strong>Start here if you have not cut a model.</strong> The knight below was cut into 25 named meshes in <a href="https://strataeditor.dev/about/tutorials/segment-a-character.html">Cut a character scan into labelled regions</a>. Nothing in this page depends on that: the tool works on any scene&#39;s meshes, selected by name, class or id.</div>

<h2><span class="step">1</span> What a mesh costs</h2>

<p class="lede">A mesh is a list of vertices and a list of triangles that point at them. The bytes are the number of vertices times the size of each attribute (position, normal, tangent, one or more texture-coordinate sets), plus the index. That gives three levers, and none of them removes a triangle:</p>

<ol class="steps">
<li><strong>Share vertices.</strong> A vertex used by six triangles should be stored once. A mesh with 3.00 vertices per triangle stores every vertex several times over.</li>
<li><strong>Drop what nothing reads.</strong> A second texture-coordinate set that is an exact copy of the first, or a set no material samples, is dead weight.</li>
<li><strong>Narrow what stays.</strong> Tangents and texture coordinates do not need 32-bit floats; 16-bit normalised integers hold them to about 1 part in 32,000 (tangents) and 1 part in 65,000 (UVs).</li>
</ol>

<p>A fourth lever, removing triangles (decimation), changes the shape, takes real time on a large mesh, and is not covered here.</p>

<p><strong>Why per mesh.</strong> Each mesh has its own vertices, its own attributes, its own material, and sometimes a skeleton or morph targets that must not be disturbed. So the tool below takes meshes one at a time, decides for each, and <em>skips</em> the ones it should not touch instead of guessing.</p>

<h2><span class="step">2</span> The model</h2>

<p class="lede"><strong>Fantasy Knight</strong> by illustros, on <a href="https://sketchfab.com/3d-models/fantasy-knight-ebb8b121bfd24cb6877f4ecbb125fae3" rel="noopener noreferrer">Sketchfab</a>, under the Sketchfab Standard licence: 255,986 triangles, one material, four 1024 × 1024 texture maps. Cut into 25 meshes (<code>Knight_Helmet_A</code>, <code>Knight_Shield_A</code> and so on), each with classes such as <code>.helmet</code>, <code>.shield</code>, <code>.armor</code>. The textures are already small; the geometry is what is heavy.</p>

<div class="note"><strong>The licence.</strong> This page has no embedded scene. The Sketchfab Standard licence lets you use the asset in derivative works but not offer it to others as a standalone file, so use your own download of the model, and treat the shrunk scene as yours to keep unless the licence allows more. The figures are renderings of the scene and charts of its sizes.</div>

<h2><span class="step">3</span> The tool: SHRINK</h2>

<p class="lede">One block defines <code>SHRINK</code> on <code>globalThis</code>, so the later blocks can use it (the Shell keeps no variables between pastes). <code>weigh</code> prints one line per mesh. <code>plan</code> builds a smaller geometry for each mesh <em>without changing the scene</em>. <code>apply</code> swaps them in, one undoable command per mesh.</p>

```
const SHRINK = globalThis.SHRINK = {};
SHRINK.meshes = sel => $S(sel).nodes.flatMap(n => { const out = []; n.traverse(o => o.isMesh && out.push(o)); return out; });
SHRINK.bytes = g => (g.index ? g.index.array.byteLength : 0) + Object.values(g.attributes).reduce((s, a) => s + a.array.byteLength, 0);
SHRINK.weigh = meshes => meshes.map(m => {
  const g = m.geometry, v = g.attributes.position.count, t = (g.index ? g.index.count : v) / 3;
  return m.name + ': ' + t + ' tris, ' + v + ' verts (' + (v / t).toFixed(2) + ' per tri), ' + (SHRINK.bytes(g) / 1048576).toFixed(2) + ' MB [' + Object.keys(g.attributes).join(' ') + ']';
}).join('\n');
SHRINK.same = (a, b) => a.itemSize === b.itemSize && a.array.length === b.array.length && a.array.every((x, i) => x === b.array[i]);
SHRINK.quantize = (name, a) => {
  const s = a.array;
  if (!(s instanceof Float32Array) || a.itemSize % 2) return a;                       // already small, or a stride WebGPU would reject
  const unsigned = /^uv\d?$/.test(name);
  if (unsigned) for (let i = 0; i < s.length; i++) if (s[i] < 0 || s[i] > 1) return a;   // tiled UVs stay float
  const d = unsigned ? new Uint16Array(s.length) : new Int16Array(s.length);
  for (let i = 0; i < s.length; i++) d[i] = Math.round(unsigned ? s[i] * 65535 : Math.max(-1, Math.min(1, s[i])) * 32767);
  return new THREE.BufferAttribute(d, a.itemSize, true);
};
SHRINK.plan = async (meshes, { quantize = ['tangent', 'uv'] } = {}) => {
  const { mergeVertices } = await import('three/addons/utils/BufferGeometryUtils.js');
  const plan = new Map(), skipped = [];
  for (const m of meshes) {
    const g = m.geometry;
    if (m.isSkinnedMesh || Array.isArray(m.material) || Object.keys(g.morphAttributes).length) { skipped.push(m.name); continue; }
    const c = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) {
      if (/^uv[1-9]$/.test(k) && g.attributes.uv && SHRINK.same(a, g.attributes.uv)) continue;   // a copy of uv: drop it
      c.setAttribute(k, a);
    }
    c.setIndex(g.index);
    const w = mergeVertices(c, 1e-6);                                                  // share vertices that agree on every attribute
    for (const k of quantize) if (w.attributes[k]) w.setAttribute(k, SHRINK.quantize(k, w.attributes[k]));
    w.name = g.name;
    plan.set(m, w);
  }
  return { plan, skipped };
};
SHRINK.apply = async plan => {
  const { SetGeometryCommand } = await import('/editor/js/commands/SetGeometryCommand.js');
  const mats = new Set();
  for (const [m, g] of plan) { editor.execute(new SetGeometryCommand(editor, m, g)); mats.add(m.material); }
  // a texture that read a UV set we dropped (it was a copy of uv) reads uv instead
  const users = mat => { const out = []; editor.scene.traverse(o => o.isMesh && o.material === mat && out.push(o)); return out; };
  mats.forEach(mat => {
    for (const t of Object.values(mat)) if (t && t.isTexture && t.channel > 0 && users(mat).every(m => !m.geometry.attributes['uv' + t.channel])) t.channel = 0;
    mat.needsUpdate = true;
  });
  return plan.size + ' meshes shrunk (one undo step each)';
};
'SHRINK ready: ' + Object.keys(SHRINK).join(', ')
```

<p>It prints:</p>

```
SHRINK ready: meshes, bytes, weigh, same, quantize, plan, apply
```

<h2><span class="step">4</span> Weigh each mesh</h2>

<p class="lede">Start with the three meshes of the helmet, picked by class. The two numbers to read are <strong>verts per tri</strong> and the attribute list:</p>

```
SHRINK.weigh(SHRINK.meshes('.helmet'))
```

<p>It prints:</p>

```
Knight_Helmet_A: 13758 tris, 41274 verts (3.00 per tri), 2.91 MB [normal position tangent uv uv1 uv2 uv3]
Knight_Helmet_B: 3242 tris, 9726 verts (3.00 per tri), 0.69 MB [normal position tangent uv uv1 uv2 uv3]
Knight_Helmet_C: 18 tris, 54 verts (3.00 per tri), 0.00 MB [normal position tangent uv uv1 uv2 uv3]
```

<p><strong>3.00 vertices per triangle</strong> means no vertex is shared: every triangle has its own three. A closed mesh normally has about half a vertex per triangle, so the helmet stores its vertices about five times over. (The original import of this knight had 146,870 vertices for 255,986 triangles; the cut had left 767,958.) And there are <strong>four</strong> texture-coordinate sets, <code>uv</code> to <code>uv3</code>, on a model with one atlas.</p>

<h2><span class="step">5</span> Is an attribute needed?</h2>

<p class="lede">Do not delete an attribute because it looks redundant: find out. Ask whether each extra set is an exact copy of <code>uv</code>, and which set each texture actually reads (<code>channel</code> 0 is <code>uv</code>, 1 is <code>uv1</code>, and so on):</p>

```
(m => { const a = m.geometry.attributes; return JSON.stringify({ uv1_is_uv: SHRINK.same(a.uv1, a.uv), uv2_is_uv: SHRINK.same(a.uv2, a.uv), uv3_is_uv: SHRINK.same(a.uv3, a.uv), textureChannels: Object.fromEntries(Object.entries(m.material).filter(([k, t]) => t && t.isTexture).map(([k, t]) => [k, t.channel])) }); })(SHRINK.meshes('#Knight_Helmet_A')[0])
```

<p>It prints:</p>

```
{"uv1_is_uv":true,"uv2_is_uv":true,"uv3_is_uv":true,"textureChannels":{"map":0,"normalMap":2,"roughnessMap":1,"metalnessMap":1}}
```

<p>All three are exact copies. But the normal map reads set 2 and the roughness and metalness maps read set 1, so the sets are <em>used</em>, just redundant: once they are gone the textures must read <code>uv</code> instead. <code>SHRINK.apply</code> does that (its last lines), and only for a texture whose set no mesh using that material still has. If a set had been different, <code>plan</code> would have kept it. (That is the difference between a copy and, say, a separate set for a baked ambient-occlusion map.)</p>

<h2><span class="step">6</span> Shrink one mesh, and look</h2>

<p class="lede">Plan one mesh and print it before and after. Nothing in the scene changes: <code>plan</code> only builds the new geometry.</p>

```
SHRINK.plan(SHRINK.meshes('#Knight_Helmet_A')).then(({ plan }) => { const [m, g] = [...plan][0]; return SHRINK.weigh([m]) + '\n' + SHRINK.weigh([{ name: m.name, geometry: g }]); })
```

<p>It prints:</p>

```
Knight_Helmet_A: 13758 tris, 41274 verts (3.00 per tri), 2.91 MB [normal position tangent uv uv1 uv2 uv3]
Knight_Helmet_A: 13758 tris, 7499 verts (0.55 per tri), 0.34 MB [normal position tangent uv]
```

<p>The same 13,758 triangles, on 7,499 vertices instead of 41,274, in 0.34 MB instead of 2.91, with three attributes dropped. 0.55 vertices per triangle is what a shared mesh looks like.</p>

<h2><span class="step">7</span> Plan them all</h2>

<p class="lede">Select every knight mesh by class, keep the plan in a global for the next step, and print the total. <code>skipped</code> lists any mesh the tool refused (skinned, morph targets, a list of materials); here none:</p>

```
SHRINK.plan(SHRINK.meshes('.knight')).then(({ plan, skipped }) => { globalThis.PLAN = plan; const sum = f => [...plan].reduce((s, [m, g]) => s + f(m, g), 0); return plan.size + ' meshes planned, skipped: ' + (skipped.join(', ') || 'none') + '\n' + (sum(m => SHRINK.bytes(m.geometry)) / 1048576).toFixed(1) + ' MB -> ' + (sum((m, g) => SHRINK.bytes(g)) / 1048576).toFixed(1) + ' MB; verts ' + sum(m => m.geometry.attributes.position.count) + ' -> ' + sum((m, g) => g.attributes.position.count); })
```

<p>It prints:</p>

```
25 meshes planned, skipped: none
54.8 MB -> 6.5 MB; verts 767958 -> 146870
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/shrink-bytes.png" alt="A stacked bar chart of the knight's geometry bytes by attribute: before, a long bar of 54.8 MB made of position, normal, tangent, four UV sets and the index; after, a short bar of 6.5 MB. A table beneath lists each attribute's change, for example position 8.8 to 1.7 MB and the three extra UV sets 17.6 to 0.0 MB.">
<figcaption>Where the bytes went, from the byte counts of the 25 meshes. The three extra UV sets are 17.6 MB that nothing needed; welding takes position and normal from 8.8 MB each to 1.7; narrowing takes tangent from 11.7 MB to 1.1.</figcaption>
</figure>

<h2><span class="step">8</span> Apply, as undo steps</h2>

<p class="lede">Apply the plan. Each mesh is one command, so Undo steps back through them, and the output says what was done:</p>

```
SHRINK.apply(PLAN)
```

<p>It prints:</p>

```
25 meshes shrunk (one undo step each)
```

<p>Now weigh the helmet again, and check that the labels and the texture channels came through:</p>

```
SHRINK.weigh(SHRINK.meshes('.helmet'))
```

<p>It prints:</p>

```
Knight_Helmet_A: 13758 tris, 7499 verts (0.55 per tri), 0.34 MB [normal position tangent uv]
Knight_Helmet_B: 3242 tris, 2049 verts (0.63 per tri), 0.09 MB [normal position tangent uv]
Knight_Helmet_C: 18 tris, 34 verts (1.89 per tri), 0.00 MB [normal position tangent uv]
```

<p>It prints:</p>

```
JSON.stringify({ shield: $S('.shield').nodes.map(n => n.name), sword: $S('.sword').nodes.length, channels: Object.fromEntries(Object.entries(SHRINK.meshes('#Knight_Helmet_A')[0].material).filter(([k, t]) => t && t.isTexture).map(([k, t]) => [k, t.channel])) })
```

<p>It prints:</p>

```
{"shield":["Knight_Shield_A","Knight_Shield_C"],"sword":6,"channels":{"map":0,"normalMap":0,"roughnessMap":0,"metalnessMap":0}}
```

<p>Selectors, names and classes are untouched (shrinking swaps the geometry, not the object), and all four maps now read set 0.</p>

<h2><span class="step">9</span> Check that the picture did not change</h2>

<p class="lede">Byte counts say nothing about whether the knight still looks like the knight. Render the same view before and after and compare the pixels:</p>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/shrink-compare.png" alt="Three panels of the bronze armoured knight: before shrinking, after shrinking, and a black difference image with a faint speckle of the knight's outline, brightened twenty times.">
<figcaption>Before (767,958 vertices), after (146,870) and the difference, brightened 20 times so that it shows at all. Over the knight&#39;s 640 × 865 pixels the largest difference in any colour channel is 2 out of 255, and no pixel differs by more than 8.</figcaption>
</figure>

<p>The tiny speckle is most likely the 16-bit rounding of tangents and UVs; I did not isolate the cause. Undo was checked the same way: undoing the 25 commands returned 767,958 vertices, redoing them 146,870, with 255,986 triangles throughout. (One thing Undo does not put back is the texture channel: it was set directly, which is harmless because the restored UV sets are identical copies.)</p>

<h2><span class="step">10</span> What it will not do</h2>

<ul>
<li><strong>It does not touch skinned meshes, meshes with morph targets, or meshes with a list of materials.</strong> They go in <code>skipped</code>, and no rule for them was tried here.</li>
<li><strong>Normals stay 32-bit.</strong> Three components of 16 bits is 6 bytes, which WebGPU does not accept as a vertex stride; tangents (4 components) and UVs (2) are safe. <code>quantize</code> also leaves any UV outside 0 to 1 alone.</li>
<li><strong>Welding keeps seams.</strong> Vertices merge only when they agree on position, normal, tangent and UV (to six decimals), so a hard edge or a texture seam stays split, as it must.</li>
<li><strong>A real second UV set is kept.</strong> Only an exact copy is dropped. A mesh with a genuine <code>uv1</code> for a baked light map keeps it.</li>
<li><strong>Tested on one model.</strong> Everything above was run on the knight (25 meshes, one shared material). The skip rules and the keep-a-different-set rule are written but were not exercised by a mesh that triggers them.</li>
<li><strong>What git stores was not measured.</strong> The numbers are the geometry in memory. A saved scene writes arrays in its own format, so check the size of the committed assets, not just this figure.</li>
</ul>

<h2><span class="step">11</span> Save it</h2>

<div class="note"><strong>Commit from the Git tab, over HTTPS or localhost</strong> (see the last step of the knight tutorial for why plain <code>http://</code> fails). Mind the licence of the model before the repository is public: a scene file holds the geometry and textures.</div>

<div class="note" id="sources"><strong>The model.</strong> Fantasy Knight by illustros, <a href="https://sketchfab.com/3d-models/fantasy-knight-ebb8b121bfd24cb6877f4ecbb125fae3">on Sketchfab</a>, under the Sketchfab Standard licence (<a href="https://sketchfab.com/licenses">sketchfab.com/licenses</a>). The code on this page builds on three.js&#39;s <code>BufferGeometryUtils.mergeVertices</code> and the editor&#39;s <code>SetGeometryCommand</code>.</div>

<section class="credits" id="credits">
<h2>Credits and licences</h2>
<h3>People</h3>
<ul>
<li><a href="https://tejaswigowda.com/">Tejaswi Gowda</a> <span class="lic">(script, scene)</span></li>
</ul>
<h3>Assets</h3>
<ul>
<li><a href="https://sketchfab.com/3d-models/fantasy-knight-ebb8b121bfd24cb6877f4ecbb125fae3">Fantasy Knight</a>: illustros (Sketchfab). Measured and charted here; not embedded <span class="lic">Licence: Sketchfab Standard.</span></li>
</ul>
<h3>Tools</h3>
<p>None used.</p>
</section>

<div class="tutorial-footer">
<a href="https://strataeditor.dev/about/tutorials/">← All tutorials</a> · <a href="https://strataeditor.dev/about/">About</a>
</div>
