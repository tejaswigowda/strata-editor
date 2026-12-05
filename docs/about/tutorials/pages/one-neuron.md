---
slug: one-neuron
title: Show what one neuron can decide, in 3D
status: published
description: Turn a single artificial neuron into a cut through the corners of a square and then a cube, light the corners it fires for, show the one pattern no cut can make and why (two diagonals share a middle point), grow the square into a cube, and end on the table of exact counts up to ten inputs — all with the JS Shell, the Universal Timeline, .change() labels and the camera sequence.
image: asset:images/thumbs/one-neuron.jpg
---

<div class="strata-tutorial-a-plus-b-cubed"></div>

# Show what one neuron can decide, in 3D

[All tutorials](https://strataeditor.dev/about/tutorials/)

<div class="wc-embed allow-popups" title="Show what one neuron can decide, in 3D: interactive example"><a href="https://strataeditor.dev/#repo=tejaswigowda/test1@a45df5d9b0177f0297adedfa6d751b73824e867d&amp;file=one-neuron.json&amp;present=true">Open embed</a></div>

<p class="tagline">An 82-second film about the simplest piece of every neural network: one neuron that adds up its inputs, each with a weight, and fires when the total passes a threshold. With two inputs the four ways of setting them are the corners of a square, and a neuron is one straight cut across it: the corners on the bright side are the ones it fires for. The film lights the corners for five neurons, shows the one pattern no cut can make and the reason, grows the square into a cube for three inputs, and ends on how many patterns one neuron can make with up to ten inputs. It is built by hand with the JS Shell. Open the <a href="https://strataeditor.dev/">editor</a>, load an empty scene, open the <strong>Shell</strong> tab and paste each block in order, or open the finished scene, <a href="https://strataeditor.dev/#repo=tejaswigowda/test1&amp;file=one-neuron.json&amp;branch=main">one-neuron.json</a> (<a href="#open-finished">the last step</a>).</p>

<h3 id="watch-the-film">Watch in English or Español</h3>

**One film, two narration tracks on the same timeline.** Each English line and its Spanish counterpart use the same cue window, not one after the other. Use **Audio** in the upper-right corner to choose **English** or **Español**; only the selected track plays. Use the **subtitles** control to choose either language independently or turn subtitles off.

Both narrations were generated locally in [Dub WebCLI](https://dub.webcli.app/) using **Best · fp32**, the largest available Kokoro model file (326 MB): **Heart** for English and **Dora** for Spanish. Spanish uses Spanish phonemization, not an English voice reading Spanish text. WebGPU accelerates synthesis; these floating-point outputs are not claimed byte-identical across devices.

![](video:videos/one-neuron@v2)

[English timing report](asset:renders/one-neuron/narration/en.report.json) · [Spanish timing report](asset:renders/one-neuron/narration/es.report.json) · [English SRT](asset:renders/one-neuron/narration/en.srt) · [Spanish SRT](asset:renders/one-neuron/narration/es.srt). Each report records the model revision, voice, audio hash, and measured cue durations.

**1:23.8**, 1080p at 30 fps (2,514 frames: the 81.8-second timeline plus a two-second hold). The Spanish is a hand translation written for the same windows; a native speaker has not reviewed it, and neither track has been listened to. The film was rendered and published once without narration by mistake (\<code>one-neuron/v1\</code>, kept because a tag never moves); the film above is \<code>v2\</code>.

<h2><span class="step">1</span> The plan: corners, a cut, and a count</h2>

<p class="lede">A neuron with inputs <em>x</em>, <em>y</em> (and later <em>z</em>), each 0 or 1, fires when <em>w₁x + w₂y + w₃z</em> is more than a threshold <em>t</em>. Every way of setting the inputs is a corner: with two inputs, the four corners of a square; with three, the eight corners of a cube. The neuron's rule is a flat cut, a line across the square or a plane through the cube, and the corners on its bright side are the ones it fires for. So the question "which patterns can one neuron make?" is the question "which ways of lighting the corners can one flat cut produce?"</p>

<table class="cuts">
	<tr><th>Inputs</th><th>Corners</th><th>Ways to light them</th><th>Ways one cut can make</th></tr>
	<tr><td>2</td><td>4 (a square)</td><td>16</td><td>14</td></tr>
	<tr><td>3</td><td>8 (a cube)</td><td>256</td><td>104</td></tr>
	<tr><td>10</td><td>1,024</td><td>a number with 309 digits</td><td>4,728,660,917,276,019,846,718</td></tr>
</table>

The plan for the clock (all times in seconds):

<table class="cuts">
	<tr><th>Time</th><th>What happens</th></tr>
	<tr><td>1.3</td><td>The title, over the four corners of a square</td></tr>
	<tr><td>4.8 – 19.1</td><td>Five neurons, one every 3.2 seconds: the cut moves, the rule is written, its corners light up</td></tr>
	<tr><td>22.7 – 29.8</td><td>x or y but not both: the cut tries three ways and fails every time</td></tr>
	<tr><td>30.1 – 36.5</td><td>Why: the two diagonals cross at one middle point</td></tr>
	<tr><td>37.8 – 40.6</td><td>The square grows into a cube</td></tr>
	<tr><td>42.6 – 55</td><td>Four neurons cut the cube: all three, majority, a weighted one, any</td></tr>
	<tr><td>58.6 – 70.2</td><td>The count, row by row, from 2 inputs to 10</td></tr>
	<tr><td>76.4</td><td>Cut to the end card</td></tr>
</table>

The cameras cut at 37.6, 58.1 and 76.4 s. The pace is slow on purpose: each neuron gets 3.2 seconds, so there is time to read the rule and see which corners light before the next one takes over. Everything below is a paste into the Shell, in order, into a scene that is empty.

<h2><span class="step">2</span> A room, a floor and two lights</h2>

<p class="lede">The same room as the (a + b)³ proof: a box seen from the inside, a floor just under the corners for the shadows, a key light up and to the right and a soft fill. The fill is a <code>HemisphereLight</code>, which the Shell has only as <code>THREE.HemisphereLight</code>.</p>

```javascript
// a room around the scene: walls, ceiling and floor in one box seen from the inside
const room = new Mesh(new BoxGeometry(80, 40, 80),
  new MeshStandardMaterial({ color: 0x1d2550, roughness: 0.95, metalness: 0, side: THREE.BackSide }));
room.name = 'Room';
room.position.set(0, 2, 0);
room.receiveShadow = true;
editor.execute(new AddObjectCommand(editor, room));

// a floor just under the corners, so the shadows have somewhere to land
const floor = new Mesh(new PlaneGeometry(60, 60), new MeshStandardMaterial({ color: 0x182046, roughness: 0.9, metalness: 0 }));
floor.name = 'Floor';
floor.rotation.x = -Math.PI / 2;
floor.position.y = -3;
floor.receiveShadow = true;
editor.execute(new AddObjectCommand(editor, floor));

// one key light up and to the right, one soft fill
const key = new PointLight(0xfff1dd, 5.5, 0, 0);
key.name = 'KeyLight';
key.position.set(7, 11, 9);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0004;
key.shadow.radius = 4;
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 90;
editor.execute(new AddObjectCommand(editor, key));
editor.execute(new AddObjectCommand(editor, Object.assign(new THREE.HemisphereLight(0xdde6ff, 0x5a66b8, 1.2), { name: 'FillLight' })));
$S('#Room, #Floor').addClass('environment');
$S('#KeyLight, #FillLight').addClass('light').nodes.length      // 2
```

<h2><span class="step">3</span> The corners and the edges</h2>

<p class="lede">One loop builds the eight corners. A corner is a group named after its inputs, <code>c101</code> for x = 1, y = 0, z = 1, holding two spheres: a grey one that is always there and a slightly bigger coral one that fades in when the corner is lit. The film starts with two inputs, so all eight corners start on the front face (z = 1): the four back corners wait there, invisible, and slide back in step 11. A thin rod joins every two corners that differ in one input; the four on the front face are there from the start, and the other eight are built where they will be once the cube has grown, at opacity 0.</p>

```javascript
// the corners: one for each way of setting the inputs x, y and z to 0 or 1. A corner is a group named after its bits
// (c101 is x = 1, y = 0, z = 1) holding two spheres: a grey one that is always there, and a coral one that fades in when the corner is lit.
// Every corner starts on the front face (z = 1); the four back corners wait there, invisible, until the cube grows in step 11.
const R = 1.6;                                        // a 0 sits at -R, a 1 at +R
const ON = 0xff4d6a, OFF = 0x5a6380;
const ids = [];
for (const x of [0, 1]) for (const y of [0, 1]) for (const z of [0, 1]) {
  const id = '' + x + y + z;
  ids.push(id);
  const corner = new Group();
  corner.name = 'c' + id;
  corner.position.set(R * (2 * x - 1), R * (2 * y - 1), R);
  corner.userData.bits = [x, y, z];
  const off = new Mesh(new THREE.SphereGeometry(0.28, 32, 16),
    new MeshStandardMaterial({ color: OFF, roughness: 0.6, transparent: true, opacity: z ? 1 : 0 }));     // the back four are invisible for now
  off.name = 'off' + id;
  const on = new Mesh(new THREE.SphereGeometry(0.34, 32, 16),
    new MeshStandardMaterial({ color: ON, emissive: ON, emissiveIntensity: 0.8, transparent: true, opacity: 0 }));
  on.name = 'on' + id;
  off.castShadow = on.castShadow = true;
  corner.add(off, on);
  editor.execute(new AddObjectCommand(editor, corner));
}
$S(ids.map(id => '#c' + id).join(', ')).addClass('corner');
$S(ids.map(id => '#off' + id).join(', ')).addClass('off');
$S(ids.map(id => '#on' + id).join(', ')).addClass('on');

// the edges: a thin rod between every two corners that differ in one input. The four on the front face are there from the start;
// the other eight are built where they will be once the cube has grown, invisible until then.
const P = b => [0, 1, 2].map(i => R * (2 * b[i] - 1));
function rod(a, b, name) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
  const m = new Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 12),
    new MeshStandardMaterial({ color: 0xc9d3ff, emissive: 0x8090ff, emissiveIntensity: 0.4, transparent: true, opacity: 1 }));
  m.name = name;
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  editor.execute(new AddObjectCommand(editor, m));
  return m;
}
const front = [], rest = [];
for (const a of ids) for (const b of ids) {
  if (a >= b || [0, 1, 2].filter(i => a[i] !== b[i]).length !== 1) continue;
  const e = rod(P([...a].map(Number)), P([...b].map(Number)), 'e' + a + '-' + b);
  if (a[2] === '1' && b[2] === '1') front.push(e.name); else { e.material.opacity = 0; rest.push(e.name); }
}
$S(front.map(n => '#' + n).join(', ')).addClass('edge').addClass('edgefront');
$S(rest.map(n => '#' + n).join(', ')).addClass('edge').addClass('edgeback');
[ids.length, front.length, rest.length]      // [8, 4, 8]
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl-square.png" alt="Four grey spheres at the corners of a square, joined by pale rods, under the title What can one neuron decide?">
<figcaption>3.2 seconds in: two inputs, four corners.</figcaption>
</figure>

<h2><span class="step">4</span> The cut, and the one helper</h2>

<p class="lede">The cut is a pale, see-through plane. Turning a neuron into a plane is a line of algebra, and the film does it nine times, so this block keeps one small helper on <code>window</code> where later pastes can find it. <code>NL.pose(w, t)</code> takes the weights and the threshold and returns the plane's position and rotation (in degrees, as <code>animate</code> wants them): with a 0 sitting at −R and a 1 at +R, the plane is <em>w·p = R(2t + 1 − Σw)</em>, halfway between the last corner that stays dark and the first one that lights. <code>NL.fires(w, t, id)</code> says whether the neuron fires for a corner, and <code>NL.show(at, lit, ids, onDelay)</code> fades the coral spheres so that exactly those corners are lit: the ones that go dark fade out at <code>at</code>, as the plane leaves, and the ones that light fade in <code>onDelay</code> seconds later, as it arrives, so the old neuron's corners are never lit under the new rule's words. The plane does not write depth (<code>depthWrite: false</code>), so it never hides a sphere behind it. <code>window</code> is cleared when the page reloads, so if you reload between pastes, paste this step again: steps 9, 10 and 11 stop with &ldquo;Paste step 4 first&rdquo; instead of failing on a missing <code>NL</code>.</p>

```javascript
// the cut: one pale plane. Wherever it stands, the corners on its bright side are the ones the neuron fires for.
const cut = new Mesh(new PlaneGeometry(6, 6),
  new MeshStandardMaterial({ color: 0x8fcfff, emissive: 0x4fa8e0, emissiveIntensity: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false }));
cut.name = 'Cut';
cut.castShadow = false;
editor.execute(new AddObjectCommand(editor, cut));
$S('#Cut').addClass('cut');

// One helper for the rest of the film, kept on window so that later pastes can use it.
// A neuron with weights w (one per input) and a threshold t fires when w·b > t, where b is 0 or 1 per input.
// pose() turns that rule into the plane that splits the corners the same way: the plane w·p = R(2t + 1 - Σw),
// halfway between the last corner that stays dark and the first one that lights. show() fades the coral spheres
// so that exactly the listed corners are lit: the ones that go dark fade out at `at`, as the plane leaves, and the ones
// that light fade in at `at + onDelay`, as it arrives. It remembers what is lit for the next call.
window.NL = {
  R: 1.6,
  pose(w, t) {
    const n = new THREE.Vector3(...w), len = n.length(), sum = w[0] + w[1] + w[2];
    const D = this.R * (2 * t + 1 - sum) / len;
    n.normalize();
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n), 'XYZ');
    return { position: n.clone().multiplyScalar(D).toArray(), rotation: [e.x, e.y, e.z].map(THREE.MathUtils.radToDeg) };
  },
  fires(w, t, id) { return w[0] * +id[0] + w[1] * +id[1] + w[2] * +id[2] > t; },
  lit: {},
  show(at, litIds, ids, onDelay = 0) {
    for (const id of ids) {
      const want = litIds.includes(id), was = !!this.lit[id];
      if (want !== was) $S('#on' + id).at(want ? at + onDelay : at).fade(was ? 1 : 0, want ? 1 : 0, 0.65);
      this.lit[id] = want;
    }
  }
};
NL.pose([1, 1, 0], 1)      // the AND neuron's plane: position and rotation (degrees)
```

The last line prints the plane for the AND neuron, `x + y > 1`: it stands at (0.8, 0.8, 0), facing the corner where both inputs are 1.

<h2><span class="step">5</span> Four cameras</h2>

<p class="lede">The same <code>orbit</code> helper as in the (a + b)³ proof writes each camera's keys: a slow drift in front of the square, a wider circle round the cube while it grows and is cut, and a gentle move along the table of counts, which sits to the right of the cube. The end card hangs on the left-hand wall, well away from the table, so its camera has a clear view.</p>

```javascript
// four cameras: one in front of the square, one that circles the cube, one for the table of counts, and one for the end card
function addCamera(name, fov) {
  const cam = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 400);
  cam.name = name;
  editor.execute(new AddObjectCommand(editor, cam));
  return cam;
}
// a move around a point: azimuth in degrees (0 = straight in front), a radius and a height, one key every `step` seconds
function orbit(cam, t0, t1, az0, az1, radius, y0, y1, aim, step = 3) {
  const n = Math.max(1, Math.round((t1 - t0) / step)), keys = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, az = THREE.MathUtils.degToRad(az0 + (az1 - az0) * u);
    keys.push({ t: t0 + (t1 - t0) * u, pos: [aim[0] + radius * Math.sin(az), y0 + (y1 - y0) * u, aim[2] + radius * Math.cos(az)], lookAt: aim });
  }
  $S('#' + cam.name).setKeys(keys, { smooth: true });
  cam.position.set(...keys[0].pos);           // where the camera waits before its move starts
  cam.lookAt(...aim);
}
const front = addCamera('camFront', 40), cube = addCamera('camCube', 40), table = addCamera('camTable', 40), card = addCamera('camCard', 50);
orbit(front, 0.001, 37.6, 16, 6, 12.5, 1.6, 1.2, [0, 0.3, 0.8], 6.4);       // in front of the square, drifting slowly to the left
orbit(cube, 37.6, 58.1, 34, -24, 12.5, 4.2, 3.4, [0, 0.2, 0], 4.8);         // round the cube as it grows and is cut
orbit(table, 58.1, 76.4, 4, -3, 11.5, 1.1, 0.9, [10.6, 0.6, 0], 8);        // the table of counts, to the right of the cube
card.position.set(-14.6, 0.5, 0);                                        // faces the end card, which hangs on the left-hand wall
card.lookAt(-30, 0.5, 0);
$S('#camFront, #camCube, #camTable, #camCard').addClass('camera').nodes.length      // 4
```

<h2><span class="step">6</span> The words</h2>

<p class="lede">Open <strong>Stencils → Mesh → Text</strong> and click it <em>once</em>; this block copies that label 24 times, so every label has the same font. There are three for the film (a title, the neuron's rule and a tally under the corners) and 22 for the table of counts. Three things make words readable in a scene whose camera circles a see-through plane. Each label is flattened to 5% of its depth, because an extruded label seen from the side shows its sides as a blurred second copy. Each is drawn last and over everything (<code>transparent</code>, <code>depthTest: false</code>, <code>renderOrder: 10</code>), so the plane never fogs it. And the rule is pink, not blue, so it stays readable where it crosses the pale-blue plane.</p>

The font has no ≥ or ≤, so the rules are written with > and \<. With inputs that are 0 or 1, `x + y > 1` and `x + y ≥ 2` are the same rule.

```javascript
// the words: a title, the neuron's rule, a tally under the corners, and the table of counts to the right.
// Every label is a copy of the one Text stencil, so they share its font; a label's text starts at its own origin.
const tpl = $S('#Text').nodes[0];
const WHITE = 0xffffff, PINK = 0xff9fb0, GOLD = 0xffb703, GREY = 0x9aa3c7, CORAL = 0xff4d6a;
const LABELS = [                                       // name, colour, scale, x, y
  ['Title', WHITE, 0.42, -4.1, 3.5], ['Rule', PINK, 0.34, -4.1, 2.75], ['Tally', GOLD, 0.34, -4.1, -2.6],
  ['hInputs', GREY, 0.24, 6.0, 3.65], ['hCount', GREY, 0.24, 7.2, 3.65]
];
for (let n = 2; n <= 10; n++) {                        // one row per number of inputs, n = 2 at the top
  const y = 3.0 - 0.62 * (n - 2), c = n === 10 ? CORAL : WHITE;
  LABELS.push(['n' + n, c, 0.36, 6.0, y], ['v' + n, c, 0.36, 7.2, y]);
}
LABELS.push(['y9', GREY, 0.3, 15.0, 3.0 - 0.62 * 7], ['y10', CORAL, 0.3, 15.0, 3.0 - 0.62 * 8]);
for (const [name, color, s, x, y] of LABELS) {
  const label = name === 'Title' ? tpl : new Mesh(tpl.geometry.clone(), tpl.material.clone());
  label.name = name;
  label.material.color = new Color(color);
  label.material.emissive = new Color(color);
  label.material.emissiveIntensity = 0.7;
  label.scale.set(s, s, s * 0.05);                     // flat: an extruded label seen from the side shows its sides as a second, blurred copy
  label.position.set(x, y, 0);
  label.material.transparent = true;                   // drawn last and over everything, so the see-through plane never hides the words
  label.material.depthTest = false;
  label.renderOrder = 10;
  label.castShadow = false;
  if (name !== 'Title') editor.execute(new AddObjectCommand(editor, label));
}
$S(LABELS.map(l => '#' + l[0]).join(', ')).addClass('label').nodes.length      // 25
```

<h2><span class="step">7</span> The end card</h2>

<p class="lede">Open <strong>Stencils → Mesh → Call card</strong> and click it. This block makes it landscape, hangs it on the left-hand wall (x = −30), turns it to face the end camera (a quarter turn about Y turns its front, local +Z, towards +X) and makes it invisible until its fade-in.</p>

```javascript
// the end card: the Call card stencil, landscape, hung on the left-hand wall and facing the end camera
const card = $S('#callcard').nodes[0];
card.userData.width = 3.2;
card.userData.height = 1.8;
card.geometry = new PlaneGeometry(3.2, 1.8);
$S('#callcard').moveTo(-30, 0.5, 0).scaleTo(8);
card.rotation.set(0, Math.PI / 2, 0);
card.material.opacity = 0;
$S('#callcard').addClass('card').nodes.length      // 1
```

<h2><span class="step">8</span> The camera sequence</h2>

<p class="lede">Four shots, kept in <code>scene.userData.renderShots</code>: the square, the cube, the table and the card, each entered with a cross-fade except the first.</p>

```javascript
// the camera sequence: which camera takes over when, and how (a cross-fade into every shot but the first)
const cams = Object.fromEntries(['camFront', 'camCube', 'camTable', 'camCard'].map(n => [n, $S('#' + n).nodes[0]]));
const cuts = [[0, 'camFront'], [37.6, 'camCube'], [58.1, 'camTable'], [76.4, 'camCard']];
editor.scene.userData.renderShots = cuts.map(([at, name], i) => ({
  id: 'shot-' + name, at, camera: cams[name].uuid, transition: i === 0 ? 'cut' : 'fade', transitionDur: 1
}));
editor.work.touch();
editor.scene.userData.renderShots.length      // 4
```

<h2><span class="step">9</span> Two inputs: five neurons</h2>

<p class="lede">Every label starts empty (<code>change('')</code> at 0 s), and the title appears at 1.3 s. The plane fades in at 3.5 s, and then every 3.2 seconds a neuron takes over: the plane <code>animate</code>s to that neuron's pose in 1.45 s, the rule is written above the square, the corners of the old neuron go dark as the plane leaves, and the corners the new neuron fires for light up as it arrives. The five are <code>x &gt; 0</code>, AND, OR, NOR and <code>x &gt; y</code>. None of the lit sets is written by hand: <code>NL.fires</code> works each one out from the rule, so the picture cannot disagree with the words.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// two inputs: the four corners of the front face, and five neurons. Each neuron is a rule; the plane moves to where
// that rule cuts the square, the rule is written above, and the corners it fires for light up as the plane arrives.
const SQ = ['001', '011', '101', '111'];               // the front face: x and y vary, z = 1
const POSES = [                                        // weights (x, y, z), threshold, the rule as written, when
  [[1, 0, 0], 0, 'fire if x > 0', 4.8],
  [[1, 1, 0], 1, 'fire if x + y > 1   (AND)', 8],
  [[1, 1, 0], 0, 'fire if x + y > 0   (OR)', 11.2],
  [[-1, -1, 0], -1, 'fire if x + y < 1   (NOR)', 14.4],
  [[1, -1, 0], 0, 'fire if x > y', 17.6]
];
$S('.label').at(0).change('');
$S('#Title').at(1.3).change('What can one neuron decide?', { transition: 'fade', dur: 500 });
$S('#Cut').at(3.5).fade(0, 0.35, 1);
for (const [w, t, text, at] of POSES) {
  $S('#Cut').at(at).animate({ to: NL.pose(w, t) }, 1450, 'ease-in-out');
  $S('#Rule').at(at).change(text, { transition: 'fade', dur: 500 });
  NL.show(at, SQ.filter(id => NL.fires(w, t, id)), SQ, 1.45);
}
$S('#Tally').at(20.2).change('14 of the 16 patterns', { transition: 'fade', dur: 500 });
NL.lit      // which corners are lit after the last neuron
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl-and.png" alt="The square with a tilted pale-blue plane beside the right-hand corners; only the top-right corner is coral; above, the rule fire if x + y > 1 (AND).">
<figcaption>9.6 seconds in: the AND neuron's plane, with only the top-right corner lit: the corners of the neuron before went dark as the plane left.</figcaption>
</figure>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl-tally.png" alt="The square with one coral corner at the bottom right and a thin diagonal plane beside it; the rule fire if x > y and the tally 14 of the 16 patterns.">
<figcaption>20.8 seconds in: x &gt; y lights a single corner, and the tally says how many of the 16 patterns a cut can make.</figcaption>
</figure>

<h2><span class="step">10</span> The pattern no neuron can make</h2>

<p class="lede">Light two opposite corners, x or y but not both, and no straight cut works: the plane tries three poses and each one is wrong. The reason is a picture. The lit corners lie on one diagonal and the dark corners on the other, and the two diagonals cross at the same middle point. Any cut that puts both lit corners on its bright side puts their middle point there too, and any cut that puts both dark corners on its dark side puts <em>their</em> middle point there. It is the same point, so no cut can do both. In numbers: the two lit inputs add up to the two dark ones (01 + 10 = 00 + 11), and that one equation is a complete proof that no weights exist.</p>

The diagonals and the middle point are three new objects, with class `proof`. The middle point pulses once as it appears, and all three fade out at 36.5 s.

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// the pattern no neuron can make: x or y, but not both. Its two lit corners sit on one diagonal of the square
// and its two dark corners on the other, and the plane tries three ways to split them and fails every time.
const SQ = ['001', '011', '101', '111'];
$S('#Tally').at(22.4).change('');
$S('#Rule').at(22.7).change('fire if x or y, but not both?', { transition: 'fade', dur: 500 });
NL.show(22.7, ['011', '101'], SQ);
[[[1, 0, 0], 0, 24.3], [[0, 1, 0], 0, 26.2], [[1, 1, 0], 0, 28.2]].forEach(([w, t, at]) =>
  $S('#Cut').at(at).animate({ to: NL.pose(w, t) }, 1600, 'ease-in-out'));

// why it fails: the two diagonals cross at the same middle point. A plane with both lit corners on its bright side
// has their middle point on that side too; with both dark corners on its dark side, their middle point is there.
// It is the same point, so no plane can do both. (The two lit inputs add up to the two dark ones: 01 + 10 = 00 + 11.)
const R = NL.R, at = id => [R * (2 * +id[0] - 1), R * (2 * +id[1] - 1), R];
function diagonal(a, b, color, name) {
  const A = new THREE.Vector3(...at(a)), B = new THREE.Vector3(...at(b));
  const m = new Mesh(new THREE.CylinderGeometry(0.07, 0.07, A.distanceTo(B), 16),
    new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, transparent: true, opacity: 0 }));
  m.name = name;
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  m.castShadow = false;
  editor.execute(new AddObjectCommand(editor, m));
}
diagonal('011', '101', 0xff4d6a, 'DiagLit');
diagonal('001', '111', 0xc9d3ff, 'DiagDark');
const mid = new Mesh(new THREE.SphereGeometry(0.2, 32, 16),
  new MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1, transparent: true, opacity: 0 }));
mid.name = 'Mid';
mid.position.set(0, 0, R + 0.05);
editor.execute(new AddObjectCommand(editor, mid));
$S('#DiagLit, #DiagDark, #Mid').addClass('proof');

$S('#Cut').at(30.1).fade(0.35, 0.08, 0.8);
$S('#DiagLit').at(30.7).fade(0, 1, 1);
$S('#DiagDark').at(31.5).fade(0, 1, 1);
$S('#Mid').at(32.5).fade(0, 1, 0.65);
$S('#Mid').at(32.6).animate({ to: { scale: 1.8 } }, 800, 'ease-out').animate({ to: { scale: 1 } }, 800, 'ease-in');
$S('#Tally').at(33).change('same middle point: no cut works', { transition: 'fade', dur: 500 });
$S('.proof').at(36.5).fade(1, 0, 1);
$S('.proof').nodes.length      // 3
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl-midpoint.png" alt="The square with two coral corners on one diagonal and two grey corners on the other; a coral rod and a pale rod cross at a white sphere in the middle; the tally reads same middle point: no cut works.">
<figcaption>33.6 seconds in: the two diagonals share one middle point, so no cut can separate them.</figcaption>
</figure>

<h2><span class="step">11</span> Three inputs: a cube</h2>

<p class="lede">The XOR lights go out and the title changes. The four back corners slide from the front face to z = −R, their grey spheres fading in as they go, and the other eight edges fade in once they have arrived. Now the plane tilts in three dimensions, and four neurons cut the cube: all three inputs, a majority of three, a weighted rule in which x counts twice, and any input. The weighted one is the point of the weights: <code>2x + y + z &gt; 2</code> fires whenever x is on together with one other input, which no rule with equal weights can say.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// three inputs: the square grows into a cube. The four back corners slide back to z = -R and their grey spheres appear;
// the other eight edges fade in once they arrive. Then four neurons cut the cube, the plane now tilted in three dimensions.
const ALL = ['000', '001', '010', '011', '100', '101', '110', '111'];
const BACK = ALL.filter(id => id[2] === '0');
NL.show(37.8, [], ALL);                                // the XOR pattern goes out
$S('#Rule').at(37.8).change('');
$S('#Tally').at(37.8).change('');
$S('#Title').at(37.8).change('Three inputs: a cube', { transition: 'fade', dur: 500 });
for (const id of BACK) {
  $S('#c' + id).at(38.4).animate({ to: { positionZ: -NL.R } }, 2560, 'ease-in-out');
  $S('#off' + id).at(38.4).fade(0, 1, 1.3);
}
$S('.edgeback').at(40.6).fade(0, 1, 1);
$S('#Cut').at(39.4).fade(0.08, 0.35, 1);

const POSES = [
  [[1, 1, 1], 2, 'fire if x + y + z > 2   (all three)', 42.6],
  [[1, 1, 1], 1, 'fire if x + y + z > 1   (majority)', 45.8],
  [[2, 1, 1], 2, 'fire if 2x + y + z > 2   (x counts twice)', 49],
  [[1, 1, 1], 0, 'fire if x + y + z > 0   (any)', 52.2]
];
for (const [w, t, text, at] of POSES) {
  $S('#Cut').at(at).animate({ to: NL.pose(w, t) }, 1450, 'ease-in-out');
  $S('#Rule').at(at).change(text, { transition: 'fade', dur: 500 });
  NL.show(at, ALL.filter(id => NL.fires(w, t, id)), ALL, 1.45);
}
$S('#Tally').at(55).change('104 of the 256 patterns', { transition: 'fade', dur: 500 });
Object.keys(NL.lit).filter(id => NL.lit[id]).length      // 7 corners lit by "any"
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl-grow.png" alt="The cube half grown: the back corners sliding away from the front face, a pale plane in front, and the title Three inputs: a cube.">
<figcaption>40 seconds in: the square growing into a cube.</figcaption>
</figure>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl-weighted.png" alt="The cube with a tilted plane through it and three coral corners on one side; the rule fire if 2x + y + z > 2 (x counts twice).">
<figcaption>50.6 seconds in: a weighted neuron, in which x counts twice.</figcaption>
</figure>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl-cube.png" alt="The cube with seven coral corners and one grey corner cut off by the plane; the rule fire if x + y + z > 0 (any) and the tally 104 of the 256 patterns.">
<figcaption>55.7 seconds in: "any" lights seven corners; one cut can make 104 of the 256 patterns.</figcaption>
</figure>

<h2><span class="step">12</span> The count</h2>

<p class="lede">The table on the right is the sequence A000609 in the On-Line Encyclopedia of Integer Sequences: for each number of inputs, how many different patterns one neuron can make. The rows appear one by one from 59.2 s, and the last two also get their year: nine inputs were counted in 2006 (N. Gruzling), and ten in 2026 (T. Gowda, arXiv:2612.02719). The ten-input row is coral and pulses once as it lands. The end card fades in as the last camera arrives.</p>

```javascript
// the count, input by input: the number of different patterns one neuron can make (OEIS A000609).
// Each row appears a little after the one above; the last two rows also get the year they were first counted.
const COUNTS = {
  2: '14', 3: '104', 4: '1,882', 5: '94,572', 6: '15,028,134', 7: '8,378,070,864',
  8: '17,561,539,552,946', 9: '144,130,531,453,121,108', 10: '4,728,660,917,276,019,846,718'
};
const show = (sel, at, text) => $S(sel).at(at).change(text, { transition: 'fade', dur: 500 });
show('#hInputs', 58.6, 'inputs');
show('#hCount', 58.6, 'patterns one neuron can make');
for (let n = 2; n <= 9; n++) { show('#n' + n, 59.2 + 0.88 * (n - 2), String(n)); show('#v' + n, 59.2 + 0.88 * (n - 2), COUNTS[n]); }
show('#y9', 66.6, '2006');
show('#n10', 68.6, '10');
show('#v10', 68.6, COUNTS[10]);
show('#y10', 70.2, '2026');
$S('#v10').at(68.6).animate({ to: { scaleX: 0.42, scaleY: 0.42 } }, 650, 'ease-out').animate({ to: { scaleX: 0.36, scaleY: 0.36 } }, 650, 'ease-in');
// the end card fades in as the last camera arrives
$S('#callcard').at(76.8).fadeIn(5);
Object.keys(COUNTS).length      // 9 rows
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl-count.png" alt="A table with two columns, inputs and patterns one neuron can make, from 2 (14) to 10 (4,728,660,917,276,019,846,718); the last row is coral, and the years 2006 and 2026 sit beside the last two rows.">
<figcaption>71.4 seconds in: the count from 2 inputs to 10.</figcaption>
</figure>

<h2><span class="step">13</span> Subtitles</h2>

<p class="lede">Ten cues, kept on the scene (<code>scene.userData.renderSubtitles</code>). They are written to be read aloud: no digits except in the last count, and every number spelled the way it is said.</p>

```javascript
setSubtitles([
  { start: 1.3, end: 7.7, text: 'One artificial neuron adds up its inputs\nand fires if the total is big enough.' },
  { start: 8, end: 14.1, text: 'With two inputs, each pattern is a corner of a square,\nand a neuron is one straight cut.' },
  { start: 14.4, end: 22.1, text: 'Every cut lights up one pattern.\nFourteen of the sixteen can be made this way.' },
  { start: 22.7, end: 29.8, text: 'But light two opposite corners,\nand no cut works.' },
  { start: 30.1, end: 37.1, text: 'Both pairs share the same middle point,\nso no cut can put them on different sides.' },
  { start: 37.8, end: 44.5, text: 'With three inputs the corners make a cube,\nand the cut becomes a tilted plane.' },
  { start: 44.8, end: 57.3, text: 'Each plane is one neuron. A hundred and four\nof the two hundred and fifty-six patterns can be made.' },
  { start: 58.6, end: 66.2, text: 'Add inputs, and the count explodes.' },
  { start: 66.6, end: 75.8, text: 'Nine inputs were counted in two thousand and six.\nTen, in twenty twenty-six: about 4.7 sextillion.' },
  { start: 77.6, end: 81.7, text: 'Made with Strata.' },
]).length   // 10
```

<h3 id="dub">Say it in English and Español with Dub</h3>

<p class="lede">The cues were written to be read aloud, so the next step is to hear whether each one fits its window. Dub does not translate: the Spanish below is written by hand, one line per English cue, with the <em>same</em> start and end times, so the two tracks share one set of windows. Keep the English and Spanish in separate SRT files (<strong>Export .srt</strong> in the Subtitles tab for the English; the Spanish file has the same timestamps).</p>

<ol class="steps">
	<li>Open <a href="https://dub.webcli.app/">dub.webcli.app</a> and load the English SRT. Pick <strong>Heart</strong>, <strong>Best · fp32</strong> and <strong>webgpu</strong>, and press <strong>Dub</strong>. The first run downloads the 326 MB model.</li>
	<li>Read the result table, not just the green line. A cue passes when it has zero collisions <em>and</em> zero overruns; look at how much room is left in the tightest window. Download the WAV and the report.</li>
	<li>Load the Spanish SRT, pick <strong>Dora</strong> with the same model and device, and repeat.</li>
	<li>If a cue does not fit, change the words of that cue or move the beat it describes, then dub both languages again. A changed voice can outgrow a window that used to be valid.</li>
</ol>

<p class="lede"><strong>The conflict, and how it was resolved.</strong> Both tracks had zero collisions and zero overruns on the first pass, but the first Spanish pass left only <strong>0.075 s</strong> in cue 2 (6.025 s of speech in a 6.1 s window; Spanish runs longer than English). That is too close for a different device or voice build. The window could not grow without eating the 0.3 s gaps on either side, so the Spanish line lost one word (&ldquo;solo&rdquo;: <em>una neurona es un solo corte recto</em> became <em>un corte recto</em>) and both were dubbed again. The table is the final pass: every cue has at least <strong>0.325 s</strong> to spare, the English cue 2.</p>

<table class="cuts">
	<tr><th>Cue</th><th>Window (s)</th><th>Length (s)</th><th>English speech (s)</th><th>Español speech (s)</th><th>Least spare (s)</th><th>English / <em>Español</em></th></tr>
	<tr><td>1</td><td>1.3 – 7.7</td><td>6.4</td><td>5.775</td><td>5.575</td><td>0.625</td><td>One artificial neuron adds up its inputs and fires if the total is big enough.<br><em>Una neurona artificial suma sus entradas y se activa si el total es lo bastante grande.</em></td></tr>
	<tr><td>2</td><td>8 – 14.1</td><td>6.1</td><td>5.775</td><td>5.675</td><td>0.325</td><td>With two inputs, each pattern is a corner of a square, and a neuron is one straight cut.<br><em>Con dos entradas, cada patrón es una esquina de un cuadrado, y una neurona es un corte recto.</em></td></tr>
	<tr><td>3</td><td>14.4 – 22.1</td><td>7.7</td><td>5.900</td><td>5.325</td><td>1.800</td><td>Every cut lights up one pattern. Fourteen of the sixteen can be made this way.<br><em>Cada corte ilumina un patrón. Catorce de los dieciséis se pueden hacer así.</em></td></tr>
	<tr><td>4</td><td>22.7 – 29.8</td><td>7.1</td><td>3.500</td><td>3.900</td><td>3.200</td><td>But light two opposite corners, and no cut works.<br><em>Pero ilumina dos esquinas opuestas, y ningún corte funciona.</em></td></tr>
	<tr><td>5</td><td>30.1 – 37.1</td><td>7</td><td>5.075</td><td>6.150</td><td>0.850</td><td>Both pairs share the same middle point, so no cut can put them on different sides.<br><em>Los dos pares comparten el mismo punto medio, así que ningún corte puede ponerlos en lados distintos.</em></td></tr>
	<tr><td>6</td><td>37.8 – 44.5</td><td>6.7</td><td>5.075</td><td>5.375</td><td>1.325</td><td>With three inputs the corners make a cube, and the cut becomes a tilted plane.<br><em>Con tres entradas, las esquinas forman un cubo, y el corte se vuelve un plano inclinado.</em></td></tr>
	<tr><td>7</td><td>44.8 – 57.3</td><td>12.5</td><td>7.050</td><td>6.300</td><td>5.450</td><td>Each plane is one neuron. A hundred and four of the two hundred and fifty-six patterns can be made.<br><em>Cada plano es una neurona. Se pueden hacer ciento cuatro de los doscientos cincuenta y seis patrones.</em></td></tr>
	<tr><td>8</td><td>58.6 – 66.2</td><td>7.6</td><td>2.775</td><td>2.625</td><td>4.825</td><td>Add inputs, and the count explodes.<br><em>Añade entradas, y la cuenta se dispara.</em></td></tr>
	<tr><td>9</td><td>66.6 – 75.8</td><td>9.2</td><td>8.050</td><td>7.175</td><td>1.150</td><td>Nine inputs were counted in two thousand and six. Ten, in twenty twenty-six: about 4.7 sextillion.<br><em>Nueve entradas se contaron en dos mil seis. Diez, en dos mil veintiséis: unos cuatro mil setecientos trillones.</em></td></tr>
	<tr><td>10</td><td>77.6 – 81.7</td><td>4.1</td><td>1.750</td><td>1.425</td><td>2.350</td><td>Made with Strata.<br><em>Hecho con Strata.</em></td></tr>
</table>

<h2><span class="step">14</span> Render it and publish it</h2>

<ol class="steps">
	<li>Open the <strong>Render</strong> tab. The Camera Sequence already holds the four shots from step 8.</li>
	<li>Pick <strong>1920 × 1080</strong> and <strong>30 fps</strong>, leave the mode on <strong>Render (offline)</strong> and <strong>Hard-burn</strong> off (the captions travel as separate English and Spanish tracks), and click <strong>Render &amp; Export</strong>. Offline means every frame is drawn, so it takes as long as it takes: 2,514 frames took about a minute on an M1 Max.</li>
	<li>In the <strong>Publish this render</strong> panel under the render, load the English WAV as the narration, the Spanish WAV as the alternate narration (language code <code>es</code>), and the two SRT files as the default and alternate subtitles. Press <strong>Prepare publish</strong> and read the file list: it should include <code>audio/</code>, <code>audio/es/</code>, <code>subs/en/</code> and <code>subs/es/</code> next to the three picture sizes. Then press <strong>Publish</strong>.</li>
</ol>

<div class="note"><strong>Two things that went wrong, so you can avoid them.</strong> <strong>Render &amp; publish</strong> publishes the moment the set is prepared, with no narration unless the scene itself declares one; that is how the silent <code>v1</code> was published. Use <strong>Render &amp; Export</strong> first, attach the narration, then publish. And the narration is encoded to AAC, which needs a browser that can also <em>decode</em> AAC: the embedded browser in VS Code cannot, so Strata refuses; the publish above was made from desktop Chrome. The scene must also be loaded from a branch (not a pinned commit) so a render can name the commit it came from. Here that commit is <code>a45df5d</code>, and the published <code>render.json</code> records it.</div>

<p class="lede">The film is then served as a master playlist with English and Spanish audio, English and Spanish subtitles and three picture sizes (1080p, 720p, 480p), as the player at the top of this page shows. The narration reports and SRT files are kept next to it in <code>tejaswigowda/renders</code> under <code>one-neuron/narration/</code>.</p>

<h2><span class="step">15</span> Name and class everything</h2>

<p class="lede">Every object was named and given a class as it was made (<code>.corner</code>, <code>.on</code>, <code>.off</code>, <code>.edge</code>, <code>.cut</code>, <code>.camera</code>, <code>.label</code>, <code>.proof</code>, <code>.card</code>, <code>.environment</code>, <code>.light</code>), so this block only checks that nothing slipped through, and then calls <code>requireLabels(true)</code>: from then on a commit is refused while any object is unnamed, duplicated or without a class.</p>

```javascript
// every object was named and classed as it was made; check that nothing slipped through, then lock it in
const left = [];
scene.traverse(o => {
  if (o === scene || o.name.startsWith('__')) return;
  const cls = Array.isArray(o.userData.customClasses) ? o.userData.customClasses : [];
  if (!o.name || cls.length === 0) left.push(o.name || '(unnamed)');
});
if (left.length) throw new Error(left.length + ' objects need a name or a class: ' + left.slice(0, 12).join(', '));
requireLabels(true)      // from here on a commit is refused while anything is unnamed, duplicated or classless
```

<h2 id="open-finished"><span class="step">16</span> Open the finished scene</h2>

<p class="lede"><a href="https://strataeditor.dev/#repo=tejaswigowda/test1&amp;file=one-neuron.json&amp;branch=main">one-neuron.json</a> in <code>tejaswigowda/test1</code> is the scene these blocks build: 8 corners with 16 spheres, 12 edges, the plane, 2 diagonals and a middle point, 25 labels, 4 cameras and the end card, with 4 shots and 10 subtitle cues on an 81.8-second timeline. Open it, then scrub the Animations tab: at 9.6 s the AND neuron is lit, at 33.6 s the diagonals cross, at 40 s the cube is growing, at 56 s seven corners are lit, and from 71 s the ten-input row is on the table. The player at the top is pinned to commit <code>a45df5d</code>, which never goes stale; the link above reads the branch head.</p>

<div class="note"><strong>What was checked, and what differs.</strong> Every block on this page was pasted, one paste at a time, in this order, into an empty scene in the editor (served locally and run headless in Chrome with software WebGL), with the Text stencil and the Call card stencil clicked where the text says so. Every block ran without an error, <code>lint()</code> reported nothing, and the scene was saved with <code>editor.toJSON()</code> and loaded again into a fresh editor with the same 75 objects, 4 shots, 10 cues and an 81.8-second timeline. The film was first built at a faster pace (49.2 seconds) and then slowed down: every time before the cube was multiplied by 1.6, the times after it by 2, and every move and fade by 1.6. The slow version was compared with the fast one event by event: all 112 timeline events pair up with the same targets, operations and values, apart from the end card, which now fades in over 5 seconds, one extra camera key on the table shot, one scale step that is now chained to the pulse before it, and the corner fades that go dark, which now start when the plane leaves (see below). Two fixes were made after looking at frames: a corner that went dark used to stay lit for a moment under the next neuron's rule, so <code>NL.show</code> now fades corners out as the plane leaves and lights them as it arrives; and the last subtitle used to end after the timeline did, so it now ends at 81.7 s. The screenshots are frames of the committed scene at 3.2, 9.6, 20.8, 33.6, 40, 50.6, 55.7 and 71.4 s, seen through the camera the sequence uses at that time (the AND frame shows one lit corner, the weighted frame three). The cues were run through Dub (Kokoro Best · fp32 on WebGPU, voices Heart and Dora): ten cues each, zero collisions and zero overruns, at least 0.325 s to spare. The film was rendered at 1920 × 1080 and 30 fps in desktop Chrome and published as <code>one-neuron/v2</code>. The published master playlist was read (English and Español audio, English and Español subtitles, three picture sizes, 83.8 s), and frames from the published 1080p stream were looked at for 9.6, 40, 56 and 77 s, including the end card with its QR code in the last shot. Not checked: neither narration was listened to, a native Spanish speaker has not reviewed the translation, the frames were not verified as deterministic (Verify was off, and a hardware encoder was used), and the end card's live embed was not tested in the editor (the film bakes the card in). Which corners light for each rule was also checked outside the editor: an exhaustive search over small integer weights gives exactly 14 patterns for two inputs and 104 for three.</div>

<div class="note" id="film-contract"><strong>The film's contract.</strong> <em>Units:</em> none: the corners are 0/1 inputs drawn at ±1.6. <em>Claims:</em> the counts in the table are OEIS A000609 (two inputs to nine from the published sequence; ten from arXiv:2612.02719, approved in the OEIS in December 2026). The no-cut argument for x-or-y-but-not-both is a complete proof for two inputs. <em>Render:</em> <code>one-neuron/v2</code> in <code>tejaswigowda/renders</code>, 1920 × 1080 at 30 fps (2,514 frames, 83.8 s) with English and Español narration and subtitles; made from scene commit <code>a45df5d</code>. <em>Addressable:</em> every object has a name and at least one class, and the scene is marked with <code>requireLabels</code>.</div>

<section class="credits" id="credits">
	<h2>Credits and licences</h2>
	<h3>People</h3>
	<ul>
		<li><a href="https://tejaswigowda.com/">Tejaswi Gowda</a> <span class="lic">(script, scene)</span></li>
	</ul>
	<h3>Assets</h3>
	<p>None used.</p>
	<h3>Tools</h3>
	<ul>
		<li><a href="https://dub.webcli.app/">dub.webcli.app</a> <span class="lic">(GPL-3.0)</span> Separate browser app, not bundled with Strata. The narration is synthetic speech.</li>
		<li><a href="https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX">Kokoro</a> <span class="lic">(Apache-2.0)</span></li>
	</ul>
</section>

<div class="tutorial-footer">
	<a href="https://strataeditor.dev/about/tutorials/">← All tutorials</a> · <a href="https://strataeditor.dev/about/">About</a>
</div>
