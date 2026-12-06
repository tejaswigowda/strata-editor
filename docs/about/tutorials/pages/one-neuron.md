---
slug: one-neuron
title: Show what one neuron can decide, in 3D
status: published
description: Start with what an artificial neuron is, turn yes and no into 1 and 0, build a truth table, and turn each row into a corner of a square. Then show one neuron as a straight cut, the one pattern no cut can make and why, two neurons that do it together, the cube for three inputs, and the exact counts up to ten inputs, with twelve cameras and 34 subtitle cues, English and Español narration, all from the JS Shell.
image: asset:images/thumbs/one-neuron.jpg
---

<div class="strata-tutorial-a-plus-b-cubed"></div>

# Show what one neuron can decide, in 3D

[All tutorials](https://strataeditor.dev/about/tutorials/)

<h3 id="watch-the-film">Watch in English or Español</h3>

**One film, two narration tracks on the same timeline.** Each English line and its Spanish counterpart use the same cue window, not one after the other. Use **Audio** in the upper-right corner to choose **English** or **Español**; only the selected track plays. Use the **subtitles** control to choose either language independently or turn subtitles off.

Both narrations were generated locally in [Dub WebCLI](https://dub.webcli.app/) using **Best · fp32**, the largest available Kokoro model file (326 MB): **Heart** for English and **Dora** for Spanish. Spanish uses Spanish phonemization, not an English voice reading Spanish text. WebGPU accelerates synthesis; these floating-point outputs are not claimed byte-identical across devices.

![](video:videos/one-neuron@v3)

[English timing report](asset:renders/one-neuron/narration/en.report.json) · [Spanish timing report](asset:renders/one-neuron/narration/es.report.json) · [English SRT](asset:renders/one-neuron/narration/en.srt) · [Spanish SRT](asset:renders/one-neuron/narration/es.srt). Each report records the model revision, voice, audio hash, and measured cue durations.

**3:55.4**, 1080p at 30 fps (7,062 frames: the 233.4-second timeline plus a two-second hold). The Spanish is a hand translation written for the same windows; a native speaker has not reviewed it, and neither track has been listened to. Two earlier versions of this film are still in the renders repository (a tag never moves): `v1`, a silent render published by mistake, and `v2`, the old 82-second film. The film above is `v3`, made from the scene below.

<h3 id="explore-the-scene">Explore the scene</h3>

<div class="wc-embed allow-popups" title="Show what one neuron can decide, in 3D: interactive example"><a href="https://strataeditor.dev/#repo=tejaswigowda/test1@31be7fe82e056fc5d8164303850c72c5834aad72&amp;file=one-neuron.json&amp;present=true">Open embed</a></div>

<p class="tagline">A 3 minute 53 second film that starts from nothing: what an artificial neuron is, what a Boolean function and a truth table are, and how a truth table becomes corners of a square. Then it asks the one question the film is named for: how many different yes/no rules can one neuron compute? It shows a neuron as one straight cut, the one rule no cut can make and the reason, two neurons that make it together, the cube for three inputs, and the exact counts up to ten inputs. It is built by hand with the JS Shell. Open the <a href="https://strataeditor.dev/">editor</a>, load an empty scene, open the <strong>Shell</strong> tab and paste each block in order, or open the finished scene, <a href="https://strataeditor.dev/#repo=tejaswigowda/test1&amp;file=one-neuron.json&amp;branch=main">one-neuron.json</a> (<a href="#open-finished">the last step</a>).</p>

<h2 id="why-count">Why count what one neuron can do?</h2>

<p>Today&#39;s AI is built from artificial neurons, repeated millions of times. Each one weighs a few inputs, adds them up, and answers yes or no. The same unit is called a threshold gate in circuit design, and it is a common simple model of how genes switch each other on and off. Asking how many different yes/no rules one neuron can compute is asking what the smallest building block can do. Mathematicians have been counting since the 1960s, and the count for ten inputs was only reached in 2026: see <a href="https://oeis.org/A000609">OEIS A000609</a> and <a href="https://arxiv.org/abs/2612.02719">arXiv:2612.02719</a>.</p>

<h2 id="boolean-logic">Yes and no as 1 and 0: Boolean logic</h2>

<p>In 1854 George Boole (<em>The Laws of Thought</em>) turned logic into algebra on two values, 1 for yes and 0 for no. In 1937 Claude Shannon showed in his MIT master&#39;s thesis that the same algebra describes switching circuits (published in 1938), and digital computers grew from that. AND is 1 only when both inputs are 1, OR is 1 when at least one is, and NOT flips a value. A Boolean function is any rule that gives a 0 or a 1 for every setting of its inputs.</p>

<h2 id="truth-tables">Truth tables</h2>

<p>A truth table lists every setting of the inputs and the rule&#39;s answer for each. With <em>n</em> inputs there are 2<sup>n</sup> rows, and so 2<sup>2<sup>n</sup></sup> possible truth tables:</p>

<table class="cuts">
	<tr><th>Inputs</th><th>Rows</th><th>Possible truth tables</th></tr>
	<tr><td>1</td><td>2</td><td>4</td></tr>
	<tr><td>2</td><td>4</td><td>16</td></tr>
	<tr><td>3</td><td>8</td><td>256</td></tr>
	<tr><td>10</td><td>1,024</td><td>a number with 309 digits (about 1.8 × 10<sup>308</sup>)</td></tr>
</table>

<p>The film&#39;s square makes this concrete: each row is a corner (row <code>xy</code> is corner <code>c xy1</code>), and a truth table is a way of lighting the corners. Here are the film&#39;s two-input neurons side by side, answers in row order 00, 01, 10, 11:</p>

<table class="cuts">
	<tr><th>x</th><th>y</th><th>x &gt; 0</th><th>AND (x + y &gt; 1)</th><th>OR (x + y &gt; 0)</th><th>NOR (x + y &lt; 1)</th><th>x &gt; y</th><th>XOR (no neuron)</th></tr>
	<tr><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td><td>1</td><td>0</td><td>0</td></tr>
	<tr><td>0</td><td>1</td><td>0</td><td>0</td><td>1</td><td>0</td><td>0</td><td>1</td></tr>
	<tr><td>1</td><td>0</td><td>1</td><td>0</td><td>1</td><td>0</td><td>1</td><td>1</td></tr>
	<tr><td>1</td><td>1</td><td>1</td><td>1</td><td>1</td><td>0</td><td>0</td><td>0</td></tr>
</table>

<h2 id="weighted-vote">A neuron is a weighted vote</h2>

<p>A neuron with weights <em>w₁</em>, <em>w₂</em> and threshold <em>t</em> fires when <em>w₁x + w₂y &gt; t</em>. Here are all 16 two-input truth tables, with one neuron for each where one exists (smallest integer weights, found by search):</p>

<table class="cuts">
	<tr><th>Answers (00, 01, 10, 11)</th><th>Name</th><th>One neuron</th></tr>
	<tr><td>0000</td><td>always 0</td><td>0 &gt; 0 (never fires)</td></tr>
	<tr><td>0001</td><td>AND</td><td>x + y &gt; 1</td></tr>
	<tr><td>0010</td><td>x and not y</td><td>x − y &gt; 0</td></tr>
	<tr><td>0011</td><td>x</td><td>x &gt; 0</td></tr>
	<tr><td>0100</td><td>y and not x</td><td>−x + y &gt; 0</td></tr>
	<tr><td>0101</td><td>y</td><td>y &gt; 0</td></tr>
	<tr><td>0110</td><td>XOR</td><td><strong>none</strong></td></tr>
	<tr><td>0111</td><td>OR</td><td>x + y &gt; 0</td></tr>
	<tr><td>1000</td><td>NOR</td><td>−x − y &gt; −1</td></tr>
	<tr><td>1001</td><td>XNOR (equal)</td><td><strong>none</strong></td></tr>
	<tr><td>1010</td><td>not y</td><td>−y &gt; −1</td></tr>
	<tr><td>1011</td><td>y implies x</td><td>x − y &gt; −1</td></tr>
	<tr><td>1100</td><td>not x</td><td>−x &gt; −1</td></tr>
	<tr><td>1101</td><td>x implies y</td><td>−x + y &gt; −1</td></tr>
	<tr><td>1110</td><td>NAND</td><td>−x − y &gt; −2</td></tr>
	<tr><td>1111</td><td>always 1</td><td>0 &gt; −1 (always fires)</td></tr>
</table>

14 of the 16 have a neuron. XOR and XNOR do not; the XOR step below shows why.

<h2><span class="step">1</span> The plan: twelve beats</h2>

<p class="lede">The film is twelve beats, each tied to one idea and one camera. The timeline is 233.4 seconds; the last subtitle ends at 229.3 s, before it does.</p>

<table class="cuts">
	<tr><th>Time (s)</th><th>Beat</th><th>What the viewer should understand</th></tr>
	<tr><td>0 – 20</td><td>The neuron</td><td>One neuron, then its two inputs, x and y: it weighs them and answers yes or no. "Let&#39;s start in 2D."</td></tr>
	<tr><td>20 – 35</td><td>Yes and no</td><td>Yes and no are 1 and 0 (Boole, 1854; Shannon, 1937).</td></tr>
	<tr><td>35 – 49</td><td>The truth table</td><td>A truth table lists every setting of the inputs; AND is the example.</td></tr>
	<tr><td>49 – 62</td><td>Rows become corners</td><td>Each row is a corner, and a truth table lights some of them: 16 ways.</td></tr>
	<tr><td>62 – 81</td><td>The cut</td><td>A neuron is one straight cut; moving it makes a different neuron: 14 of the 16.</td></tr>
	<tr><td>81 – 107</td><td>The pattern no cut can make</td><td>x or y but not both; the diagonals share a middle point; the 1969 book.</td></tr>
	<tr><td>107 – 114.7</td><td>Two neurons</td><td>Two cuts together make it, so AI stacks neurons in layers.</td></tr>
	<tr><td>114.7 – 129</td><td>Deep networks</td><td>Many layers of these neurons make a deep neural network; deep learning is finding the weights by training.</td></tr>
	<tr><td>129 – 148</td><td>A cube</td><td>Three inputs; weights can differ; 104 of the 256 patterns.</td></tr>
	<tr><td>148 – 163</td><td>The count</td><td>The count explodes: 1970, 2006, 2026.</td></tr>
	<tr><td>163 – 222</td><td>Why it matters</td><td>The same rule reaches three Arizona strengths: chips, genes and AI.</td></tr>
	<tr><td>222 – 233.4</td><td>The close</td><td>Eleven inputs are not counted yet; cut to the end card.</td></tr>
</table>

Cameras cut between beats and cross-fade only into the end card. Everything below is a paste into the Shell, in order, into a scene that is empty.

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

<p class="lede">One loop builds the eight corners. A corner is a group named after its inputs, <code>c101</code> for x = 1, y = 0, z = 1, holding two spheres: a grey one that is always there and a slightly bigger coral one that fades in when the corner is lit. The film starts with two inputs, so all eight corners start on the front face (z = 1): the four back corners wait there, invisible, and slide back in step 18. A thin rod joins every two corners that differ in one input; the four on the front face are there from the start, and the other eight are built where they will be once the cube has grown, at opacity 0.</p>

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

<h2><span class="step">4</span> The cuts, and the one helper</h2>

<p class="lede">There are two pale, see-through planes: <code>#Cut</code> is the first neuron, <code>#Cut2</code> (lavender) is a second one that only appears when two neurons work together. Turning a neuron into a plane is a line of algebra, and the film does it many times, so this block keeps one small helper on <code>window</code> where later pastes can find it. <code>NL.pose(w, t)</code> returns the plane&#39;s position and rotation for weights and a threshold: with a 0 sitting at −R and a 1 at +R, the plane is <em>w·p = R(2t + 1 − Σw)</em>. <code>NL.fires(w, t, id)</code> says whether the neuron fires for a corner. <code>NL.show(at, lit, ids, onDelay)</code> fades the coral spheres so that exactly those corners are lit: the ones that go dark fade out at <code>at</code>, as the plane leaves, and the ones that light fade in <code>onDelay</code> seconds later, as it arrives. <code>NL.column(at, values, header, onDelay)</code> does the same for the truth table&#39;s answer column, so the column and the lights always change together. <code>window</code> is cleared when the page reloads, so if you reload between pastes, paste this step again: later steps stop with &ldquo;Paste step 4 first&rdquo; instead of failing on a missing <code>NL</code>.</p>

```javascript
// the cuts: two pale planes. Wherever one stands, the corners on its bright side are the ones that neuron fires for.
// #Cut is the first neuron; #Cut2 (lavender) is the second one, used only when two neurons work together.
function plane(name, color, emissive) {
  const m = new Mesh(new PlaneGeometry(6, 6),
    new MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false }));
  m.name = name;
  m.castShadow = false;
  editor.execute(new AddObjectCommand(editor, m));
}
plane('Cut', 0x8fcfff, 0x4fa8e0);
plane('Cut2', 0xb9a8ff, 0x7c6cf0);
$S('#Cut, #Cut2').addClass('cut');

// One helper for the rest of the film, kept on window so that later pastes can use it.
// A neuron with weights w (one per input) and a threshold t fires when w·b > t, where b is 0 or 1 per input.
// pose() turns that rule into the plane that splits the corners the same way: the plane w·p = R(2t + 1 - Σw),
// halfway between the last corner that stays dark and the first one that lights.
// show() fades the coral spheres so that exactly the listed corners are lit: the ones that go dark fade out at `at`,
// as the plane leaves, and the ones that light fade in at `at + onDelay`, as it arrives. It remembers what is lit.
// column() does the same for the truth table's answer column: its header and its rows change at `at + onDelay`,
// so the column and the lights always change together.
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
  },
  col: [],
  column(at, values, header, onDelay = 0) {
    const when = at + onDelay, fade = { transition: 'fade', dur: 500 };
    if (header !== undefined && header !== this.header) $S('#tt-h-c3').at(when).change(header, fade);
    this.header = header === undefined ? this.header : header;
    values.forEach((v, r) => { if (this.col[r] !== String(v)) $S('#tt-r' + r + '-c3').at(when).change(String(v), fade); this.col[r] = String(v); });
  }
};
NL.pose([1, 1, 0], 1)      // the AND neuron's plane: position and rotation (degrees)
```

<h2><span class="step">5</span> Twelve cameras</h2>

<p class="lede">Each idea gets a camera that does one thing. <code>K(t, az, r, y, aim)</code> is a key on an orbit; <code>move(cam, keys)</code> hands the keys to the camera, smoothed. The first and last key of every move are held for half a second, so every move starts and stops gently. The neuron camera pushes in; the board camera is locked off, because text is being read; the reveal camera orbits while the row tags travel to the corners; the cut camera drifts and pushes in; the proof camera looks <em>straight along the square&#39;s normal</em>, so the plane is a line and the square a flat diagram; the layers camera starts straight on and orbits to show two separate planes; the deep-network camera pushes in on a network far to the right while it is built and trained; the cube camera cranes up and around; the table camera dollies down the rows and stops on row 10; the cards camera trucks along three stations far behind the scene, turning to look ahead as it goes (a pan) and pushing in while each card is read; the wide camera pulls back; and the end-card camera starts on that wide frame, pans across the room to the left-hand wall and pushes in until the card&#39;s heading and QR code fill the frame.</p>

```javascript
// twelve cameras, one for each idea: the neuron, the board (switches and truth table), the rows flying to the corners, the cut,
// the straight-on proof, the two planes, the deep network, the cube, the table of counts, the applications cards, the wide shot and the end card.
function addCamera(name, fov) {
  const cam = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 400);
  cam.name = name;
  editor.execute(new AddObjectCommand(editor, cam));
  return cam;
}
// A key from an orbit: azimuth in degrees (0 = straight in front), a radius, a height and the point to look at.
const rad = d => THREE.MathUtils.degToRad(d);
const K = (t, az, r, y, aim) => ({ t, pos: [aim[0] + r * Math.sin(rad(az)), y, aim[2] + r * Math.cos(rad(az))], lookAt: aim });
// Hand the keys to a camera, smoothed, and leave it where its first key puts it.
function move(cam, keys) {
  $S('#' + cam.name).setKeys(keys, { smooth: true });
  cam.position.set(...keys[0].pos);
  cam.lookAt(...keys[0].lookAt);
}
const cams = {};
for (const [name, fov] of [['camOpen', 40], ['camBoard', 40], ['camReveal', 40], ['camCut', 40], ['camStraight', 40], ['camLayers', 40], ['camDeep', 40], ['camCube', 40], ['camTable', 40], ['camWhy', 40], ['camWide', 40], ['camCard', 50]]) cams[name] = addCamera(name, fov);

const NEURON = [30, 0.3, 0], BOARD = [-4.2, 0.6, 0], SQUARE = [-2.5, 0.3, 0.8], CUBE = [-2.5, 0, 0];
// first and last key are held for half a second, so every move starts and stops gently
move(cams.camOpen, [K(0.001, -8, 13, 0.7, [30.4, 0.3, 0]), K(0.5, -8, 13, 0.7, [30.4, 0.3, 0]), K(11, 0, 11.5, 0.5, [30.8, 0.2, 0]), K(19.5, 7, 10, 0.4, [31.2, 0.1, 0]), K(20, 7, 10, 0.4, [31.2, 0.1, 0])]);
move(cams.camBoard, [K(20, 0, 13.2, 0.6, BOARD), K(49, 0, 13.2, 0.6, BOARD)]);
move(cams.camReveal, [K(49, 0, 13.5, 0.6, SQUARE), K(49.5, 0, 13.5, 0.6, SQUARE), K(61.5, 28, 13.5, 1.2, SQUARE), K(62, 28, 13.5, 1.2, SQUARE)]);
const CUTAIM = [-1.8, 0.3, 0.8];
move(cams.camCut, [K(62, 28, 13.5, 1.2, CUTAIM), K(62.5, 28, 13.5, 1.2, CUTAIM), K(76.4, 23, 13.5, 1.0, CUTAIM), K(81, 20, 12.2, 0.9, CUTAIM), K(88, 20, 12.2, 0.9, CUTAIM), K(88.4, 20, 12.2, 0.9, CUTAIM)]);
// straight on: the camera looks along the square's normal, so the plane is a line and the square a flat diagram
move(cams.camStraight, [{ t: 88.4, pos: [-2.4, 0.3, 13], lookAt: [-2.4, 0.3, 0] }, { t: 107.5, pos: [-2.4, 0.3, 11.8], lookAt: [-2.4, 0.3, 0] }, { t: 107.8, pos: [-2.4, 0.3, 11.8], lookAt: [-2.4, 0.3, 0] }]);
move(cams.camLayers, [K(107.8, 0, 11.8, 0.3, SQUARE), K(108.3, 0, 11.8, 0.3, SQUARE), K(114.2, 15, 12.5, 0.8, SQUARE), K(114.7, 15, 12.5, 0.8, SQUARE)]);
// the deep network, far to the right beside the single neuron: a slow push in and a quarter turn while the layers are built and then trained
const DEEP = [30.4, 0.3, 0];
move(cams.camDeep, [K(114.7, 0, 17, 0.8, DEEP), K(115.2, 0, 17, 0.8, DEEP), K(121, 8, 14.5, 0.8, DEEP), K(128.5, 16, 12, 1.2, DEEP), K(129, 16, 12, 1.2, DEEP)]);
// the crane: rise from eye level to about 25 degrees while going 35 degrees round the cube (the labels stay readable); hold while "x counts twice" is read
move(cams.camCube, [K(129, 15, 14, 1, CUBE), K(129.5, 15, 14, 1, CUBE), K(136.7, 30, 14, 4, CUBE), K(140, 30, 14, 4.2, CUBE), K(147.5, 50, 14, 6.5, CUBE), K(148.3, 50, 14, 6.5, CUBE)]);
// the dolly: follow the newest row down the table, and stop on row 10
const TB = (t, y) => ({ t, pos: [11.4, y + 0.6, 12.3], lookAt: [11.4, y, 0] });
move(cams.camTable, [TB(148.3, 2.3), TB(148.8, 2.3), TB(153.5, 0.9), TB(158.5, -0.9), TB(163.6, -0.9)]);
// the cards: three stations far behind the scene, 14 apart. The camera trucks from one to the next, turning to look ahead as it goes
// (a pan), and pushes in slowly while each card is read. Between cards it moves; while a card is read it only creeps.
const ST = [-4, 10, 24];
const stop = (t, i, z) => ({ t, pos: [ST[i], 1.5, z], lookAt: [ST[i], 1.1, -20] });
const between = (t, i, z, ahead) => ({ t, pos: [ST[i] + 7, 1.6, z], lookAt: [ST[i] + 7 + ahead, 1.1, -20] });
move(cams.camWhy, [stop(163.6, 0, -6.2), stop(169.8, 0, -7.4), stop(178, 0, -8.4), stop(185, 0, -8.8),
  between(186.2, 0, -7.8, 4), stop(187.8, 1, -6.4), stop(194, 1, -7.4), stop(201, 1, -8.8),
  between(202.3, 1, -7.8, 4), stop(204, 2, -6.4), stop(211, 2, -7.6), stop(221.5, 2, -9)]);
// the close: back to the table, then pull back to one wide frame
move(cams.camWide, [TB(222, -0.9), { t: 222.5, pos: [11.4, -0.3, 12.3], lookAt: [11.4, -0.9, 0] }, { t: 225, pos: [2.5, 2.2, 27], lookAt: [2.5, 0.2, 0] }, { t: 226.7, pos: [2.5, 2.2, 27], lookAt: [2.5, 0.2, 0] }]);
// the end card: the camera starts on the wide frame, pans left across the room to the left-hand wall where the card hangs,
// and then pushes in until the card's heading and QR code fill the frame
move(cams.camCard, [{ t: 226.7, pos: [2.5, 2.2, 27], lookAt: [2.5, 0.2, 0] }, { t: 227.3, pos: [2.5, 2.2, 27], lookAt: [2.5, 0.2, 0] },
  { t: 229.4, pos: [-7, 1.6, 15], lookAt: [-24, 0.6, 0] }, { t: 231.2, pos: [-14, 0.9, 6], lookAt: [-30, 0.4, 0] },
  { t: 233, pos: [-18.3, 0.3, 1], lookAt: [-30, 0.2, 0] }, { t: 233.4, pos: [-18.3, 0.3, 1], lookAt: [-30, 0.2, 0] }]);
$S('#camOpen, #camBoard, #camReveal, #camCut, #camStraight, #camLayers, #camDeep, #camCube, #camTable, #camWhy, #camWide, #camCard').addClass('camera').nodes.length      // 12
```

<h2><span class="step">6</span> The words</h2>

<p class="lede">Open <strong>Stencils → Mesh → Text</strong> and click it <em>once</em>; this block copies that label for every word in the film (a title, the neuron&#39;s rule, a tally, the table of counts, the neuron&#39;s labels, the two switches, the people, the truth table with its 36 cells, the four row tags and the text of the applications cards). Every label is empty until the timeline writes into it. The labels share the stencil&#39;s geometry, which keeps the scene file small, and they are flat, transparent and drawn last, so the see-through planes never hide the words.</p>

```javascript
// the words. Every label is a copy of the one Text stencil, so they share its font; a label's text starts at its own origin.
// Labels share the stencil's geometry (they are all empty until the timeline writes into them), which keeps the scene file small.
const tpl = $S('#Text').nodes[0];
const WHITE = 0xffffff, PINK = 0xff9fb0, GOLD = 0xffb703, GREY = 0x9aa3c7, CORAL = 0xff4d6a;
const LABELS = [                                       // name, colour, scale, x, y (and z, if it is not 0)
  ['Title', WHITE, 0.42, -4.1, 3.5], ['Rule', PINK, 0.34, -4.1, 2.75], ['Tally', GOLD, 0.34, -4.1, -2.75],
  ['hInputs', GREY, 0.24, 6.0, 3.65], ['hCount', GREY, 0.24, 7.2, 3.65]
];
// the table of counts, to the right: one row per number of inputs, n = 2 at the top
for (let n = 2; n <= 10; n++) {
  const y = 3.0 - 0.62 * (n - 2), c = n === 10 ? CORAL : WHITE;
  LABELS.push(['n' + n, c, 0.36, 6.0, y], ['v' + n, c, 0.36, 7.2, y]);
}
LABELS.push(['y8', GREY, 0.3, 15.0, 3.0 - 0.62 * 6], ['y9', GREY, 0.3, 15.0, 3.0 - 0.62 * 7], ['y10', CORAL, 0.3, 15.0, 3.0 - 0.62 * 8], ['Eleven', CORAL, 0.3, 6.0, 3.0 - 0.62 * 9]);

// the neuron, far to the right of everything else: its title, the names of its inputs, their weights, its answer and the segue into two dimensions
LABELS.push(['OpenTitle', WHITE, 0.36, 26.6, 2.35], ['lblInX', GREY, 0.3, 24.9, 1.0], ['lblInY', GREY, 0.3, 24.9, -1.3],
  ['wX', GREY, 0.26, 26.3, 1.55], ['wY', GREY, 0.26, 26.3, -1.95], ['Answer', CORAL, 0.42, 35.5, -0.25], ['Dim', GOLD, 0.4, 26.6, -3.0]);

// the deep network, beside the neuron: its title, and a line under it
LABELS.push(['DeepTitle', WHITE, 0.4, 26.4, 3.5], ['DeepSub', GOLD, 0.28, 26.4, -3.1]);

// the applications beat: a title, and three cards, each a heading and a few lines, each beside its own glyph (see the next block)
const ST = [-4, 10, 24];                               // the x of each station, 14 apart, far behind the scene at z = -20
LABELS.push(['WhyTitle', WHITE, 0.36, ST[0] - 3.6, 5.1, -20]);
[['A', 5], ['B', 5], ['C', 4]].forEach(([k, lines], c) => {
  LABELS.push(['WhyH' + k, GOLD, 0.32, ST[c] - 3.6, 0.7, -20]);
  for (let i = 1; i <= lines; i++) LABELS.push(['Why' + k + i, WHITE, 0.24, ST[c] - 3.6, 0.0 - 0.55 * (i - 1), -20]);
});

// the switches, and the people behind the idea
LABELS.push(['SwX', WHITE, 0.34, -9.35, 2.95], ['SwY', WHITE, 0.34, -7.45, 2.95],
  ['Boole', GOLD, 0.34, -9.0, 1.2], ['Shannon', GOLD, 0.34, -9.0, 0.4], ['Minsky', GREY, 0.3, -1.8, 2.1]);

// the truth table: a fixed grid, one label per cell, with room for three inputs and an answer column
const COLX = [-9.0, -8.1, -7.2, -6.2], ROWY = r => 1.25 - 0.56 * r;
for (const c of [0, 1, 2]) LABELS.push(['tt-h-c' + c, GREY, 0.24, COLX[c], 1.9]);
LABELS.push(['tt-h-c3', GOLD, 0.26, COLX[3], 1.9]);
for (let r = 0; r < 8; r++) for (let c = 0; c < 4; c++) LABELS.push(['tt-r' + r + '-c' + c, c === 3 ? GOLD : WHITE, 0.3, COLX[c], ROWY(r)]);
// the row tags that fly from the table to the corners
for (const id of ['00', '01', '10', '11']) LABELS.push(['tag' + id, CORAL, 0.3, COLX[0] - 0.95, ROWY(+('0b' + id))]);

for (const [name, color, s, x, y, z = 0] of LABELS) {
  const label = name === 'Title' ? tpl : new Mesh(tpl.geometry, tpl.material.clone());
  label.name = name;
  label.material.color = new Color(color);
  label.material.emissive = new Color(color);
  label.material.emissiveIntensity = 0.7;
  label.scale.set(s, s, s * 0.05);                     // flat: an extruded label seen from the side shows its sides as a second, blurred copy
  label.position.set(x, y, z);
  label.material.transparent = true;                   // drawn last and over everything, so the see-through plane never hides the words
  label.material.depthTest = false;
  label.renderOrder = 10;
  label.castShadow = false;
  if (name !== 'Title') editor.execute(new AddObjectCommand(editor, label));
}
$S(LABELS.map(l => '#' + l[0]).join(', ')).addClass('label');
$S('#tt-h-c0, #tt-h-c1, #tt-h-c2, #tt-h-c3').addClass('truthtable');
for (let r = 0; r < 8; r++) $S('#tt-r' + r + '-c0, #tt-r' + r + '-c1, #tt-r' + r + '-c2, #tt-r' + r + '-c3').addClass('truthtable');
$S('#tag00, #tag01, #tag10, #tag11').addClass('tag');
$S('#OpenTitle, #lblInX, #lblInY, #wX, #wY, #Answer, #Dim').addClass('neuron');
$S('#DeepTitle, #DeepSub').addClass('deep');
$S('#SwX, #SwY, #Boole, #Shannon, #Minsky').addClass('logic');
$S('#WhyTitle, #WhyHA, #WhyHB, #WhyHC, #WhyA1, #WhyA2, #WhyA3, #WhyA4, #WhyA5, #WhyB1, #WhyB2, #WhyB3, #WhyB4, #WhyB5, #WhyC1, #WhyC2, #WhyC3, #WhyC4').addClass('why');
LABELS.length      // 99
```

<h2><span class="step">7</span> The neuron, the switches and the row bar</h2>

<p class="lede">The neuron model sits far to the right of everything else, where only the first camera sees it: a body, two input rods, an output rod, an output glow and two signal beads. Two switch tiles (each with a coral plate that lights when its switch is 1) and the bar that steps down the truth table are made the same way. Everything is named and classed as it is made.</p>

```javascript
// the neuron model (far to the right of everything else, seen only by the first camera), the two switch tiles and the row bar.
// A mesh is made, named, placed and classed in one go; rods go between two points like the cube's edges.
function add(geometry, name, color, position, { emissive = color, emissiveIntensity = 0.5, opacity = 1, className, quaternion } = {}) {
  const m = new Mesh(geometry, new MeshStandardMaterial({ color, emissive, emissiveIntensity, roughness: 0.5, transparent: true, opacity }));
  m.name = name;
  m.position.set(...position);
  if (quaternion) m.quaternion.copy(quaternion);
  m.castShadow = false;
  editor.execute(new AddObjectCommand(editor, m));
  $S('#' + name).addClass(className);
  return m;
}
function rod(name, a, b, color, className, opacity = 1) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  return add(new THREE.CylinderGeometry(0.06, 0.06, A.distanceTo(B), 12), name, color,
    A.clone().add(B).multiplyScalar(0.5).toArray(), { className, opacity, quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()) });
}
const BODY = 0x8fcfff, PALE = 0xc9d3ff, CORAL = 0xff4d6a;
add(new THREE.SphereGeometry(0.8, 32, 16), 'NeuronBody', BODY, [30, 0, 0], { emissive: 0x4fa8e0, emissiveIntensity: 0.35, className: 'neuron' });
rod('InX', [25.6, 1.1, 0], [29.3, 0.45, 0], PALE, 'neuron', 0);      // the two inputs are added after the neuron has been introduced
rod('InY', [25.6, -1.1, 0], [29.3, -0.45, 0], PALE, 'neuron', 0);
rod('OutRod', [30.8, 0, 0], [34.4, 0, 0], PALE, 'neuron');
add(new THREE.SphereGeometry(0.4, 32, 16), 'OutGlow', CORAL, [34.8, 0, 0], { emissiveIntensity: 1, opacity: 0, className: 'neuron' });
add(new THREE.SphereGeometry(0.16, 16, 8), 'BeadX', CORAL, [25.6, 1.1, 0], { emissiveIntensity: 1, opacity: 0, className: 'neuron' });
add(new THREE.SphereGeometry(0.16, 16, 8), 'BeadY', CORAL, [25.6, -1.1, 0], { emissiveIntensity: 1, opacity: 0, className: 'neuron' });

// two switch tiles; the coral plate in front of each lights when its switch is 1
for (const [k, x] of [['X', -8.8], ['Y', -6.9]]) {
  add(new THREE.BoxGeometry(1.5, 0.9, 0.12), 'Sw' + k + 'Tile', 0x2b3566, [x, 3.1, -0.1], { emissiveIntensity: 0.1, opacity: 0, className: 'logic' });
  add(new THREE.BoxGeometry(1.4, 0.8, 0.06), 'Sw' + k + 'On', CORAL, [x, 3.1, -0.02], { emissiveIntensity: 0.6, opacity: 0, className: 'logic' });
}
// the bar that steps down the truth table, one row at a time
add(new THREE.BoxGeometry(3.8, 0.5, 0.05), 'RowBar', BODY, [-7.4, 1.38, -0.1], { emissive: 0x4fa8e0, emissiveIntensity: 0.25, opacity: 0, className: 'truthtable' });
$S('.neuron, .logic').nodes.length
```

<h2><span class="step">8</span> The end card</h2>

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

<h2><span class="step">9</span> The camera sequence</h2>

<p class="lede">Twelve shots, one per idea. A cut when the place changes, a cross-fade only into the end card.</p>

```javascript
// the camera sequence: twelve shots, one per idea. Cut when the place changes; cross-fade only into the end card.
const names = ['camOpen', 'camBoard', 'camReveal', 'camCut', 'camStraight', 'camLayers', 'camDeep', 'camCube', 'camTable', 'camWhy', 'camWide', 'camCard'];
const starts = [0, 20, 49, 62, 88.4, 107.8, 114.7, 129, 148.3, 163.6, 222, 226.7];
const cams = Object.fromEntries(names.map(n => [n, $S('#' + n).nodes[0]]));
editor.scene.userData.renderShots = names.map((name, i) => ({
  id: 'shot-' + name, at: starts[i], camera: cams[name].uuid,
  transition: name === 'camCard' ? 'fade' : 'cut', transitionDur: name === 'camCard' ? 0.6 : 0
}));
editor.work.touch();
editor.scene.userData.renderShots.length      // 12
```

<h2><span class="step">10</span> What a neuron is (0 – 20 s)</h2>

<p class="lede">The neuron starts alone and pulses while the narration introduces it. At 8 s it gets two inputs, x and y, each with a weight; two coral signals travel in, the neuron adds them up and answers: the output glows for yes, then goes out for no. The title appears at 15.4 s, and the last line, "Let&#39;s start in two-D", is matched by the label 2 inputs: 2D, so the film begins with exactly two inputs, the square of four corners that comes next.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// 0 - 20 s: what a neuron is. First the neuron alone, breathing. Then it gets two inputs, x and y, each with a weight; signals
// (coral beads) travel in along them, the neuron adds them up and answers yes or no: the output glows for yes, then goes out for no.
// Last, a segue: two inputs is two dimensions, so the film starts in 2D.
const fade = { transition: 'fade', dur: 500 };
$S('.label').at(0).change('');
const X0 = [25.6, 1.1, 0], Y0 = [25.6, -1.1, 0], XE = [29.1, 0.5, 0], YE = [29.1, -0.5, 0];
const pulse = at => $S('#NeuronBody').at(at).animate({ to: { scale: 1.15 } }, 250, 'ease-out').animate({ to: { scale: 1 } }, 350, 'ease-in');
// a signal leaves at `at`, arrives two seconds later, the neuron pulses once, and the bead is put back for the next one
function send(at) {
  $S('#BeadX').at(at).animate({ to: { position: XE } }, 2000, 'ease-in-out');
  $S('#BeadY').at(at + 0.4).animate({ to: { position: YE } }, 2000, 'ease-in-out');
  $S('#BeadX').at(at + 2.0).fade(1, 0, 0.3);
  $S('#BeadY').at(at + 2.4).fade(1, 0, 0.3);
  pulse(at + 2.4);
  $S('#BeadX').at(at + 2.6).animate({ to: { position: X0 } }, 1);
  $S('#BeadY').at(at + 2.7).animate({ to: { position: Y0 } }, 1);
}
// the neuron on its own
pulse(2.4);
pulse(4.8);
pulse(7.0);
// two inputs are added
$S('#InX, #InY').at(8.0).fade(0, 1, 0.8);
$S('#lblInX').at(8.6).change('x', fade);
$S('#lblInY').at(8.9).change('y', fade);
$S('#wX').at(9.2).change('weight 2', fade);
$S('#wY').at(9.5).change('weight 1', fade);
$S('#BeadX, #BeadY').at(9.3).fade(0, 1, 0.3);
send(9.6);
$S('#OutGlow').at(13.0).fade(0, 1, 0.5);
$S('#Answer').at(13.0).change('yes', fade);
$S('#Answer').at(14.3).change('no', fade);
$S('#OutGlow').at(14.3).fade(1, 0.08, 0.5);
// the segue
$S('#OpenTitle').at(15.4).change('What can one neuron decide?', fade);
$S('#Dim').at(17.4).change('2 inputs: 2D', fade);
$S('.neuron').at(19.8).fade(1, 0, 0.3);
$S('.neuron').nodes.length
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-open.png" alt="A pale blue sphere with two input rods labelled x, weight 2 and y, weight 1, each ending in a coral bead, and an output rod ending in a coral glow labelled no; above it the title What can one neuron decide? and below it the gold label 2 inputs: 2D">
<figcaption>19 seconds in: two inputs, and the segue into 2D.</figcaption>
</figure>

<h2><span class="step">11</span> Yes and no as 1 and 0 (20 – 35 s)</h2>

<p class="lede">Two switch tiles flip between 0 and 1. <code>window.SW</code> remembers them, so the truth-table block can drive the same switches. Boole and Shannon get a small label each, when their cues are read; in the last seconds the switches count through all four settings.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// 20 - 35 s: yes and no as 1 and 0. Two switch tiles flip between 0 and 1; Boole and Shannon get a small label each.
// window.SW remembers the switches, so the next block can drive them too.
const fade = { transition: 'fade', dur: 400 };
window.SW = {
  x: 0, y: 0,
  set(at, x, y) {
    for (const [k, v] of [['x', x], ['y', y]]) {
      if (this[k] === v) continue;
      this[k] = v;
      $S('#Sw' + k.toUpperCase()).at(at).change(k + ' = ' + v, fade);
      $S('#Sw' + k.toUpperCase() + 'On').at(at).fade(v ? 0 : 0.9, v ? 0.9 : 0, 0.3);
    }
  }
};
$S('#SwXTile, #SwYTile').at(19.8).fade(0, 1, 0.5);
$S('#SwX').at(20.3).change('x = 0', fade);
$S('#SwY').at(20.3).change('y = 0', fade);
$S('#Title').at(20.3).change('Yes and no: 1 and 0', { transition: 'fade', dur: 500 });
SW.set(22.6, 1, 0);
SW.set(24.0, 1, 1);
$S('#Boole').at(24.6).change('Boole, 1854', { transition: 'fade', dur: 500 });
SW.set(26.2, 0, 1);
$S('#Shannon').at(29.6).change('Shannon, 1937', { transition: 'fade', dur: 500 });
SW.set(30.6, 0, 0);
SW.set(31.6, 0, 1);
SW.set(32.6, 1, 0);
SW.set(33.6, 1, 1);
SW.set(34.6, 0, 0);
$S('#Boole').at(34.4).change('', { transition: 'fade', dur: 500 });
$S('#Shannon').at(34.4).change('', { transition: 'fade', dur: 500 });
$S('.logic').nodes.length
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-logic.png" alt="Two tiles labelled x = 1 and y = 1 in coral, the words Boole, 1854, and a square of four grey corners.">
<figcaption>25 seconds in: two switches and Boole.</figcaption>
</figure>

<h2><span class="step">12</span> A truth table (35 – 49 s)</h2>

<p class="lede">The four rows appear one by one while the switches step through them. Then a bar steps down the rows and the AND column fills in, 0 0 0 1, one row per 1.2 seconds, with the switches matching the row under the bar.</p>

```javascript
if (!window.NL || !window.SW) throw new Error('Paste steps 4 and 10 first: they define NL and SW.');
// 35 - 49 s: a truth table lists every way to set the inputs. Four rows appear one by one (and the switches follow),
// then a bar steps down the rows and the AND column fills in, 0 0 0 1, one row per 1.2 s.
const fade = { transition: 'fade', dur: 400 };
const ROWS = [[0, 0], [0, 1], [1, 0], [1, 1]], ROWY = r => 1.25 - 0.56 * r, BAR = r => [-7.4, ROWY(r) + 0.13, -0.1];      // the bar sits a little above the rows' origin, level with the digits
$S('#Title').at(35).change('A truth table', { transition: 'fade', dur: 500 });
$S('#tt-h-c0').at(35.4).change('x', fade);
$S('#tt-h-c1').at(35.4).change('y', fade);
$S('#tt-h-c3').at(35.4).change('answer', fade);
NL.header = 'answer';
ROWS.forEach(([x, y], r) => {
  const at = 36.0 + 0.8 * r;
  $S('#tt-r' + r + '-c0').at(at).change(String(x), fade);
  $S('#tt-r' + r + '-c1').at(at).change(String(y), fade);
  SW.set(at, x, y);
});
$S('#tt-h-c3').at(42.3).change('AND', fade);
NL.header = 'AND';
$S('#RowBar').at(43.0).fade(0, 0.16, 0.4);
const AND = [0, 0, 0, 1];
ROWS.forEach(([x, y], r) => {
  const at = 43.2 + 1.2 * r;
  if (r > 0) $S('#RowBar').at(at).animate({ to: { position: BAR(r) } }, 400, 'ease-in-out');
  SW.set(at, x, y);
  $S('#tt-r' + r + '-c3').at(at + 0.3).change(String(AND[r]), fade);
  NL.col[r] = String(AND[r]);
});
$S('#RowBar').at(48.0).fade(0.16, 0, 0.5);
SW.set(48.4, 0, 0);
$S('#SwXTile, #SwYTile').at(48.6).fade(1, 0, 0.5);
$S('#SwXOn, #SwYOn').at(48.6).fade(0, 0, 0.1);
$S('#SwX, #SwY').at(48.8).change('', fade);
$S('.truthtable').nodes.length
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-table.png" alt="A truth table with columns x, y and AND and four rows; a pale bar lies on the second row; two switch tiles above and the square to the right.">
<figcaption>45 seconds in: the bar on row 01 of the AND table.</figcaption>
</figure>

<h2><span class="step">13</span> Rows become corners (49 – 62 s)</h2>

<p class="lede">Each row&#39;s tag lifts off the table and flies to its corner (row <code>xy</code> is corner <code>c xy1</code>), and the corner lights if the row&#39;s answer is 1: for AND, only 11. The tally says there are 16 ways to light four corners. The camera orbits while the tags fly, so the depth appears as they travel: rows have become places.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// 49 - 62 s: every row becomes a place. The four row tags lift off the table and fly to their corners (row xy is corner c xy1),
// and the corner lights if the row's answer is 1. Four corners can be lit in sixteen ways.
const SQ = ['001', '011', '101', '111'], R = NL.R, fade = { transition: 'fade', dur: 500 };
$S('#Title').at(49.2).change('Rows become corners', fade);
['00', '01', '10', '11'].forEach((id, i) => {
  const at = 49.6 + 0.3 * i;
  $S('#tag' + id).at(at).change(id, { transition: 'fade', dur: 300 });
  $S('#tag' + id).at(at + 0.4).animate({ to: { position: [R * (2 * +id[0] - 1) + (+id[1] ? -0.25 : (+id[0] ? 0.5 : -1.05)), R * (2 * +id[1] - 1) + (+id[1] ? 0.5 : -0.15), R + 0.1] } }, 2400, 'ease-in-out');
});
NL.show(53.4, SQ.filter(id => id === '111'), SQ);      // AND: only row 11 answers 1
$S('#Tally').at(56.0).change('16 ways to light four corners', fade);
['00', '01', '10', '11'].forEach(id => $S('#tag' + id).at(61).change('', fade));
$S('.tag').nodes.length
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-corners.png" alt="The truth table on the left and the square on the right with four row tags 01, 11, 00 and 10 beside the corners; the top right corner is coral.">
<figcaption>56 seconds in: the AND corner is lit, and the tally reads 16 ways.</figcaption>
</figure>

<h2><span class="step">14</span> One straight cut (62 – 81 s)</h2>

<p class="lede">A neuron is one straight cut: the corners on its bright side are its yes answers. The plane arrives on the AND corner, then moves to OR, NOR, x and x &gt; y. Every move changes three things together: the plane, the lit corners (<code>NL.show</code>) and the table&#39;s answer column (<code>NL.column</code>), so the picture cannot disagree with the table. At 76.4 s the tally says 14 of the 16.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// 62 - 81 s: a neuron is one straight cut. The plane arrives on the AND corner, then moves to a different neuron each time.
// Every move changes three things together: the plane, the lit corners (NL.show) and the table's answer column (NL.column).
const SQ = ['001', '011', '101', '111'], fade = { transition: 'fade', dur: 500 };
const NEURONS = [                                      // weights, threshold, the rule as written, the column header, when
  [[1, 1, 0], 1, 'fire if x + y > 1   (AND)', 'AND', 62.6],
  [[1, 1, 0], 0, 'fire if x + y > 0   (OR)', 'OR', 70.5],
  [[-1, -1, 0], -1, 'fire if x + y < 1   (NOR)', 'NOR', 72.3],
  [[1, 0, 0], 0, 'fire if x > 0', 'x', 74.1],
  [[1, -1, 0], 0, 'fire if x > y', 'x > y', 75.9]
];
$S('#Tally').at(62.2).change('', fade);
$S('#Title').at(62.6).change('What can one neuron decide?', fade);
$S('#Cut').at(62.0).animate({ to: NL.pose(...NEURONS[0].slice(0, 2)) }, 1);
$S('#Cut').at(62.6).fade(0, 0.35, 1);
for (const [w, t, text, header, at] of NEURONS) {
  const lit = SQ.filter(id => NL.fires(w, t, id)), answers = ['00', '01', '10', '11'].map(xy => +NL.fires(w, t, xy + '1'));
  if (at > 62.6) $S('#Cut').at(at).animate({ to: NL.pose(w, t) }, 1200, 'ease-in-out');
  $S('#Rule').at(at).change(text, fade);
  NL.show(at, lit, SQ, 0.9);
  NL.column(at, answers, header, 0.9);
}
$S('#Tally').at(76.4).change('14 of the 16 patterns', fade);
NL.lit      // which corners are lit after the last neuron
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-cut.png" alt="The square with a pale blue plane cutting off the left side; three corners are coral; the truth table on the left shows the column OR as 0 1 1 1; the rule reads fire if x + y &gt; 0 (OR).">
<figcaption>72 seconds in: OR lights three corners, and its column reads 0 1 1 1.</figcaption>
</figure>

<h2><span class="step">15</span> The pattern no neuron can make (81 – 107 s)</h2>

<p class="lede">Light two opposite corners, x or y but not both, and no straight cut works: the plane tries three poses and each one is wrong. At 88.4 s the camera goes straight on. Seen head-on, the plane is a line and the square is a flat diagram, and the reason is a picture: the lit corners lie on one diagonal and the dark corners on the other, and the two diagonals cross at the same middle point. Any cut that puts both lit corners on its bright side puts their middle point there too, and any cut that puts both dark corners on its dark side puts <em>their</em> middle point there. It is the same point, so no cut can do both. In numbers: 01 + 10 = 00 + 11, and that one equation is a complete proof that no weights exist. The label &ldquo;Perceptrons, 1969&rdquo; marks the book by Minsky and Papert that made this the best-known limit of one neuron.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// 81 - 107 s: the pattern no neuron can make: x or y, but not both. Its two lit corners sit on one diagonal of the square
// and its two dark corners on the other; the plane tries three ways to split them and fails every time. Then the camera
// goes straight on, and the two diagonals cross at one middle point: that is the proof.
const SQ = ['001', '011', '101', '111'], fade = { transition: 'fade', dur: 500 };
$S('#Tally').at(81.4).change('', fade);
$S('#Title').at(81.5).change('x or y, but not both', fade);
$S('#Rule').at(81.5).change('fire if x or y, but not both?', fade);
NL.show(81.5, ['011', '101'], SQ);
NL.column(81.5, [0, 1, 1, 0], 'x or y, not both');
[[[1, 0, 0], 0, 83.2], [[0, 1, 0], 0, 85.0], [[1, 1, 0], 0, 86.8]].forEach(([w, t, at]) =>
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

$S('#Cut').at(88.4).fade(0.35, 0.08, 0.8);
$S('#DiagLit').at(89.6).fade(0, 1, 1);
$S('#DiagDark').at(90.8).fade(0, 1, 1);
$S('#Mid').at(92.2).fade(0, 1, 0.65);
$S('#Mid').at(92.3).animate({ to: { scale: 1.8 } }, 800, 'ease-out').animate({ to: { scale: 1 } }, 800, 'ease-in');
$S('#Tally').at(93.0).change('same middle point: no cut works', fade);
$S('#Minsky').at(101.0).change('Perceptrons, 1969', fade);
$S('#Minsky').at(106.6).change('', fade);
$S('.proof').at(106.6).fade(1, 0, 1);
$S('.proof').nodes.length      // 3
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-proof.png" alt="The square seen head on: a coral diagonal and a pale diagonal cross at a white sphere in the middle; the table column reads x or y, not both, 0 1 1 0; the tally reads same middle point: no cut works.">
<figcaption>100 seconds in: both diagonals pass through the same point.</figcaption>
</figure>

<h2><span class="step">16</span> Two neurons together (107 – 114.7 s)</h2>

<p class="lede">Two neurons can do it. The first plane is <em>x + y &gt; 0</em>, a second, lavender plane is <em>x + y &gt; 1</em>, and the corners between the two planes light up: out = h₁ − h₂ &gt; 0. That is why real AI stacks neurons in layers, which the next step grows into a network.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// 107 - 114.7 s: two neurons can do it together. The first plane is x + y > 0, a second plane (lavender) is x + y > 1,
// and the corners between the two light up. That is why real AI stacks neurons in layers (the next block shows what that grows into).
const SQ = ['001', '011', '101', '111'], fade = { transition: 'fade', dur: 500 };
$S('#Tally').at(107.4).change('', fade);
$S('#Title').at(107.8).change('Two neurons, one answer', fade);
$S('#Rule').at(107.8).change('h1: x + y > 0', fade);
$S('#Cut').at(107.8).fade(0.08, 0.35, 0.8);
NL.show(108.2, ['011', '101', '111'], SQ);
NL.column(108.2, [0, 1, 1, 1], 'h1');
$S('#Cut2').at(109.0).animate({ to: NL.pose([1, 1, 0], 1) }, 1);
$S('#Cut2').at(109.6).fade(0, 0.35, 0.8);
$S('#Rule').at(109.6).change('h1: x + y > 0     h2: x + y > 1', fade);
NL.show(111.4, ['011', '101'], SQ, 0.9);
NL.column(111.4, [0, 1, 1, 0], 'h1 - h2', 0.9);
$S('#Rule').at(111.4).change('out: h1 - h2 > 0', fade);
$S('#Cut2').at(114.0).fade(0.35, 0, 0.6);
$S('#Cut2').nodes.length
```

<p class="lede">The same thing as a table. h₁ and h₂ are the two planes, and out lights the corners between them:</p>

<table class="cuts">
	<tr><th>x</th><th>y</th><th>h₁ = (x + y &gt; 0)</th><th>h₂ = (x + y &gt; 1)</th><th>out = (h₁ − h₂ &gt; 0)</th><th>XOR</th></tr>
	<tr><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td></tr>
	<tr><td>0</td><td>1</td><td>1</td><td>0</td><td>1</td><td>1</td></tr>
	<tr><td>1</td><td>0</td><td>1</td><td>0</td><td>1</td><td>1</td></tr>
	<tr><td>1</td><td>1</td><td>1</td><td>1</td><td>0</td><td>0</td></tr>
</table>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-layers.png" alt="The square with a pale blue plane and a lavender plane; the corners between them, top left and bottom right, are coral; the table column reads h1 - h2.">
<figcaption>112 seconds in: two planes, one answer.</figcaption>
</figure>

<h2><span class="step">17</span> Deep neural networks (114.7 – 129 s)</h2>

<p class="lede">Two neurons made one answer; stack many of them in layers and you have a <strong>deep neural network</strong>, the kind of network behind today&#39;s AI. The camera cuts to a network built far to the right, beside the single neuron: three inputs, three hidden layers and one output, 15 nodes and 43 connections. It is built from the inputs to the output, a layer at a time, as the cue is read, and the title <em>A deep neural network</em> is on screen by 2:00. Then a wave of coral glow runs through it, input to output, three times. Between the waves the connections thicken and thin in turn, layer by layer: that is <strong>deep learning</strong>, where the weights are not chosen by hand but found by training on examples. Each layer shares one material for its nodes and one for its connections, so a whole layer can fade in together and the scene stays small.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// 114.7 - 129 s: deep neural networks. The camera cuts to a network far to the right, beside the single neuron: 3 inputs, three hidden layers and
// one output, built layer by layer as the cue is read. Each node is a copy of the neuron; a wave of coral glow runs through it, and then the
// connections thicken and thin in turn, which is "learning": the weights change. Shared materials per layer keep the scene file small.
const BODY = 0x8fcfff, PALE = 0xc9d3ff, CORAL = 0xff4d6a, fade = { transition: 'fade', dur: 500 };
const SIZES = [3, 4, 4, 3, 1], CX = 30.4, DX = 2.4, DY = 1.05;
const mat = (color, emissive, emissiveIntensity) => new MeshStandardMaterial({ color, emissive, emissiveIntensity, roughness: 0.5, transparent: true, opacity: 0 });
function add(geometry, material, name, position, quaternion) {
  const m = new Mesh(geometry, material);
  m.name = name;
  m.position.set(...position);
  if (quaternion) m.quaternion.copy(quaternion);
  m.castShadow = false;
  m.userData.customClasses = ['dnet'];
  editor.execute(new AddObjectCommand(editor, m));
  return m;
}
const nodeMats = SIZES.map(() => mat(BODY, 0x4fa8e0, 0.4)), edgeMats = SIZES.slice(1).map(() => mat(PALE, 0x8090ff, 0.3));
const nodeGeo = new THREE.SphereGeometry(0.3, 24, 12), glowGeo = new THREE.SphereGeometry(0.38, 24, 12);
const pos = SIZES.map((n, li) => Array.from({ length: n }, (_, i) => [CX + (li - 2) * DX, 0.3 + ((n - 1) / 2 - i) * DY, 0]));
let k = 0;
pos.forEach((layer, li) => layer.forEach(p => {
  k++;
  add(nodeGeo, nodeMats[li], 'DeepNode' + k, p);
  add(glowGeo, mat(CORAL, CORAL, 1), 'DeepGlow' + k, p);          // one material per glow, so the wave can travel
  $S('#DeepNode' + k).addClass('dl' + li);
  $S('#DeepGlow' + k).addClass('dglow' + li);
}));
let e = 0;
for (let li = 0; li < SIZES.length - 1; li++) for (const a of pos[li]) for (const b of pos[li + 1]) {
  e++;
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  add(new THREE.CylinderGeometry(0.035, 0.035, A.distanceTo(B), 8), edgeMats[li], 'DeepEdge' + e, A.clone().add(B).multiplyScalar(0.5).toArray(),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  $S('#DeepEdge' + e).addClass('dgap' + li);
}

// the network is built from the inputs to the output, a layer at a time, each layer's connections arriving with it
for (let li = 0; li < SIZES.length; li++) {
  const at = 114.9 + 0.8 * li;
  $S('.dl' + li).at(at).fade(0, 1, 0.6);
  if (li > 0) $S('.dgap' + (li - 1)).at(at - 0.2).fade(0, 1, 0.6);
}
$S('#DeepTitle').at(117.6).change('A deep neural network', fade);
$S('#DeepSub').at(118.4).change('many layers of simple neurons, each feeding the next', fade);

// "deep learning": the weights are found by training, so the connections thicken and thin, layer by layer, between waves of glow
const wave = t => SIZES.forEach((_, li) => {
  $S('.dglow' + li).at(t + 0.45 * li).fade(0, 1, 0.25);
  $S('.dglow' + li).at(t + 0.45 * li + 0.5).fade(1, 0, 0.5);
});
const train = t => SIZES.slice(1).forEach((_, g) =>
  $S('.dgap' + g).at(t + 0.5 * g).animate({ to: { scaleX: 2.6, scaleZ: 2.6 } }, 250, 'ease-out').animate({ to: { scaleX: 1, scaleZ: 1 } }, 350, 'ease-in'));
[119.9, 123.4, 126.6].forEach(wave);
[121.6, 125.0].forEach(train);
$S('#DeepSub').at(121.3).change('deep learning: the weights are learned from examples', fade);
$S('#DeepTitle, #DeepSub').at(128.4).change('', fade);
$S('.dnet').at(128.4).fade(1, 0, 0.5);
$S('.dnet').nodes.length      // 15 nodes + 15 glows + 43 connections = 73
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-deep.png" alt="A network of pale blue spheres in five columns of 3, 4, 4, 3 and 1, all joined to the next column by thin rods; the three input nodes glow coral; the title reads A deep neural network and the line under it, many layers of simple neurons, each feeding the next.">
<figcaption>120 seconds in: the deep network, with a wave of glow entering at its inputs.</figcaption>
</figure>

<h2><span class="step">18</span> Three inputs: a cube (129 – 148 s)</h2>

<p class="lede">The square grows into a cube. The four back corners slide back to z = −R and their grey spheres appear; the other eight edges fade in once they arrive. The truth table becomes eight rows. The plane gets smaller (0.75 of its size) so the corners behind it can be seen. Then four neurons cut the cube, the plane now tilted in three dimensions, and the weighted one, in which x counts twice, is held for three seconds while it is read. One plane can make 104 of the 256 patterns. The tally moves under the table so it stays out of the cube&#39;s way.</p>

```javascript
if (!window.NL) throw new Error('Paste step 4 first: it defines NL.');
// 129 - 148 s: three inputs: the square grows into a cube. The four back corners slide back to z = -R and their grey spheres appear;
// the other eight edges fade in once they arrive. The truth table becomes eight rows. Then four neurons cut the cube,
// the plane now tilted in three dimensions; the weighted one, in which x counts twice, is held longest.
const ALL = ['000', '001', '010', '011', '100', '101', '110', '111'], BACK = ALL.filter(id => id[2] === '0');
const fade = { transition: 'fade', dur: 500 };
NL.show(129, [], ALL);                                // the two-neuron pattern goes out
$S('#Rule').at(129).change('', fade);
$S('#Tally').at(129).change('', fade);
$S('#Title').at(129.4).change('Three inputs: a cube', fade);
// the table: three input columns and eight rows (x y z, with z counting fastest)
$S('#tt-h-c2').at(129).change('z', fade);
NL.column(129, ['', '', '', '', '', '', '', ''], 'x + y + z > 2');
ALL.forEach((id, r) => ['0', '1', '2'].forEach(c => $S('#tt-r' + r + '-c' + c).at(129).change(id[+c], fade)));
for (const id of BACK) {
  $S('#c' + id).at(129.6).animate({ to: { positionZ: -NL.R } }, 2560, 'ease-in-out');
  $S('#off' + id).at(129.6).fade(0, 1, 1.3);
}
$S('.edgeback').at(131.8).fade(0, 1, 1);
$S('#Cut').at(131.2).fade(0.08, 0.35, 1);
$S('#Cut').at(130).animate({ to: { scaleX: 0.75, scaleY: 0.75 } }, 600, 'ease-in-out');      // a smaller plane, so the corners behind it can be seen
const POSES = [                                         // weights, threshold, the rule as written, the header, when
  [[1, 1, 1], 2, 'fire if x + y + z > 2   (all three)', 'x + y + z > 2', 132.4],
  [[1, 1, 1], 1, 'fire if x + y + z > 1   (majority)', 'x + y + z > 1', 134.2],
  [[2, 1, 1], 2, 'fire if 2x + y + z > 2   (x counts twice)', '2x + y + z > 2', 136.7],
  [[1, 1, 1], 0, 'fire if x + y + z > 0   (any)', 'x + y + z > 0', 141]
];
for (const [w, t, text, header, at] of POSES) {
  $S('#Cut').at(at).animate({ to: NL.pose(w, t) }, 1200, 'ease-in-out');
  $S('#Rule').at(at).change(text, fade);
  NL.show(at, ALL.filter(id => NL.fires(w, t, id)), ALL, 0.9);
  NL.column(at, ALL.map(id => +NL.fires(w, t, id)), header, 0.9);
}
$S('#Tally').at(140).animate({ to: { position: [-9.0, -3.5, 0] } }, 1);      // under the table, out of the cube's way
$S('#Tally').at(140.5).change('104 of the 256 patterns', fade);
Object.keys(NL.lit).filter(id => NL.lit[id]).length      // 7 corners lit by "any"
```

<p class="lede">The four neurons, and parity (the three-input XOR), which no plane can make: its four lit corners and four dark corners share the cube&#39;s centre as their middle point, the same proof as the square:</p>

<table class="cuts">
	<tr><th>x</th><th>y</th><th>z</th><th>x + y + z &gt; 2</th><th>majority: x + y + z &gt; 1</th><th>2x + y + z &gt; 2</th><th>any: x + y + z &gt; 0</th><th>parity (no neuron)</th></tr>
	<tr><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td></tr>
	<tr><td>0</td><td>0</td><td>1</td><td>0</td><td>0</td><td>0</td><td>1</td><td>1</td></tr>
	<tr><td>0</td><td>1</td><td>0</td><td>0</td><td>0</td><td>0</td><td>1</td><td>1</td></tr>
	<tr><td>0</td><td>1</td><td>1</td><td>0</td><td>1</td><td>0</td><td>1</td><td>0</td></tr>
	<tr><td>1</td><td>0</td><td>0</td><td>0</td><td>0</td><td>0</td><td>1</td><td>1</td></tr>
	<tr><td>1</td><td>0</td><td>1</td><td>0</td><td>1</td><td>1</td><td>1</td><td>0</td></tr>
	<tr><td>1</td><td>1</td><td>0</td><td>0</td><td>1</td><td>1</td><td>1</td><td>0</td></tr>
	<tr><td>1</td><td>1</td><td>1</td><td>1</td><td>1</td><td>1</td><td>1</td><td>1</td></tr>
</table>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-cube.png" alt="The cube with a pale blue plane through it and three coral corners; the eight-row truth table on the left has the column 2x + y + z &gt; 2; the rule reads x counts twice.">
<figcaption>138 seconds in: the weighted neuron, held while it is read.</figcaption>
</figure>

<h2><span class="step">19</span> The count (148 – 163 s)</h2>

<p class="lede">The number of different patterns one neuron can make (OEIS A000609), one row for each number of inputs. Each row appears as the camera dollies down to it; eight inputs were counted by 1970 (Muroga, Tsuboi and Baugh), nine in 2006 (Gruzling), ten in 2026. The ten-input row is coral and pulses once as it lands.</p>

```javascript
// 148 - 163 s: the count, input by input: the number of different patterns one neuron can make (OEIS A000609).
// Each row appears as the camera reaches it; eight inputs were counted by 1970, nine in 2006, ten in 2026.
const COUNTS = {
  2: '14', 3: '104', 4: '1,882', 5: '94,572', 6: '15,028,134', 7: '8,378,070,864',
  8: '17,561,539,552,946', 9: '144,130,531,453,121,108', 10: '4,728,660,917,276,019,846,718'
};
const show = (sel, at, text) => $S(sel).at(at).change(text, { transition: 'fade', dur: 500 });
show('#Rule', 147.9, '');
show('#Tally', 147.9, '');
show('#Title', 148, '');
$S('#Cut').at(147.6).fade(0.35, 0, 0.6);
show('#hInputs', 148.6, 'inputs');
show('#hCount', 148.6, 'patterns one neuron can make');
const AT = { 2: 148.8, 3: 149.5, 4: 150.2, 5: 150.9, 6: 151.6, 7: 152.3, 8: 153.5, 9: 155.6, 10: 158.5 };
for (let n = 2; n <= 10; n++) { show('#n' + n, AT[n], String(n)); show('#v' + n, AT[n], COUNTS[n]); }
show('#y8', 154.2, '1970');
show('#y9', 156.3, '2006');
show('#y10', 160.2, '2026');
$S('#v10').at(158.5).animate({ to: { scaleX: 0.42, scaleY: 0.42 } }, 650, 'ease-out').animate({ to: { scaleX: 0.36, scaleY: 0.36 } }, 650, 'ease-in');
Object.keys(COUNTS).length      // 9 rows
```

<p class="lede">The share of all truth tables that one neuron can make shows the explosion the script talks about:</p>

<table class="cuts">
	<tr><th>Inputs</th><th>Possible truth tables</th><th>One neuron can make</th><th>Share</th></tr>
	<tr><td>1</td><td>4</td><td>4</td><td>all</td></tr>
	<tr><td>2</td><td>16</td><td>14</td><td>88%</td></tr>
	<tr><td>3</td><td>256</td><td>104</td><td>41%</td></tr>
	<tr><td>4</td><td>65,536</td><td>1,882</td><td>2.9%</td></tr>
	<tr><td>5</td><td>4,294,967,296</td><td>94,572</td><td>0.002%</td></tr>
	<tr><td>6</td><td>about 10<sup>19</sup></td><td>15,028,134</td><td>about 1 in 10<sup>12</sup></td></tr>
	<tr><td>7</td><td>about 10<sup>38</sup></td><td>8,378,070,864</td><td>about 1 in 10<sup>28</sup></td></tr>
	<tr><td>8</td><td>about 10<sup>77</sup></td><td>17,561,539,552,946</td><td>about 1 in 10<sup>63</sup></td></tr>
	<tr><td>9</td><td>about 10<sup>154</sup></td><td>144,130,531,453,121,108</td><td>about 1 in 10<sup>136</sup></td></tr>
	<tr><td>10</td><td>about 10<sup>308</sup></td><td>4,728,660,917,276,019,846,718</td><td>about 1 in 10<sup>286</sup></td></tr>
</table>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-count.png" alt="A table with two columns, inputs and patterns one neuron can make, from 2 (14) to 10 (4,728,660,917,276,019,846,718); the last row is coral, and the years 1970, 2006 and 2026 sit beside rows 8, 9 and 10.">
<figcaption>160 seconds in: the count from 2 inputs to 10.</figcaption>
</figure>

<h2 id="why-it-matters">Why it matters: three Arizona strengths</h2>

This is basic math, not a new product. But the same yes-or-no rule sits at the heart of three fields that Arizona and ASU are building up: computer chips, genes and biotech, and artificial intelligence.

**1. Computer chips.** The rule a neuron follows can be built straight into a chip, as a "threshold gate." One threshold gate can do the work of several ordinary gates. At ASU, Sarma Vrudhula's research group has designed chips with these gates that use less power and less space. The project released a free list of every possible gate rule with up to 9 inputs, almost a billion of them, each with its exact settings. Chip designers can now test their design software against every case. It also counts exactly how many different 10-input gates there can be: about 1.4 trillion.

That matters here. Arizona has become a center of the U.S. chip industry. ASU leads the Southwest Advanced Prototyping (SWAP) Hub, one of eight national Microelectronics Commons hubs that build chip technology and train the people who make it, and more than 4,600 ASU graduates work at Arizona chip companies such as Intel, TSMC, Microchip and Amkor. Free, complete data sets like this one give students and engineers real problems to learn on.

**2. Genes and biotech.** Genes switch each other on and off, and scientists often model each switch with the same kind of weighted rule. In 2008, Gowda and Seungchan Kim, then a scientist at TGen, Phoenix's genomics institute, proposed using these weighted rules to model gene networks. Recent studies found that simple rules with equal weights do not describe real gene networks well, which makes the full set of weighted rules worth studying. The new list of every rule with up to 9 inputs gives biotech researchers a complete set to test their models against, instead of a guess. It is a research tool, not a treatment, but tools like this are how labs such as TGen turn huge amounts of genetic data into understanding.

**3. Artificial intelligence and computing.** An artificial neuron is the smallest building block of AI. The new number tells us exactly what one neuron can and cannot do; the best formulas for estimating it are off by more than 100 times at ten inputs. The project also shows that a smarter method can beat a bigger computer. Most people would use graphics chips (GPUs) for a job this size, the hardware behind today's AI boom, which is expensive and hard to get. The first plan called for thousands of hours on top-end GPUs. Instead, a better method finished in about 137 hours on ordinary processors that Sol already had, about 30 times cheaper. As AI uses more and more energy and money, finding the smarter method first matters. AI is also Gowda's day-to-day work at ASU: he advises computer science PhD student Rajeev Goel, and the two were part of the ASU team behind DecompDreamer, an AI method for building 3D scenes that was published in 2026.

The film says a short form of this in step 20.

<h2><span class="step">20</span> Why it matters (163.6 – 222 s)</h2>

<p class="lede">Three stations stand far behind the scene, 14 units apart, each with a glyph that moves and a card of text: a chip, a DNA helix and a small neural net. The glyphs are built first. They share materials, so the scene stays small, and each is invisible until its card. The chip has a core and eight pins, the helix is two strands of spheres joined by rungs in a group that the timeline turns, and the net has two inputs, three hidden neurons and one output, each with a glow of its own so a wave can run through it.</p>

```javascript
// three glyphs for the applications beat (paste this before the next block), one per field, each in its own place far behind the scene (z = -20) where only the
// cards camera looks: a chip, a DNA helix and a small neural net. They are invisible until their card; the timeline
// animates them. Shared materials keep the scene file small, and every part is named and classed as it is made.
const ST = [-4, 10, 24], Y = 3.1, Z = -20;                     // the x of each station, and the height and depth of the glyphs
const PALE = 0xc9d3ff, BODY = 0x8fcfff, CORAL = 0xff4d6a, SLATE = 0x2b3566;
const mat = (color, emissive, emissiveIntensity) => new MeshStandardMaterial({ color, emissive, emissiveIntensity, roughness: 0.5, transparent: true, opacity: 0 });
function add(geometry, material, name, position, className, { quaternion, parent } = {}) {
  const m = new Mesh(geometry, material);
  m.name = name;
  m.position.set(...position);
  if (quaternion) m.quaternion.copy(quaternion);
  m.castShadow = false;
  m.userData.customClasses = [className];
  if (parent) parent.add(m); else editor.execute(new AddObjectCommand(editor, m));
  return m;
}
function rod(geometryCache, material, name, a, b, className, parent) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  return add(new THREE.CylinderGeometry(0.04, 0.04, A.distanceTo(B), 8), material, name, A.clone().add(B).multiplyScalar(0.5).toArray(), className,
    { quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()), parent });
}

// 1. the chip: a square body, a glowing core and eight pins
const slate = mat(SLATE, 0x4fa8e0, 0.2), core = mat(CORAL, CORAL, 0.8), pale = mat(PALE, 0x8090ff, 0.4);
add(new THREE.BoxGeometry(2.6, 2.6, 0.3), slate, 'ChipBody', [ST[0], Y, Z], 'chip');
add(new THREE.BoxGeometry(1.2, 1.2, 0.35), core, 'ChipCore', [ST[0], Y, Z + 0.05], 'chip');
const PINS = [[-0.6, 1.55, 0.25, 0.5], [0.6, 1.55, 0.25, 0.5], [-0.6, -1.55, 0.25, 0.5], [0.6, -1.55, 0.25, 0.5],
  [-1.55, -0.6, 0.5, 0.25], [-1.55, 0.6, 0.5, 0.25], [1.55, -0.6, 0.5, 0.25], [1.55, 0.6, 0.5, 0.25]];
PINS.forEach(([x, y, w, h], i) => add(new THREE.BoxGeometry(w, h, 0.2), pale, 'ChipPin' + (i + 1), [ST[0] + x, Y + y, Z], 'chip'));

// 2. the helix: two strands of spheres joined by rungs, in a group that the timeline turns
const helix = new THREE.Group();
helix.name = 'GeneHelix';
helix.position.set(ST[1], Y, Z);
editor.execute(new AddObjectCommand(editor, helix));
const sA = mat(CORAL, CORAL, 0.6), sB = mat(BODY, 0x4fa8e0, 0.5), rungs = mat(PALE, 0x8090ff, 0.3), ball = new THREE.SphereGeometry(0.17, 16, 8);
for (let i = 0; i < 8; i++) {
  const a = i * 0.7, y = -1.4 + 0.4 * i, dx = Math.cos(a) * 0.75, dz = Math.sin(a) * 0.75;
  add(ball, sA, 'HelixA' + (i + 1), [dx, y, dz], 'helix', { parent: helix });
  add(ball, sB, 'HelixB' + (i + 1), [-dx, y, -dz], 'helix', { parent: helix });
  rod(null, rungs, 'HelixRung' + (i + 1), [dx, y, dz], [-dx, y, -dz], 'helix', helix);
}

// 3. the net: two inputs, three hidden neurons and one output, with a coral glow over each that the timeline sends through in waves
const nodeMat = mat(BODY, 0x4fa8e0, 0.4), edgeMat = mat(PALE, 0x8090ff, 0.3), nodeGeo = new THREE.SphereGeometry(0.28, 24, 12), glowGeo = new THREE.SphereGeometry(0.36, 24, 12);
const LAYERS = [[[-1.6, 0.8], [-1.6, -0.8]], [[0, 1.3], [0, 0], [0, -1.3]], [[1.6, 0]]];
let n = 0, e = 0;
const pos = LAYERS.map(layer => layer.map(([x, y]) => [ST[2] + x, Y + y, Z]));
LAYERS.forEach((layer, li) => layer.forEach((_, i) => {
  n++;
  add(nodeGeo, nodeMat, 'NetNode' + n, pos[li][i], 'net');
  add(glowGeo, mat(CORAL, CORAL, 1), 'NetGlow' + n, pos[li][i], 'net');      // each glow has its own material, so the wave can travel
}));
for (let li = 0; li < 2; li++) for (const a of pos[li]) for (const b of pos[li + 1]) { e++; rod(null, edgeMat, 'NetEdge' + e, a, b, 'net'); }
$S('.chip, .helix, .net').addClass('glyph');
$S('#GeneHelix').addClass('glyphroot');
[$S('.glyph').nodes.length, n, e]      // [..., 6 nodes, 9 edges]
```

<p class="lede">Then the cards and their motion. The cards camera trucks from one station to the next, turning to look ahead as it goes, and pushes in while each card is read. Each card clears itself and writes its lines as their cues are read, and its glyph does something while they are: the chip&#39;s core beats and a ripple runs round its pins, the helix turns twice, and a wave of glow runs through the net from the inputs to the output, again and again. The text is a short form of the section above, and the cues say it aloud.</p>

```javascript
// 163.6 - 222 s: why it matters. Three stations far behind the scene, each with a glyph that moves and a card of text: a chip,
// a DNA helix and a small neural net. The cards camera trucks from one station to the next (see step 5); each card writes its lines
// as their cues are read, and its glyph does something while they are.
const fade = { transition: 'fade', dur: 500 };
const CARDS = [
  { head: '#WhyHA', headAt: 170, text: '1. Computer chips', lines: ['#WhyA1', '#WhyA2', '#WhyA3', '#WhyA4', '#WhyA5'], at: [170.6, 172.4, 178.6, 181, 183.4], texts: [
    'A neuron\'s rule can be built into a chip:', 'a threshold gate, using less power and space.',
    'ASU\'s Sarma Vrudhula group designs these chips.', 'Free list of every rule up to 9 inputs.', 'Arizona: SWAP Hub, 4,600+ ASU grads in chip jobs.'] },
  { head: '#WhyHB', headAt: 186.2, text: '2. Genes and biotech', lines: ['#WhyB1', '#WhyB2', '#WhyB3', '#WhyB4', '#WhyB5'], at: [186.7, 189.5, 194.6, 197.2, 200], texts: [
    'Genes switch each other on and off,', 'modelled with weighted rules (Gowda and Kim, 2008).',
    'Equal-weight rules fit real gene networks poorly.', 'The full list gives labs every rule to test.', 'A research tool, not a treatment.'] },
  { head: '#WhyHC', headAt: 203.3, text: '3. AI and computing', lines: ['#WhyC1', '#WhyC2', '#WhyC3', '#WhyC4'], at: [203.7, 207, 212.2, 215.6], texts: [
    'A neuron is AI\'s smallest building block.', 'Best estimates are off by over 100x at 10 inputs.',
    'A smarter method: about 137 hours', 'on ordinary processors, about 30x cheaper.'] }
];
$S('#WhyTitle').at(163.8).change('Why it matters: three Arizona strengths', fade);
$S('#WhyTitle').at(170).change('', fade);      // the title leaves as the first card starts
for (const c of CARDS) {
  $S(c.head).at(c.headAt).change(c.text, fade);
  c.lines.forEach((l, i) => $S(l).at(c.at[i]).change(c.texts[i], fade));
}
$S('#WhyHA, #WhyHB, #WhyHC, #WhyA1, #WhyA2, #WhyA3, #WhyA4, #WhyA5, #WhyB1, #WhyB2, #WhyB3, #WhyB4, #WhyB5, #WhyC1, #WhyC2, #WhyC3, #WhyC4').at(221.4).change('', fade);

// each glyph appears as the camera reaches its station, and all of them go out with the last card
$S('.chip').at(163.6).fade(0, 1, 0.8);
$S('.helix').at(185.2).fade(0, 1, 0.8);
$S('.net').at(202.2).fade(0, 1, 0.8);
$S('.glyph').at(221.4).fade(1, 0, 0.6);

// 1. the chip: the core beats, and a ripple runs round the eight pins each time
const PIN_ORDER = [1, 2, 8, 6, 4, 3, 5, 7];                    // round the outside, top left to bottom left
for (let t = 170.6; t < 186; t += 2.4) {
  $S('#ChipCore').at(t).animate({ to: { scale: 1.3 } }, 350, 'ease-out').animate({ to: { scale: 1 } }, 450, 'ease-in');
  PIN_ORDER.forEach((p, i) => $S('#ChipPin' + p).at(t + 0.15 * i).animate({ to: { scale: 1.7 } }, 200, 'ease-out').animate({ to: { scale: 1 } }, 300, 'ease-in'));
}
// 2. the helix turns twice while the genes card is read
$S('#GeneHelix').at(186.2).animate({ to: { rotation: [0, 720, 0] } }, 17000, 'linear');
// 3. the net: a wave of glow runs in from the inputs, through the hidden neurons, to the output, again and again
for (let t = 203.8; t < 220; t += 2.6) {
  [[1, 2], [3, 4, 5], [6]].forEach((layer, k) => layer.forEach(n => {
    $S('#NetGlow' + n).at(t + 0.55 * k).fade(0, 1, 0.25);
    $S('#NetGlow' + n).at(t + 0.55 * k + 0.5).fade(1, 0, 0.5);
  }));
}
$S('.why').nodes.length      // 18
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-genes.png" alt="A DNA helix of red and blue spheres joined by rungs above the heading 2. Genes and biotech and two lines of white text.">
<figcaption>190 seconds in: the helix turns while the genes card is read.</figcaption>
</figure>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/nl2-why.png" alt="A small neural net of blue nodes with red glowing hidden nodes above the heading 3. AI and computing and four lines of white text.">
<figcaption>208 seconds in: a wave of glow runs through the net on the AI card.</figcaption>
</figure>

<h2><span class="step">21</span> The close (222 – 233.4 s)</h2>

<p class="lede">The camera comes back to the table and pulls back to one wide frame, and &ldquo;11 inputs: ?&rdquo; appears under row 10: nobody knows yet. The film cuts to the end card, which fades in over four and a half seconds while the camera pans to the wall and pushes in until the heading and QR code fill the frame, and finishes inside the timeline.</p>

```javascript
// 222 - 233.4 s: the close. The camera comes back to the table and pulls back to one wide frame, "11 inputs: ?" appears under row 10, and the film cuts to the end card,
// which fades in over four and a half seconds while the camera pans to it and pushes in and finishes inside the timeline.
$S('#Eleven').at(222.8).change('11 inputs: ?', { transition: 'fade', dur: 600 });
$S('#callcard').at(227.1).fadeIn(4.5);
$S('#Eleven').nodes.length
```

<h2><span class="step">22</span> Subtitles</h2>

<p class="lede">Thirty-four cues, kept on the scene (<code>scene.userData.renderSubtitles</code>), written at about two words a second for a listener of about 8th grade. No digits are spoken except years, and every number is spelled the way it is said. If a cue does not fit a voice, move the beat it describes, not the words.</p>

```javascript
setSubtitles([
  { start: 1, end: 8.2, text: "Today's AI is built from one tiny part,\nrepeated millions of times: an artificial neuron." },
  { start: 8.3, end: 15.2, text: "It weighs a few signals, adds them up,\nand answers one question: yes or no?" },
  { start: 15.3, end: 20.2, text: "How many answers can one neuron give?\nStart in two-D." },
  { start: 20.3, end: 28.4, text: "Start with yes and no as one and zero.\nGeorge Boole made logic into algebra in 1854." },
  { start: 28.5, end: 34.9, text: "In 1937, Shannon showed it describes switches.\nComputers grew from that." },
  { start: 35, end: 42.2, text: "A truth table lists every way to set the inputs.\nTwo inputs give four rows." },
  { start: 42.3, end: 49.1, text: "AND says yes only when both are one.\nIts answers fill the last column." },
  { start: 49.2, end: 55.6, text: "Now turn each row into a place:\nthe four corners of a square." },
  { start: 55.7, end: 62.5, text: "Every truth table lights up some corners.\nThere are sixteen ways to do it." },
  { start: 62.6, end: 70.3, text: "A neuron is one straight cut.\nThe corners on the bright side are its yes answers." },
  { start: 70.4, end: 76.3, text: "Move the cut for a different neuron:\nAND, OR, NOR and more." },
  { start: 76.4, end: 81.4, text: "Fourteen of the sixteen\ncan be made with one cut." },
  { start: 81.5, end: 88.3, text: "Now light two opposite corners:\nx or y, but not both. No cut works." },
  { start: 88.4, end: 94.8, text: "Seen straight on, you can see why.\nBoth pairs share the same middle point." },
  { start: 94.9, end: 100.8, text: "So no straight cut can split them.\nThat is a complete proof." },
  { start: 100.9, end: 107.7, text: "In 1969, a famous book made this\nthe best-known limit of one neuron." },
  { start: 107.8, end: 114.6, text: "Two neurons can do it together.\nThe corners between the two cuts light up." },
  { start: 114.7, end: 121, text: "Real AI stacks neurons in layers.\nMany layers make a deep neural network." },
  { start: 121.1, end: 129.3, text: "Deep learning means finding the weights, millions of them,\nby training the network on examples." },
  { start: 129.4, end: 136.6, text: "With three inputs, the corners make a cube,\nand the cut becomes a tilted plane." },
  { start: 136.7, end: 140.4, text: "Weights can differ:\nx counts twice." },
  { start: 140.5, end: 148.2, text: "One plane can make a hundred and four\nof the two hundred and fifty-six patterns." },
  { start: 148.3, end: 153.3, text: "Each new input doubles the corners,\nand the count explodes." },
  { start: 153.4, end: 158.4, text: "Eight by 1970.\nNine by 2006." },
  { start: 158.5, end: 163.5, text: "Ten, in 2026:\nabout four point seven sextillion." },
  { start: 163.6, end: 170.2, text: "This is basic math, not a new product.\nBut it touches three Arizona strengths." },
  { start: 170.3, end: 178.2, text: "One neuron's rule can be built into a chip\nas a threshold gate: less power, less space." },
  { start: 178.3, end: 186.4, text: "At ASU, Sarma Vrudhula's group designs these chips,\nand released every gate rule up to nine inputs." },
  { start: 186.5, end: 194.4, text: "Genes switch each other on and off,\nand scientists model each switch with a weighted rule." },
  { start: 194.5, end: 203.4, text: "The list gives biotech labs every rule to test models against.\nIt is a tool, not a treatment." },
  { start: 203.5, end: 211.9, text: "A neuron is the smallest building block of AI,\nand now we know exactly what one can do." },
  { start: 212, end: 221.9, text: "A smarter method finished in about a hundred and thirty-seven hours\non ordinary processors, about thirty times cheaper." },
  { start: 222, end: 226.6, text: "Eleven inputs?\nThe race is on." },
  { start: 226.7, end: 229.3, text: "Made with Strata." },
]).length   // 34
```

<h3 id="dub">Say it in English and Español with Dub</h3>

<p class="lede">The cues were written to be read aloud, so the next step is to hear whether each one fits its window. Dub does not translate: the Spanish below is written by hand, one line per English cue, with the <em>same</em> start and end times, so the two tracks share one set of windows. Keep the English and Spanish in separate SRT files (<strong>Export .srt</strong> in the Subtitles tab for the English; the Spanish file has the same timestamps).</p>

<ol class="steps">
	<li>Open <a href="https://dub.webcli.app/">dub.webcli.app</a> and load the English SRT. Pick <strong>Heart</strong>, <strong>Best · fp32</strong> and <strong>webgpu</strong>, and press <strong>Dub</strong>. The first run downloads the 326 MB model.</li>
	<li>Read the result table, not just the green line. A cue passes when it has zero collisions <em>and</em> zero overruns; look at how much room is left in the tightest window. Download the WAV and the report.</li>
	<li>Load the Spanish SRT, pick <strong>Dora</strong> with the same model and device, and repeat.</li>
	<li>If a cue does not fit, change the words of that cue or move the beat it describes, then dub both languages again. A changed voice can outgrow a window that used to be valid.</li>
</ol>

<p class="lede"><strong>The conflict, and how it was resolved.</strong> The first pass failed in both languages: English had 7 overruns and 3 collisions, Spanish 8 overruns and 4 collisions. Heart reads about two and a half words a second, slower than the cues were written for, and Spanish runs longer than English. Two changes fixed it. Every window now ends 0.1 s before the next cue starts instead of 0.3 to 0.5 s early, which gives each cue that much more room and moves no beat. And seven cues were shortened in both languages (cues 3, 5, 18, 21, 24, 25 and 33; for example <em>In 1937, Claude Shannon showed it describes switches. Digital computers grew from that.</em> became <em>In 1937, Shannon showed it describes switches. Computers grew from that.</em>). The two English lines for cues 24 and 33 needed a second try: shorter wording alone did not shorten the speech, because the years are slow to read, so several phrasings were timed before one fit. The scene&#39;s subtitles carry the final English text. The table is the final pass: both tracks have no collisions and no overruns, and every cue has at least <strong>0.225 s</strong> to spare, the tightest being cue 3 in Español.</p>

<table class="cuts">
	<tr><th>Cue</th><th>Window (s)</th><th>Length (s)</th><th>English speech (s)</th><th>Español speech (s)</th><th>Least spare (s)</th><th>English / <em>Español</em></th></tr>
	<tr><td>1</td><td>1 – 8.2</td><td>7.2</td><td>6.825</td><td>6.350</td><td>0.375</td><td>Today&#x27;s AI is built from one tiny part, repeated millions of times: an artificial neuron.<br><em>La IA de hoy se construye con una pieza diminuta, repetida millones de veces: una neurona artificial.</em></td></tr>
	<tr><td>2</td><td>8.3 – 15.2</td><td>6.9</td><td>5.300</td><td>4.350</td><td>1.600</td><td>It weighs a few signals, adds them up, and answers one question: yes or no?<br><em>Pesa unas cuantas señales, las suma, y responde una pregunta: ¿sí o no?</em></td></tr>
	<tr><td>3</td><td>15.3 – 20.2</td><td>4.9</td><td>4.500</td><td>4.675</td><td>0.225</td><td>How many answers can one neuron give? Start in two-D.<br><em>¿Cuántas respuestas da una neurona? Empecemos en dos dimensiones.</em></td></tr>
	<tr><td>4</td><td>20.3 – 28.4</td><td>8.1</td><td>7.475</td><td>7.825</td><td>0.275</td><td>Start with yes and no as one and zero. George Boole made logic into algebra in 1854.<br><em>Empecemos con sí y no como uno y cero. George Boole convirtió la lógica en álgebra en mil ochocientos cincuenta y cuatro.</em></td></tr>
	<tr><td>5</td><td>28.5 – 34.9</td><td>6.4</td><td>5.925</td><td>6.000</td><td>0.400</td><td>In 1937, Shannon showed it describes switches. Computers grew from that.<br><em>En mil novecientos treinta y siete, Shannon lo aplicó a interruptores. Nacieron las computadoras.</em></td></tr>
	<tr><td>6</td><td>35 – 42.2</td><td>7.2</td><td>5.825</td><td>6.425</td><td>0.775</td><td>A truth table lists every way to set the inputs. Two inputs give four rows.<br><em>Una tabla de verdad enumera todas las formas de fijar las entradas. Dos entradas dan cuatro filas.</em></td></tr>
	<tr><td>7</td><td>42.3 – 49.1</td><td>6.8</td><td>5.275</td><td>6.225</td><td>0.575</td><td>AND says yes only when both are one. Its answers fill the last column.<br><em>La operación Y dice que sí solo cuando ambas son uno. Sus respuestas llenan la última columna.</em></td></tr>
	<tr><td>8</td><td>49.2 – 55.6</td><td>6.4</td><td>4.225</td><td>4.325</td><td>2.075</td><td>Now turn each row into a place: the four corners of a square.<br><em>Ahora convierte cada fila en un lugar: las cuatro esquinas de un cuadrado.</em></td></tr>
	<tr><td>9</td><td>55.7 – 62.5</td><td>6.8</td><td>5.250</td><td>5.350</td><td>1.450</td><td>Every truth table lights up some corners. There are sixteen ways to do it.<br><em>Cada tabla de verdad ilumina algunas esquinas. Hay dieciséis maneras de hacerlo.</em></td></tr>
	<tr><td>10</td><td>62.6 – 70.3</td><td>7.7</td><td>5.725</td><td>5.700</td><td>1.975</td><td>A neuron is one straight cut. The corners on the bright side are its yes answers.<br><em>Una neurona es un corte recto. Las esquinas del lado brillante son sus respuestas sí.</em></td></tr>
	<tr><td>11</td><td>70.4 – 76.3</td><td>5.9</td><td>4.225</td><td>4.175</td><td>1.675</td><td>Move the cut for a different neuron: AND, OR, NOR and more.<br><em>Mueve el corte y tendrás otra neurona: AND, OR, NOR y más.</em></td></tr>
	<tr><td>12</td><td>76.4 – 81.4</td><td>5</td><td>3.725</td><td>3.775</td><td>1.225</td><td>Fourteen of the sixteen can be made with one cut.<br><em>Catorce de las dieciséis se pueden hacer con un solo corte.</em></td></tr>
	<tr><td>13</td><td>81.5 – 88.3</td><td>6.8</td><td>6.075</td><td>5.700</td><td>0.725</td><td>Now light two opposite corners: x or y, but not both. No cut works.<br><em>Ahora ilumina dos esquinas opuestas: x o y, pero no ambas. Ningún corte funciona.</em></td></tr>
	<tr><td>14</td><td>88.4 – 94.8</td><td>6.4</td><td>5.250</td><td>5.375</td><td>1.025</td><td>Seen straight on, you can see why. Both pairs share the same middle point.<br><em>Visto de frente, se entiende por qué. Ambos pares comparten el mismo punto medio.</em></td></tr>
	<tr><td>15</td><td>94.9 – 100.8</td><td>5.9</td><td>4.325</td><td>5.175</td><td>0.725</td><td>So no straight cut can split them. That is a complete proof.<br><em>Así que ningún corte recto puede separarlos. Esa es una prueba completa.</em></td></tr>
	<tr><td>16</td><td>100.9 – 107.7</td><td>6.8</td><td>5.825</td><td>6.300</td><td>0.500</td><td>In 1969, a famous book made this the best-known limit of one neuron.<br><em>En mil novecientos sesenta y nueve, un libro famoso lo convirtió en el límite más conocido de una neurona.</em></td></tr>
	<tr><td>17</td><td>107.8 – 114.6</td><td>6.8</td><td>5.150</td><td>5.375</td><td>1.425</td><td>Two neurons can do it together. The corners between the two cuts light up.<br><em>Dos neuronas pueden hacerlo juntas. Se iluminan las esquinas entre los dos cortes.</em></td></tr>
	<tr><td>18</td><td>114.7 – 121</td><td>6.3</td><td>5.725</td><td>5.850</td><td>0.450</td><td>Real AI stacks neurons in layers. Many layers make a deep neural network.<br><em>La IA real apila neuronas en capas. Muchas capas forman una red neuronal profunda.</em></td></tr>
	<tr><td>19</td><td>121.1 – 129.3</td><td>8.2</td><td>6.025</td><td>6.475</td><td>1.725</td><td>Deep learning means finding the weights, millions of them, by training the network on examples.<br><em>El aprendizaje profundo consiste en encontrar los pesos, millones de ellos, entrenando la red con ejemplos.</em></td></tr>
	<tr><td>20</td><td>129.4 – 136.6</td><td>7.2</td><td>5.225</td><td>5.375</td><td>1.825</td><td>With three inputs, the corners make a cube, and the cut becomes a tilted plane.<br><em>Con tres entradas, las esquinas forman un cubo, y el corte se vuelve un plano inclinado.</em></td></tr>
	<tr><td>21</td><td>136.7 – 140.4</td><td>3.7</td><td>2.875</td><td>3.100</td><td>0.600</td><td>Weights can differ: x counts twice.<br><em>Los pesos pueden diferir: x cuenta el doble.</em></td></tr>
	<tr><td>22</td><td>140.5 – 148.2</td><td>7.7</td><td>5.125</td><td>4.550</td><td>2.575</td><td>One plane can make a hundred and four of the two hundred and fifty-six patterns.<br><em>Un plano puede hacer ciento cuatro de los doscientos cincuenta y seis patrones.</em></td></tr>
	<tr><td>23</td><td>148.3 – 153.3</td><td>5</td><td>3.900</td><td>3.900</td><td>1.100</td><td>Each new input doubles the corners, and the count explodes.<br><em>Cada nueva entrada duplica las esquinas, y la cuenta se dispara.</em></td></tr>
	<tr><td>24</td><td>153.4 – 158.4</td><td>5</td><td>4.500</td><td>4.675</td><td>0.325</td><td>Eight by 1970. Nine by 2006.<br><em>Ocho entradas, en mil novecientos setenta. Nueve, en dos mil seis.</em></td></tr>
	<tr><td>25</td><td>158.5 – 163.5</td><td>5</td><td>4.575</td><td>4.275</td><td>0.425</td><td>Ten, in 2026: about four point seven sextillion.<br><em>Diez, en dos mil veintiséis: unos cuatro mil setecientos trillones.</em></td></tr>
	<tr><td>26</td><td>163.6 – 170.2</td><td>6.6</td><td>5.700</td><td>5.675</td><td>0.900</td><td>This is basic math, not a new product. But it touches three Arizona strengths.<br><em>Esto es matemática básica, no un producto nuevo. Pero toca tres fortalezas de Arizona.</em></td></tr>
	<tr><td>27</td><td>170.3 – 178.2</td><td>7.9</td><td>5.875</td><td>6.775</td><td>1.125</td><td>One neuron&#x27;s rule can be built into a chip as a threshold gate: less power, less space.<br><em>La regla de una neurona se puede integrar en un chip como una compuerta de umbral: menos energía, menos espacio.</em></td></tr>
	<tr><td>28</td><td>178.3 – 186.4</td><td>8.1</td><td>6.750</td><td>7.025</td><td>1.075</td><td>At ASU, Sarma Vrudhula&#x27;s group designs these chips, and released every gate rule up to nine inputs.<br><em>En ASU, el grupo de Sarma Vrudhula diseña estos chips y publicó todas las reglas de compuerta de hasta nueve entradas.</em></td></tr>
	<tr><td>29</td><td>186.5 – 194.4</td><td>7.9</td><td>5.700</td><td>6.725</td><td>1.175</td><td>Genes switch each other on and off, and scientists model each switch with a weighted rule.<br><em>Los genes se activan y desactivan entre sí, y los científicos modelan cada interruptor con una regla ponderada.</em></td></tr>
	<tr><td>30</td><td>194.5 – 203.4</td><td>8.9</td><td>7.000</td><td>7.850</td><td>1.050</td><td>The list gives biotech labs every rule to test models against. It is a tool, not a treatment.<br><em>La lista da a los laboratorios de biotecnología todas las reglas para probar sus modelos. Es una herramienta, no un tratamiento.</em></td></tr>
	<tr><td>31</td><td>203.5 – 211.9</td><td>8.4</td><td>6.100</td><td>5.950</td><td>2.300</td><td>A neuron is the smallest building block of AI, and now we know exactly what one can do.<br><em>Una neurona es el bloque más pequeño de la IA, y ahora sabemos exactamente qué puede hacer una.</em></td></tr>
	<tr><td>32</td><td>212 – 221.9</td><td>9.9</td><td>7.850</td><td>7.725</td><td>2.050</td><td>A smarter method finished in about a hundred and thirty-seven hours on ordinary processors, about thirty times cheaper.<br><em>Un método más inteligente terminó en unas ciento treinta y siete horas con procesadores comunes, unas treinta veces más barato.</em></td></tr>
	<tr><td>33</td><td>222 – 226.6</td><td>4.6</td><td>3.575</td><td>4.075</td><td>0.525</td><td>Eleven inputs? The race is on.<br><em>¿Once entradas? Nadie lo sabe. La carrera empieza.</em></td></tr>
	<tr><td>34</td><td>226.7 – 229.3</td><td>2.6</td><td>1.750</td><td>1.425</td><td>0.850</td><td>Made with Strata.<br><em>Hecho con Strata.</em></td></tr>
</table>

<h2><span class="step">23</span> Render it and publish it</h2>

<ol class="steps">
	<li>Open the <strong>Render</strong> tab. The Camera Sequence already holds the twelve shots from step 9.</li>
	<li>Pick <strong>1920 × 1080</strong> and <strong>30 fps</strong>, leave the mode on <strong>Render (offline)</strong> and <strong>Hard-burn</strong> off (the captions travel as separate English and Spanish tracks), and click <strong>Render &amp; Export</strong>. Offline means every frame is drawn, so it takes as long as it takes: 7,062 frames here, the 233.4-second timeline plus a two-second hold.</li>
	<li>Commit the scene from the Git tab if the editor says it has uncommitted changes: a render can only name the commit it came from when the scene is committed, and saving the render settings counts as a change. Here that commit is <code>31be7fe</code>.</li>
	<li>In the <strong>Publish this render</strong> panel under the render, load the English WAV as the narration, the Spanish WAV as the alternate narration (language code <code>es</code>), and the two SRT files as the default and alternate subtitles. Type <code>tejaswigowda/renders</code> as the repository. Press <strong>Prepare publish</strong> and read the file list: it should include <code>audio/</code>, <code>audio/es/</code>, <code>subs/en/</code> and <code>subs/es/</code> next to the three picture sizes (here 220 files, 178 MB). Then press <strong>Publish</strong>.</li>
</ol>

<div class="note"><strong>Two things that went wrong on an earlier film, so you can avoid them.</strong> <strong>Render &amp; publish</strong> publishes the moment the set is prepared, with no narration unless the scene itself declares one; that is how a silent <code>v1</code> was published. Use <strong>Render &amp; Export</strong> first, attach the narration, then publish. And the narration is encoded to AAC, which needs a browser that can also <em>decode</em> AAC: the embedded browser in VS Code cannot, so Strata refuses; this publish was made from desktop Chrome. The scene must also be loaded from a branch (not a pinned commit) so a render can name the commit it came from, and the published <code>render.json</code> records it.</div>

<p class="lede">The film is then served as a master playlist with English and Spanish audio, English and Spanish subtitles and three picture sizes (1080p, 720p, 480p), as the player at the top of this page shows. The narration reports and SRT files are kept next to it in <code>tejaswigowda/renders</code> under <code>one-neuron/narration/</code>.</p>

<h2><span class="step">24</span> Name and class everything</h2>

<p class="lede">Every object was named and given a class as it was made (<code>.corner</code>, <code>.on</code>, <code>.off</code>, <code>.edge</code>, <code>.cut</code>, <code>.camera</code>, <code>.label</code>, <code>.neuron</code>, <code>.logic</code>, <code>.truthtable</code>, <code>.tag</code>, <code>.why</code>, <code>.glyph</code>, <code>.proof</code>, <code>.card</code>, <code>.environment</code>, <code>.light</code>), so this block only checks that nothing slipped through, and then calls <code>requireLabels(true)</code>: from then on a commit is refused while any object is unnamed, duplicated or without a class.</p>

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

<h2 id="open-finished"><span class="step">25</span> Open the finished scene</h2>

<p class="lede"><a href="https://strataeditor.dev/#repo=tejaswigowda/test1&amp;file=one-neuron.json&amp;branch=main">one-neuron.json</a> in <code>tejaswigowda/test1</code> is the scene these blocks build: 298 objects, twelve cameras and twelve shots, 34 subtitle cues and a 233.4-second timeline. Open it, then scrub the Animations tab: at 9 s the inputs appear, at 13 s the neuron says yes, at 47 s the AND column fills in, at 57 s the AND corner is lit, at 72 s OR lights three corners, at 100 s the two diagonals cross, at 112 s two planes light the corners between them, at 120 s the deep network has its title and a wave of glow runs through it, at 138 s x counts twice, from 158 s the ten-input row is on the table, at 190 s the helix is turning, and at 208 s a wave of glow runs through the net. The scene embed near the top is pinned to commit <code>31be7fe</code>, which never goes stale; the link above reads the branch head.</p>

<div class="note"><strong>What was checked, and what differs.</strong> Every block on this page was pasted, one paste at a time, in this order, into an empty scene in the editor (run headless in Chrome), with the Text stencil and the Call card stencil clicked where the text says so. Every block ran without an error, <code>lint()</code> reported nothing, and the scene was saved with <code>editor.toJSON()</code> and loaded again into a fresh editor with the same 298 objects, 12 shots, 34 cues and a 233.4-second timeline. The truth-table answer column was checked against the lit corners, from the saved timeline, once the picture had settled for: AND, OR, NOR, x, x &gt; y, x or y but not both, the two planes together, and all four cube neurons; every one matched. The screenshots are frames of the committed scene at 19, 25, 45, 56, 72, 100, 112, 120, 138, 160, 190 and 208 s, seen through the camera the sequence uses at that time. Which corners light for each rule was also checked outside the editor: an exhaustive search over small integer weights gives exactly 14 patterns for two inputs and 104 for three, and the page&#39;s tables were generated by that same search. The film was then dubbed in English and Español (every cue fits its window, see the Dub section), rendered at 1920 × 1080 and 30 fps and published as <code>one-neuron/v3</code>. Not done: the render has not been watched through, neither narration has been listened to, and no native Spanish speaker has read the translation. Two small differences from the plan this film was built from: the neuron is made of separate named parts instead of one group, so the whole of it can be faded by a class; and the cube camera turns about 35° around the cube instead of 60°, because the labels stay in one plane and become unreadable at steeper angles.</div>

<div class="note" id="film-contract"><strong>The film&#39;s contract.</strong> <em>Units:</em> none: the corners are 0/1 inputs drawn at ±1.6. <em>Claims:</em> the counts in the table are OEIS A000609 (two inputs to nine from the published sequence; ten from arXiv:2612.02719, approved in the OEIS in December 2026). Eight inputs were counted by 1970 (Muroga, Tsuboi and Baugh) and nine in 2006 (Gruzling). The no-cut argument for x-or-y-but-not-both is a complete proof for two inputs. The 1969 label refers to Minsky and Papert&#39;s <em>Perceptrons</em>; the film says only that the book made this the best-known limit of one neuron. <em>Render:</em> <code>one-neuron/v3</code> in <code>tejaswigowda/renders</code>, 1920 × 1080 at 30 fps (7,062 frames, 235.4 s) with English and Español narration and subtitles; made from scene commit <code>31be7fe</code>. <em>Addressable:</em> every object has a name and at least one class, and the scene is marked with <code>requireLabels</code>.</div>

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
