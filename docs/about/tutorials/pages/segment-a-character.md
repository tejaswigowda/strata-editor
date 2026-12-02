---
slug: segment-a-character
title: Cut a character scan into labelled regions
status: published
description: Segment and label a one-piece character scan with SEG when its texture islands are surface patches rather than parts. Look at the evidence in false colour, write a position rule for the regions (helmet, shield, cape, sword and the body bands), cut three overlapping meshes into 25 named, classed parts, check the cut in false colour, and see the first attempt get caught. Uses the JS Shell, on a Sketchfab Standard model; the finished scene is embedded and linked.
image: asset:images/thumbs/segment-a-character.jpg
---

<div class="strata-tutorial-segment-a-scene"></div>

# Cut a character scan into labelled regions

[All tutorials](https://strataeditor.dev/about/tutorials/)

<div class="wc-embed allow-popups" title="Cut a character scan into labelled regions: interactive example"><a href="https://strataeditor.dev/#repo=tejaswigowda/test1@a545ba13cfb09400147d503c6170f63119a5868c&amp;file=knight.json&amp;present=true">Open embed</a></div>

<p class="tagline">A scanned knight arrives as three meshes, one material and 1,645 texture islands, and not one island is &quot;the shield&quot;. The islands are patches of a texture atlas, so the object tutorials&#39; trick of one island, one part does not work. What does work is <strong>where</strong> each patch is. This page cuts the knight into labelled regions by position, with <code>SEG</code>, checks the cut in false colour, and shows the first attempt being caught by that check. Built with the JS Shell.</p>

<div class="note"><strong>Who named this.</strong> The region names, the thresholds and the classes on this page are agent output: an AI agent read the evidence below, wrote the rule and ran the cut, and a human asked for it and approved the commits. The names rest on <code>position</code> alone (SEG records that), and a model could not be asked to do better than the evidence, so this is a description of where things are, not recognition of what they are.</div>

<div class="note"><strong>Start with the object tutorials.</strong> This page assumes <a href="https://strataeditor.dev/about/tutorials/segment-any-mesh.html">Cut any textured mesh into named parts</a> (<code>SEG.data</code>, <code>SEG.split</code>, <code>SEG.preview</code>, the plan and the record) and borrows its idea of a source that is pinned and hashed. <a href="https://strataeditor.dev/about/tutorials/segment-a-scene.html">Cut a scene into named parts</a> is the neighbouring case, where islands that touch are joined into components; here that does not help, and step 3 says why.</div>

<h2><span class="step">1</span> The idea, and what is different here</h2>

<p class="lede">In the avocado, each island is a part. In a room, islands that touch are one object. A scanned character is neither: the texture was baked from one dense surface and then unwrapped into patches of roughly equal size, so a patch is a <em>piece of the armour</em>, not a piece of the knight. The dome of the helmet is one patch; the shield and the torso are many. The colours say nothing, because the whole atlas is one bronze. The one honest signal left is <strong>where a patch sits in space</strong>, and SEG already reports it (<code>at</code>: the patch&#39;s centre, 0 to 1 across the mesh), so a person can write the decision down and SEG will cut exactly there, losing no triangle.</p>

<h2><span class="step">2</span> The model, and its licence</h2>

<p class="lede"><strong>Fantasy Knight</strong> by illustros, on <a href="https://sketchfab.com/3d-models/fantasy-knight-ebb8b121bfd24cb6877f4ecbb125fae3" rel="noopener noreferrer">Sketchfab</a>, under the <strong>Sketchfab Standard</strong> licence (shown as Free Standard on the model page; the file&#39;s own metadata says the same). It is 255,986 triangles in three meshes sharing one material and three textures, and 15,575,252 bytes as downloaded. Download the GLB, then <strong>File → Import</strong> with the dialog&#39;s defaults. The editor reports the import and normalises it (centred and grounded, reversible); the scene gets a chain of empty wrapper nodes ending in <code>Object_4</code> (120,028 triangles), <code>Object_5</code> (114,642) and <code>Object_6</code> (21,316).</p>

<div class="note"><strong>The finished scene is embedded above, and that carries a licence caveat.</strong> The cut scene (<a href="https://strataeditor.dev/#repo=tejaswigowda/test1&amp;file=knight.json">knight.json</a> in <code>tejaswigowda/test1</code>) holds the model&#39;s geometry and textures. The Sketchfab Standard licence lets you use the asset in derivative works but not offer it to others as a standalone file, and whether an embedded player meets that is for the publisher to judge, not something SEG or this page can decide. For your own work, download your own copy and record <em>its</em> hash: <code>shasum -a 256 fantasy_knight.glb</code> gave <code>a3f4b1b5…c65be52</code> for the copy used here.</div>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/kn-whole.png" alt="A bronze armoured knight with a plumed helmet, a kite shield on his left arm and a sword held point-down in front, seen from above and to the front on the left and from the front on the right.">
<figcaption>The import, from two angles: one figure, one material, three meshes. The sword points down; the shield is on the knight&#39;s left arm.</figcaption>
</figure>

<h2><span class="step">3</span> Read what is there</h2>

<p class="lede">First ask each mesh how many islands it has, and how many <em>components</em> (islands that touch in space) those join into. In a room, components are the useful grain. Here they are not:</p>

```
SEG.data('#Object_4', 3).length                          // 68 islands
SEG.components('#Object_4').length                       // 1 component
SEG.components('#Object_5').length                       // 431 (of 535 islands)
SEG.components('#Object_6').length                       // 971 (of 1042 islands)
```

<p>The whole of <code>Object_4</code> is welded into one component, and <code>Object_5</code>&#39;s largest component holds 77 islands and 90,722 of its 114,642 triangles. SEG counts components as the grain only when there are at most three for every four islands; here there are 1 for 68, 431 for 535 and 971 for 1,042, so the grain is islands for all three. This page works on islands, with <code>{ grain: &#39;islands&#39; }</code>, and uses position to group them.</p>

<h2><span class="step">4</span> Look before you cut, in false colour</h2>

<p class="lede">Do a throwaway cut that gives every island its own part, and let <code>SEG.preview</code> paint each part a flat colour. This is the cheapest way to see what the islands are, and it is one undo step.</p>

```
const n = SEG.data('#Object_4', 3)
SEG.split('#Object_4', {
  group: 'Knight_Probe', classes: ['probe'], source: SOURCE,    // SOURCE is defined in step 6
  parts: n.map((x, i) => ({ island: i, name: 'Probe_A_' + String(i).padStart(2, '0'), classes: ['probe'] })) })
SEG.preview('#Knight_Probe')
// ... look, then Undo until Object_4 is back (the preview is one command per part, then the cut)
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/kn-islands.png" alt="One mesh of the knight with each of its 68 texture islands painted a different flat colour: the dome of the helmet is one blue patch, the shield is split into many differently coloured plates, the sword blade is two stripes.">
<figcaption>False colour, one colour per island of <code>Object_4</code> (the palette repeats after ten). The dome of the helmet is a single patch; the shield is many plates; the sword blade is two stripes. An island is a patch of surface, not a part.</figcaption>
</figure>

<p>That settles the method. Naming islands would produce 68 names for a handful of things. Grouping them by where they are produces the handful.</p>

<h2><span class="step">5</span> Three meshes, one knight</h2>

<p>The other two meshes are not copies. Painted one flat colour each, they interleave with the first:</p>

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/kn-meshes.png" alt="The knight painted in three flat colours: red covers the helmet, shield, sword, chest and a central strip down the front; green and blue cover the cape and the back and sides, showing around the red.">
<figcaption>Each original mesh in its own colour. <code>Object_4</code> (red) is the helmet, shield, sword and the front of the body; <code>Object_5</code> (green) and <code>Object_6</code> (blue) are the cape and the rest. The meshes overlap in space, so a region can have parts in more than one of them.</figcaption>
</figure>

<p>Two consequences. The rule must run on all three meshes, and each region will exist up to three times (the shield is almost entirely in the first mesh; the cape is in the other two). The parts are suffixed <code>_A</code>, <code>_B</code> and <code>_C</code> for the mesh they came from, and the classes join them: <code>$S(&#39;.shield&#39;)</code> reaches every shield part whichever mesh it is in.</p>

<h2><span class="step">6</span> Write the rule, then cut</h2>

<p class="lede">The evidence is the world position of each island. The units are the file&#39;s own: the knight is 0.94 tall, <code>y</code> is up, he faces <code>+z</code>, and his shield is on the <code>+x</code> side. <code>SEG.data</code> gives each island&#39;s centre as a fraction of the mesh&#39;s box, so one small function turns that into world coordinates. The rule is an ordered list: the first region whose test passes takes the island.</p>

```
const centres = name => {
  const node = $S('#' + name).nodes[0], box = new THREE.Box3().setFromBufferAttribute(node.geometry.attributes.position);
  node.updateWorldMatrix(true, false);
  return SEG.data('#' + name, 2, { grain: 'islands' }).map(u => {
    const c = new THREE.Vector3(...u.at.map((t, a) => box.min.getComponent(a) + t * (box.max.getComponent(a) - box.min.getComponent(a))));
    return { island: u.island, c: c.applyMatrix4(node.matrixWorld) };
  });
};
const REGIONS = [                                       // first match wins; c is the island's centre, in world units
  ['Sword_Blade',     ['sword', 'blade', 'weapon'],   c => c.z > 0.2 && c.y < 0.47],
  ['Sword_Hilt',      ['sword', 'hilt', 'weapon'],    c => c.z > 0.2],
  ['Shield',          ['shield', 'armor'],            c => c.x > 0.07 && c.z < 0.1],
  ['Cape',            ['cape', 'cloth'],              c => c.x < -0.12 && c.y < 0.6],
  ['Helmet',          ['helmet', 'head', 'armor'],    c => c.y >= 0.72],
  ['Shoulders_Chest', ['torso', 'chest', 'armor'],    c => c.y > 0.58],
  ['Abdomen_Waist',   ['torso', 'abdomen', 'armor'],  c => c.y > 0.42],
  ['Thighs',          ['leg', 'thigh', 'armor'],      c => c.y > 0.25],
  ['Lower_Legs',      ['leg', 'boot', 'armor'],       () => true] ];
const SOURCE = {
  url: 'https://sketchfab.com/3d-models/fantasy-knight-ebb8b121bfd24cb6877f4ecbb125fae3', fetchable: false,
  sha256: 'a3f4b1b5a7113b0fde1f07cd2acf8cd80405578906a74c2de3bc4c3c4c65be52', bytes: 15575252,
  licence: 'Sketchfab Standard (Free Standard), as stated on the Sketchfab model page',
  attribution: 'illustros (https://sketchfab.com/illustros): Fantasy Knight' };
const cut = (mesh, tag) => {
  const by = new Map();
  centres(mesh).forEach(({ island, c }) => {
    const r = REGIONS.find(x => x[2](c));
    if (!by.has(r[0])) by.set(r[0], { r, island: [] });
    by.get(r[0]).island.push(island);
  });
  return SEG.split('#' + mesh, { group: 'Knight_Parts_' + tag, classes: ['knight', 'character'], source: SOURCE,
    parts: [...by.values()].map(({ r, island }) => ({ name: 'Knight_' + r[0] + '_' + tag, classes: r[1], basis: ['position'], island })) });
};
[['Object_4', 'A'], ['Object_5', 'B'], ['Object_6', 'C']].map(([mesh, tag]) => tag + ': ' + cut(mesh, tag)).join('\n')
```

<p>Paste it as one block (the Shell keeps no variables between pastes). Each <code>SEG.split</code> is one undo step, three in all. A <code>source</code> is required, as on every SEG cut: <code>fetchable: false</code> says the model page cannot be re-fetched, so its hash and size are what identify the file. The output, which also shows the triangles being conserved (<code>A</code> adds to 120,028, <code>B</code> to 114,642, <code>C</code> to 21,316):</p>

```
A: Knight_Shield_A: 29521 triangles | Knight_Thighs_A: 11993 triangles | Knight_Shoulders_Chest_A: 24949 triangles | Knight_Abdomen_Waist_A: 16139 triangles | Knight_Sword_Hilt_A: 14761 triangles | Knight_Helmet_A: 13758 triangles | Knight_Sword_Blade_A: 5680 triangles | Knight_Lower_Legs_A: 3227 triangles
B: Knight_Thighs_B: 30875 triangles | Knight_Shoulders_Chest_B: 16814 triangles | Knight_Lower_Legs_B: 20449 triangles | Knight_Cape_B: 25393 triangles | Knight_Abdomen_Waist_B: 14103 triangles | Knight_Sword_Blade_B: 3336 triangles | Knight_Helmet_B: 3242 triangles | Knight_Sword_Hilt_B: 430 triangles
C: Knight_Cape_C: 10018 triangles | Knight_Lower_Legs_C: 4437 triangles | Knight_Sword_Blade_C: 1545 triangles | Knight_Thighs_C: 2540 triangles | Knight_Abdomen_Waist_C: 1998 triangles | Knight_Shoulders_Chest_C: 756 triangles | Knight_Helmet_C: 18 triangles | Knight_Shield_C: 3 triangles | Knight_Sword_Hilt_C: 1 triangles
```

<p>Twenty-five parts in three groups. The parts share the original material, so the knight looks exactly as it did, and each original mesh is replaced by its group. Each group carries a record in <code>userData.segmentation</code> (SEG 1.6.0): the source, the plan as given, the report it was made from, and <code>basis: [&#39;position&#39;]</code> on every part, which says what the names rest on.</p>

<h2><span class="step">7</span> Check it in false colour, and the cut it caught</h2>

<p class="lede">The numbers add up whatever the rule says, so conservation proves nothing about the <em>labels</em>. The check that does is to paint the regions and look. Colour every part by its region, in one command each so that Undo puts the textures back:</p>

```
const col = { Sword_Blade: 0xe6194b, Sword_Hilt: 0xf58231, Shield: 0x4363d8, Cape: 0x9a6324, Helmet: 0xffe119,
  Shoulders_Chest: 0x3cb44b, Abdomen_Waist: 0x46f0f0, Thighs: 0x911eb4, Lower_Legs: 0xf032e6 };
['A', 'B', 'C'].forEach(t => $S('#Knight_Parts_' + t).nodes[0].children.forEach(m =>
  editor.execute(new SetMaterialCommand(editor, m, new MeshBasicMaterial({ color: col[m.name.slice(7).replace(/_[ABC]$/, '')] })))))
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/kn-regions.png" alt="The knight painted by region: a yellow helmet, green shoulders and chest, cyan abdomen, purple thighs, magenta lower legs, an orange sword hilt on a red blade, a brown cape behind, and a blue shield, from the front on the left and from the right on the right.">
<figcaption>The 25 parts coloured by region. The helmet is yellow, the shield blue, the cape brown, the sword red and orange, and the body is four bands from green at the shoulders to magenta at the boots.</figcaption>
</figure>

<div class="note"><strong>The first cut was wrong, and the picture showed it.</strong> The first thresholds were <code>x &gt; 0.12</code> for the shield, a helmet at <code>y &gt; 0.74</code> and no cape. The counts added up and nothing refused, but the false-colour view showed the shield blue only at the top and its middle and lower plates sitting in the abdomen and thigh bands: the shield islands&#39; centres lie at <code>x</code> 0.08 to 0.18 and <code>z</code> −0.10 to −0.16, so most of them fell on the wrong side of the 0.12 line. That first <code>Knight_Shield_A</code> had 9,797 triangles; it now has 29,521. The cape had been scattered across the torso and thigh bands, and is now its own region (25,393 and 10,018 triangles). The fix was two thresholds and a region, found by looking, not by any check SEG runs.</div>

<h2><span class="step">8</span> Label, and use the labels</h2>

<p class="lede">What SEG made is names and classes, so the test of the cut is what you can now say. A selector reaches a region whichever mesh the patch came from:</p>

```
$S('.shield').nodes.map(n => n.name)     // ["Knight_Shield_A", "Knight_Shield_C"]
$S('.sword').nodes.length                 // 6  (blade and hilt, in all three meshes)
$S('.blade').nodes.length                 // 3
$S('.cape').nodes.map(n => n.name)        // ["Knight_Cape_B", "Knight_Cape_C"]
$S('.armor').nodes.length                 // 17
$S('#Knight_Helmet_A')                    // one part, by name
```

<figure>
<img src="https://strataeditor.dev/about/tutorials/screenshots/kn-labels.png" alt="The textured knight with nine labelled leader lines: Helmet, Sword Hilt, Cape and Sword Blade on the left; Shoulders Chest, Abdomen Waist, Shield, Thighs and Lower Legs on the right. Each label shows its classes, for example .shield .armor.">
<figcaption>The labels, with their classes, on the textured model. The callouts were drawn for this figure from each part&#39;s world box through the camera (a throwaway overlay, not an editor feature); in the editor the same names and classes are in the Scene tab&#39;s Object panel.</figcaption>
</figure>

<h2><span class="step">9</span> Where it stops</h2>

<ul>
<li><strong>It is a description of position, not recognition.</strong> Every name rests on <code>position</code>. A knight in another pose, another scale or another orientation needs another rule; the thresholds are in this file&#39;s units and axes.</li>
<li><strong>A patch is never split.</strong> The bands follow island boundaries, not anatomy. The outer edge of the shield, in the right-hand view, is still green, cyan and purple, because those patches&#39; centres fall inside the body&#39;s range. SEG can divide one island by colour, but here the colours are one bronze, and it has no geometric cut.</li>
<li><strong>Some parts are specks.</strong> <code>Knight_Shield_C</code> is 3 triangles, <code>Knight_Sword_Hilt_C</code> 1 and <code>Knight_Helmet_C</code> 18: islands of the third mesh that happen to sit in those regions. They are correct by the rule and useless as objects. If that matters, merge them into the neighbour by changing the rule.</li>
<li><strong>The same region exists up to three times.</strong> That follows from the model arriving as three overlapping meshes, and is why the classes, not the names, are what to select by.</li>
</ul>

<h2><span class="step">10</span> Save it</h2>

<div class="note"><strong>Commit from the Git tab, over HTTPS or localhost.</strong> On a page served over plain <code>http://</code> the browser withholds <code>crypto.subtle</code>, and the Git tab&#39;s upload fails with <code>Cannot read properties of undefined (reading &#39;digest&#39;)</code> before anything is sent. Serve the editor from <code>localhost</code> or <code>https://</code>. The finished scene is <a href="https://strataeditor.dev/#repo=tejaswigowda/test1&amp;file=knight.json">knight.json</a> in <code>tejaswigowda/test1</code> (that link reads the branch head); the player at the top is pinned to commit <code>a545ba1</code>, which never goes stale. Mind the licence when you commit your own: a scene file holds the geometry and textures, so check what the model&#39;s licence allows before a repository is public.</div>

<div class="note"><strong>What was checked.</strong> The plan block in step 6 was pasted, as one block, into the editor on the three imported meshes (restored with Undo) and gave exactly the 25 parts and triangle counts above. The selector results in step 8 and the record (<code>seg_version</code> 1.6.0, <code>method</code> islands, 8 parts and 120,028 triangles in group A, <code>basis</code> <code>[&#39;position&#39;]</code>) were read from that scene, and the committed <code>knight.json</code> at <code>a545ba1</code> was read back from GitHub: 25 parts in three groups (8, 8 and 9), a cape in the second and third, no probe parts or original meshes left, one shared material. The false-colour figures are screenshots of the editor&#39;s viewport, composed into side-by-side frames, with the callouts of step 8 added. <strong>Not checked:</strong> a replay of the record on a fresh import (<code>SEG.replay</code>), the cut on any other model, and the thresholds under any other pose.</div>

<div class="note" id="sources"><strong>The model.</strong> Fantasy Knight by illustros, <a href="https://sketchfab.com/3d-models/fantasy-knight-ebb8b121bfd24cb6877f4ecbb125fae3">on Sketchfab</a>, under the Sketchfab Standard licence (<a href="https://sketchfab.com/licenses">sketchfab.com/licenses</a>). The copy used here is dated 30 November 2026 and is 15,575,252 bytes.</div>

<section class="credits" id="credits">
<h2>Credits and licences</h2>
<h3>People</h3>
<ul>
<li><a href="https://tejaswigowda.com/">Tejaswi Gowda</a> <span class="lic">(script, scene)</span></li>
</ul>
<h3>Assets</h3>
<ul>
<li><a href="https://sketchfab.com/3d-models/fantasy-knight-ebb8b121bfd24cb6877f4ecbb125fae3">Fantasy Knight</a>: illustros (Sketchfab). Geometry and textures appear in the embedded scene <span class="lic">Licence: Sketchfab Standard.</span></li>
</ul>
<h3>Tools</h3>
<p>None used.</p>
</section>

<div class="tutorial-footer">
<a href="https://strataeditor.dev/about/tutorials/">← All tutorials</a> · <a href="https://strataeditor.dev/about/">About</a>
</div>
