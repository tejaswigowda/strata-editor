// ── timelineController.js ─────────────────────────────────────────────────────
// Bridges the pure TimelineModel (the absolute-time representation) to the live
// editor: compiles the model into the ONE scene-wide 'Timeline' clip, registers
// it on scene.animations (so it PLAYS via the mixer AND EXPORTS via glTF), and
// keeps the serialized copy in scene.userData.timeline (versionable).

import * as THREE from 'three';
import * as recipes from './animationRecipes.js';
import * as selectorEngine from './selectorEngine.js';
import { TimelineModel, compileTimeline, TIMELINE_CLIP_NAME, shadowSuppressed } from './timeline.js';
import { applyContentAt, syncTextShadows } from './textChange.js';
import { importedClipsOf, directivesByClip, sampleClipState, clipDirectiveProblems } from './clipDirectives.js';
import { editedPlayback } from './motionEditRuntime.js';
import { applyFaceAt } from './faceRuntime.js';
import { setTransparent } from './materialFlags.js';
import { applySibylFrameState } from './sibylImport.js';

/** Remove any previously compiled Timeline clip from scene.animations. */
function stripTimelineClip( editor ) {

	const scene = editor.scene;
	if ( ! Array.isArray( scene.animations ) ) { scene.animations = []; return; }
	scene.animations = scene.animations.filter( c => {

		const isTimeline = c.name === TIMELINE_CLIP_NAME || ( c.userData && c.userData.isTimeline );
		if ( isTimeline && editor.mixer ) editor.mixer.uncacheClip( c );
		return ! isTimeline;

	} );

}

/**
 * Recompute editor.clipDirectiveProblems on the next tick and, only when the
 * list changed, log it and notify the UI (animationsChanged refreshes the
 * Animations tab's script panel, which prints the problems).
 */
function scheduleDirectiveCheck( editor ) {

	if ( editor.__dirCheckTimer ) return;

	editor.__dirCheckTimer = setTimeout( function () {

		editor.__dirCheckTimer = null;

		const next = clipDirectiveProblems( editor );
		const changed = JSON.stringify( next ) !== JSON.stringify( editor.clipDirectiveProblems || [] );
		editor.clipDirectiveProblems = next;

		if ( ! changed ) return;
		for ( const message of next ) console.error( `Timeline: ${ message }` );
		editor.signals.animationsChanged.dispatch();

	}, 0 );

}

/**
 * Recompile the model → clip, (re)register it on the scene, and persist the
 * serialized representation. Dispatches timelineChanged so the UI refreshes.
 */
export function syncTimeline( editor ) {

	const model = editor.timeline;
	if ( ! model ) return null;

	// NOTE: this used to lead with `holdTimelineAt( editor, 0 )` (snap every
	// currently-held target back to the OLD clip's t=0) to keep recipes' "read
	// the live transform as baseline" (S0/P0/Q0) stable across a mid-scrub
	// recompile. That's now handled more robustly by compileTimeline's own
	// canonical rest-state cache (timeline.js) — which, unlike this, doesn't
	// clobber a FRESH edit (e.g. a SetScaleCommand run right before this
	// syncTimeline call) with the old clip's stale baked-in baseline before
	// the new compile ever gets to see it.

	stripTimelineClip( editor );

	// Persist the canonical (absolute) representation into the scene JSON.
	editor.scene.userData = editor.scene.userData || {};
	if ( model.isEmpty() ) {

		delete editor.scene.userData.timeline;

	} else {

		editor.scene.userData.timeline = model.toJSON();

	}

	let clip = null;
	try {

		clip = compileTimeline( model, { editor, THREE, recipes, selectorEngine } );

	} catch ( e ) {

		console.error( 'Timeline compile error:', e );

	}

	if ( clip ) {

		editor.scene.animations.push( clip );
		if ( editor.mixer ) editor.mixer.uncacheRoot( editor.scene );

	}

	// compileTimeline composes relative deltas (translateX, scaleX, spin turns,
	// ...) by committing each event's final pose onto the live node before
	// compiling the NEXT event on that node (see commitFinalPose in timeline.js)
	// — so by the time it returns, targets are left sitting in whatever pose
	// the LAST compiled event produced, not the rest pose. Snap back to t=0
	// with the freshly-compiled clip so the visible scene always starts clean.
	holdTimelineAt( editor, 0 );

	// A scene can reference a clip/selector that no longer exists (older save,
	// deleted import). Say so loudly instead of silently not playing it. Deferred
	// a tick: during a scene load this runs before the imported clips are attached.
	scheduleDirectiveCheck( editor );

	editor.signals.timelineChanged.dispatch( model );
	editor.signals.animationsChanged.dispatch();
	return clip;

}

/** Load a serialized timeline (from scene.userData) into the live model. */
export function loadTimeline( editor, json ) {

	editor.timeline = json ? TimelineModel.fromJSON( json ) : new TimelineModel();
	syncTimeline( editor );

}

// The Universal Timeline can animate the viewport camera, which lives OUTSIDE the
// exported/mixed scene graph (`editor.camera` is never a child of `editor.scene`).
// THREE.PropertyBinding resolves a clip's track names by searching the BOUND ROOT's
// subtree (`editor.scene` — used both as the GLTFExporter traversal root and as the
// AnimationMixer root), so a camera-uuid track silently fails to bind there ("No
// target node found") — the camera compiles correct keyframes but never actually
// moves, in export OR in live mixer playback. Fix: parent the camera under the
// scene just long enough for the FIRST bind to see it (PropertyBinding caches the
// found node by reference, so restoring the parent immediately after is safe — the
// binding keeps working against the captured object regardless of its later
// parent). Returns a restore() no-op when the camera isn't referenced or is
// already parented under `scene`.
export function includeCameraForBinding( editor, clipOrClips ) {

	const cam = editor.camera;
	const scene = editor.scene;
	if ( ! cam || ! clipOrClips ) return function () {};
	const clips = Array.isArray( clipOrClips ) ? clipOrClips : [ clipOrClips ];
	const referenced = clips.some( clip => clip && clip.tracks && clip.tracks.some( t => t.name.indexOf( cam.uuid ) === 0 ) );
	if ( ! referenced || cam.parent === scene ) return function () {};
	const prevParent = cam.parent;
	scene.add( cam );
	return function () { if ( prevParent ) prevParent.add( cam ); else scene.remove( cam ); };

}

// Which camera the Render tab's Camera Sequence would be using at time `t`,
// given the current scene.userData.renderShots — mirrors Sidebar.Render.js's
// own shot-lookup (minus the crossfade blend, which a live viewport preview
// doesn't need: it just needs to know which single camera is "in charge" right
// now). Falls back to editor.camera when no sequence is configured, same as
// the render export path's own fallback.
export function activeRenderCameraAt( editor, t ) {

	const shots = ( editor.scene.userData && Array.isArray( editor.scene.userData.renderShots ) )
		? editor.scene.userData.renderShots.slice().sort( ( a, b ) => a.at - b.at )
		: [];

	if ( shots.length === 0 ) return editor.camera;

	let i = shots.length - 1;
	while ( i > 0 && shots[ i ].at > t ) i --;

	return ( editor.cameras && editor.cameras[ shots[ i ].camera ] ) || editor.camera;

}

// ── Hold / release (scrub & pause without the "restoreOriginalState" snap-back) ─
// AnimationAction.stop() decrements each binding's use-count to 0, which makes
// three.js write the ORIGINAL (pre-bind) value back onto the object immediately
// ("restoreOriginalState", three.core.js ~L54677) — so the old sampleAt() pattern
// (play → set time → update → stop) sampled the right pose and then IMMEDIATELY
// reverted it. Confirmed live: after stop(), a mid-spin cube's quaternion snapped
// back to identity, not the sampled value.
//
// Fix: hold with ONE THREE.AnimationAction PER TARGET (not the single merged
// clip) — paused, never stopped, so nothing ever restores. Splitting per target
// (rather than one action for the whole clip) is what makes a SCOPED release
// possible: releaseTimelineObject() can stop() just the one target the user is
// about to gizmo-edit while every other target stays held. Sub-clips get a
// STABLE uuid so AnimationMixer.clipAction() (which caches by clip.uuid + root
// uuid) returns the SAME action across repeated scrub calls instead of leaking a
// new one each time.

function targetUuidOf( trackName ) {

	return trackName.split( '.' )[ 0 ];

}

/**
 * One THREE.AnimationAction per distinct target (object/camera uuid) referenced
 * by the compiled Timeline clip. Cheap to call repeatedly (regroups an array;
 * the mixer's own (root,trackName) binding cache — not this function — is what
 * makes repeated calls reuse state).
 * @returns {THREE.AnimationAction[]}
 */
export function getTimelineTargetActions( editor ) {

	const clip = ( editor.scene.animations || [] ).find( c => c.userData && c.userData.isTimeline );
	if ( ! clip ) return [];

	const byTarget = new Map();
	for ( const track of clip.tracks ) {

		const uuid = targetUuidOf( track.name );
		if ( ! byTarget.has( uuid ) ) byTarget.set( uuid, [] );
		byTarget.get( uuid ).push( track );

	}

	const restoreCamera = includeCameraForBinding( editor, clip );
	const actions = [];
	for ( const [ uuid, tracks ] of byTarget ) {

		const subClip = new THREE.AnimationClip( `Timeline:${ uuid }`, clip.duration, tracks );
		subClip.uuid = `timeline-target:${ uuid }`; // stable -> clipAction() cache hit, no per-scrub leak
		actions.push( editor.mixer.clipAction( subClip, editor.scene ) );

	}
	restoreCamera();

	return actions;

}

/**
 * Raw clips living on editor.scene.animations that AREN'T the compiled
 * authored Timeline clip — e.g. an imported glTF/GLB's baked animation. These
 * never go through the TimelineModel/recipe system (arbitrary per-frame
 * keyframe data isn't expressible as `.animate()` sugar), but they still need
 * to ride the SAME one clock for scrub/play/duration to actually be "in" the
 * Animations tab rather than a disconnected side effect.
 *
 * Excludes any clip with an authored directive (`$S().at().play()` and its
 * pause/stop/seek siblings): its span is already on the clock via the event's
 * own `at`/`dur`, so counting it here as well would only restate it. Those
 * clips are still SAMPLED by holdTimelineAt through their directives.
 * @returns {THREE.AnimationClip[]}
 */
export function getImportedClips( editor ) {

	const directed = directivesByClip( editor );
	return importedClipsOf( editor ).filter( c => ! directed.has( c ) );

}

/**
 * One THREE.AnimationAction per imported clip (directed or not). Clips keep a
 * stable uuid (their own), so repeated calls hit the mixer's own (root,clip.uuid)
 * cache instead of leaking a new action each time.
 * @returns {THREE.AnimationAction[]}
 */
export function getImportedClipActions( editor ) {

	return importedClipsOf( editor ).map( clip => editor.mixer.clipAction( clip, editor.scene ) );

}

// Pose every imported clip for global time `t` from its directives (or, with
// none, today's auto-play: start at 0, play once, hold the last frame).
function holdImportedClipsAt( editor, t ) {

	const directed = directivesByClip( editor );
	let any = false;

	for ( const clip of importedClipsOf( editor ) ) {

		// A clip cut by an edit list is posed from its derived (in-memory) clip; the capture
		// itself stays on scene.animations untouched and simply stops contributing.
		const edit = editedPlayback( editor, clip, directed.get( clip ) || [], t );

		if ( edit ) {

			const raw = editor.mixer.existingAction( clip, editor.scene );
			if ( raw ) raw.setEffectiveWeight( 0 );

			const e = editor.mixer.clipAction( edit.clip, editor.scene );
			e.play();
			e.enabled = true;
			e.paused = true;
			e.setEffectiveWeight( 1 );
			e.time = edit.local;
			any = true;
			continue;

		}

		const { local, weight } = sampleClipState( clip, directed.get( clip ) || [], t );
		const a = editor.mixer.clipAction( clip, editor.scene );
		a.play();
		a.enabled = true;
		a.paused = true;
		a.setEffectiveWeight( weight );
		a.time = local;
		any = true;

	}

	return any;

}

/**
 * Sample the timeline at absolute time `t` and LEAVE the pose applied — every
 * target's action is activated + paused (never stopped), so nothing triggers
 * `restoreOriginalState()`; the written pose stays until the next hold/play/
 * release. This is scrub AND pause (both just "hold at time t").
 * @returns {boolean} whether there was anything to sample
 */
export function holdTimelineAt( editor, t ) {

	// 'change' events aren't keyframe tracks (no transform actions exist for a
	// content-only target), so sample them regardless of whether there are any
	// transform actions to hold below.
	applyContentAt( editor, editor.timeline, t );
	editor.needsContentRender = true; // Viewport only renders on demand while nothing is playing

	const actions = getTimelineTargetActions( editor );
	const importedAny = holdImportedClipsAt( editor, t );
	if ( actions.length === 0 && ! importedAny ) {

		const result = applyFaceAt( editor, t );
		applySibylFrameState( editor.scene, t );
		return result;

	}
	for ( const a of actions ) {

		a.play(); // idempotent activation — does NOT reset time/paused if already active
		a.enabled = true;
		a.paused = true;
		a.time = Math.min( Math.max( 0, t ), a.getClip().duration || 0 );

	}
	editor.mixer.update( 0 );
	applyFaceAt( editor, t ); // the authored face goes on top of the posed body (morph weights, eye + head aim)
	refreshCameraProjections( editor ); // fov tracks write camera.fov but never the projection matrix
	applySibylFrameState( editor.scene, t );
	syncMaterialTransparency( editor );
	return true;

}

/**
 * fade/fadeIn/fadeOut/flash all leave `material.transparent = true` set
 * permanently once a node is ever faded (see animationRecipes.js) — needed
 * while opacity is actually animating, but a transparent material sitting at
 * opacity 1 forever still renders through the renderer's separate transparent
 * pass (no depth pre-pass, back-to-front sort), which can look visibly
 * different from a genuinely opaque material — the reported "transparency
 * issue" on render. Rather than special-case every recipe, resync every
 * material's transparent/depthWrite flags to its CURRENT sampled opacity
 * every time the timeline is sampled (scrub, hold, or Render tab capture —
 * all funnel through here): fully opaque -> real opaque material (depth
 * pre-pass, normal sorting), fully invisible -> stop writing depth (avoids
 * z-fighting with whatever it's hidden behind/inside), still mid-fade ->
 * normal alpha blending.
 */
// below this opacity a mesh stops casting its shadow (see syncMaterialTransparency)
const SHADOW_MIN_OPACITY = 0.5;

export function syncMaterialTransparency( editor ) {

	syncTextShadows( editor.scene );

	editor.scene.traverse( function ( node ) {

		if ( ! node.isMesh || ! node.material ) return;

		const materials = Array.isArray( node.material ) ? node.material : [ node.material ];
		let hidden = false, shown = false;
		for ( const mat of materials ) {

			if ( ! mat || mat.opacity === undefined ) continue;
			if ( ! mat.userData || ! mat.userData.__fadeManaged ) continue; // leave user-authored transparency alone

			const opaque = mat.opacity >= 0.999;
			const invisible = mat.opacity <= 0.001;

			// Fully opaque -> restore whatever `transparent` the material had
			// BEFORE the fade recipe touched it (see fadeRecipe's
			// __fadeManagedOrigTransparent comment), not a hardcoded false --
			// a texture that needs its OWN alpha channel even at opacity 1
			// (e.g. a baked call card with a transparent-background QR) would
			// otherwise render with alpha ignored, wiping out its content.
			// A call card's baked texture carries alpha (see Callcard.js keepCallcardAlpha), so it
			// keeps blending at full opacity whatever the saved flag says.
			const keepsAlpha = !! mat.userData.__fadeManagedOrigTransparent || !! ( node.userData && node.userData.isCallcard );
			setTransparent( mat, opaque ? keepsAlpha : true );
			mat.depthWrite = ! invisible;
			if ( mat.opacity < SHADOW_MIN_OPACITY ) hidden = true; else shown = true;

		}

		// The shadow pass ignores opacity: a mesh that has not faded in yet (or has faded out, or is only a ghost)
		// must not leave a full shadow on the wall. castShadow is put back as soon as any of its materials
		// is more than half there again.
		if ( hidden && ! shown ) {

			if ( node.castShadow ) {

				node.castShadow = false;
				shadowSuppressed.add( node );

			}

		} else if ( shadowSuppressed.has( node ) ) {

			node.castShadow = true;
			shadowSuppressed.delete( node );

		}

		// Edge-outline children (see Shell's addEdgeOutline helper) have their own
		// separate material/geometry and aren't touched by the fade recipes at
		// all (LineSegments isn't a Mesh, so the opacity-recipe Group expansion
		// skips it) — without this they'd stay permanently visible even while
		// their parent cube is mid-fade-out/not-yet-faded-in. Mirror the parent's
		// CURRENT visibility/opacity onto the outline every sample instead.
		const outline = node.children.find( c => c.userData && c.userData.isEdgeOutline );
		if ( outline ) {

			const parentMat = Array.isArray( node.material ) ? node.material[ 0 ] : node.material;
			const parentOpacity = parentMat && parentMat.opacity !== undefined ? parentMat.opacity : 1;
			outline.visible = node.visible && parentOpacity > 0.001;

			// the border fades with its cube: a ghost with a solid black outline is not a ghost
			if ( outline.material ) {

				const o = Math.min( 1, Math.max( 0, parentOpacity ) );
				setTransparent( outline.material, o < 0.999 );
				outline.material.opacity = o;

			}

		}

	} );

}

/**
 * Animated `fov` (the camera's extra .animate() property) is written by the
 * mixer onto camera.fov, but PropertyBinding never calls
 * updateProjectionMatrix() — refresh every perspective camera after sampling.
 */
export function refreshCameraProjections( editor ) {

	if ( editor.camera && editor.camera.isPerspectiveCamera ) editor.camera.updateProjectionMatrix();
	for ( const uuid in editor.cameras || {} ) {

		const cam = editor.cameras[ uuid ];
		if ( cam && cam.isPerspectiveCamera ) cam.updateProjectionMatrix();

	}

}

/**
 * Release ONE object from timeline control — e.g. right before the user grabs
 * its gizmo — so the still-held actions for every OTHER target keep re-writing
 * their pose each frame without fighting an edit on THIS one. `stop()` on the
 * lone action for this target triggers `restoreOriginalState()` for just its
 * bindings; we capture the CURRENT (held) pose first and re-apply it right after,
 * so the object doesn't visually jump to its pre-timeline pose — it just becomes
 * a normal, freely-editable object sitting exactly where the playhead showed it.
 * A no-op when `object` isn't currently a Timeline target.
 *
 * `jumpToEnd` (jQuery .stop(clearQueue, jumpToEnd) parity): sample the target's
 * own sub-clip at its final frame before freezing, instead of wherever it
 * currently sits.
 */
export function releaseTimelineObject( editor, object, { jumpToEnd = false } = {} ) {

	if ( ! object ) return;
	const action = getTimelineTargetActions( editor ).find( a => a.getClip().uuid === `timeline-target:${ object.uuid }` );
	if ( ! action ) return;

	if ( jumpToEnd ) {

		action.paused = true;
		action.time = action.getClip().duration || 0;
		editor.mixer.update( 0 );

	}

	const snapshot = {
		position: object.position.clone(),
		quaternion: object.quaternion.clone(),
		scale: object.scale.clone(),
		opacity: object.material ? object.material.opacity : undefined,
		fov: object.isPerspectiveCamera ? object.fov : undefined,
	};
	action.stop();
	object.position.copy( snapshot.position );
	object.quaternion.copy( snapshot.quaternion );
	object.scale.copy( snapshot.scale );
	if ( snapshot.opacity !== undefined ) object.material.opacity = snapshot.opacity;
	if ( snapshot.fov !== undefined ) { object.fov = snapshot.fov; object.updateProjectionMatrix(); }

}

export { TimelineModel };
