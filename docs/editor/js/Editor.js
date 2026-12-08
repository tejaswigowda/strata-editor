import * as THREE from 'three';

import { Config } from './Config.js';
import { Loader } from './Loader.js';
import { normalizeSkinIndices } from './mesh/skinIndices.js';
import { optimizeSkinnedMeshes } from './mesh/skinnedPerf.js';
import { sceneHasToon } from './toon/toonSpec.js';
import { sceneHasShaders } from './shaders/shaderSpec.js';
import { History as _History } from './History.js';
import { Strings } from './Strings.js';
import { Storage as _Storage } from './Storage.js';
import { Selector } from './Selector.js';
import { TimelineModel, invalidateRestState, clearRestStateCache, withCanonicalRestState, withoutEdgeOutlines } from './intelligence/timeline.js';
import { syncTimeline } from './intelligence/timelineController.js';
import { withAuthoredText } from './intelligence/textChange.js';
import { findSharedMaterials } from './intelligence/editOps.js';
import { validateCommand } from './intelligence/commandConstraints.js';
import { assertLoadableScene, assertSceneGraph } from './intelligence/sceneValidation.js';
import { withoutBakedTextures } from './scene/serialize.js';
import { applySceneSun } from './scene/solar.js';
import { applyStoredTheme } from './Theme.js';
import { settleBakedOutline } from './toon/bakedOutlines.js';
import { isRecordScene, canonicalForm, framing, FRAMING } from './export/records.js';
import { regenerateRecords } from './export/regenerate.js';
import { OpLog, snapshotState, flatState } from './export/oplog.js';
import { openOpLog, declareActor } from './export/oplogStore.js';
import { restoreSibylScene, disposeSibylScene, refreshSibylObject, withSibylProjectionState } from './intelligence/sibylImport.js';

var _DEFAULT_CAMERA = new THREE.PerspectiveCamera( 50, 1, 0.001, 1e10 );

_DEFAULT_CAMERA.name = 'Edit Camera'; // the built-in nav camera — never added to editor.cameras, so it can never appear in the Render tab's camera sequencer
_DEFAULT_CAMERA.position.set( 0, 5, 10 );
_DEFAULT_CAMERA.lookAt( new THREE.Vector3() );

function Editor( { storageFree = false } = {} ) {

	this.storageFree = storageFree;
	if ( ! storageFree ) applyStoredTheme();

	const Signal = signals.Signal; // eslint-disable-line no-undef

	this.signals = {

		// script

		editScript: new Signal(),

		// player

		startPlayer: new Signal(),
		stopPlayer: new Signal(),

		// xr

		enterXR: new Signal(),
		offerXR: new Signal(),
		leaveXR: new Signal(),

		// notifications

		editorCleared: new Signal(),

		savingStarted: new Signal(),
		savingFinished: new Signal(),

		transformModeChanged: new Signal(),
		snapChanged: new Signal(),
		spaceChanged: new Signal(),
		rendererCreated: new Signal(),

		// a plan record's geometry was regenerated, or could not be (export/regenerate.js): ( group, { state: 'ready' | 'unavailable', from?, code?, message? } )
		recordStatusChanged: new Signal(),
		rendererUpdated: new Signal(),
		rendererDetectKTX2Support: new Signal(),
		rendererContextLost: new Signal(),
		rendererContextRestored: new Signal(),

		sceneBackgroundChanged: new Signal(),
		sceneEnvironmentChanged: new Signal(),
		sceneFogChanged: new Signal(),
		sceneFogSettingsChanged: new Signal(),
		sceneGraphChanged: new Signal(),
		sceneRendered: new Signal(),

		cameraChanged: new Signal(),
		cameraResetted: new Signal(),

		geometryChanged: new Signal(),

		objectSelected: new Signal(),
		selectionChanged: new Signal(), // dispatches the full array of selected objects
		objectFocused: new Signal(),

		objectAdded: new Signal(),
		objectChanged: new Signal(),
		objectRemoved: new Signal(),

		animationsChanged: new Signal(),

		cameraAdded: new Signal(),
		cameraRemoved: new Signal(),

		helperAdded: new Signal(),
		helperRemoved: new Signal(),

		materialAdded: new Signal(),
		materialChanged: new Signal(),
		materialRemoved: new Signal(),

		scriptAdded: new Signal(),
		scriptChanged: new Signal(),
		scriptRemoved: new Signal(),

		windowResize: new Signal(),

		showHelpersChanged: new Signal(),
		refreshSidebarObject3D: new Signal(),
		historyChanged: new Signal(),

		viewportCameraChanged: new Signal(),
		editCameraSelected: new Signal(), // the user switched the viewport to the Edit Camera (e.g. so the play bar steps aside for the editing chrome)
		subtitlesChanged: new Signal(), // scene.userData.renderSubtitles changed (import, edit, undo/redo) — dispatched with the new cue list
		cameraPathChanged: new Signal(), // the camera path overlay's selected key changed (CameraPath.js)
		viewportShadingChanged: new Signal(),
		timelinePlayRequested: new Signal(), // external "play" trigger (e.g. the #...&play=true overlay button) — Timeline.js listens and calls its own play()
		timelinePauseRequested: new Signal(), // external "pause" trigger (e.g. Present mode's transport bar)
		timelineStopRequested: new Signal(), // external "stop" (rewind to 0) trigger (e.g. Present mode's transport bar)
		timelineSeekRequested: new Signal(), // external scrub trigger, dispatched with a target time in seconds (e.g. Present mode's seek bar)
		timelinePlayheadUpdated: new Signal(), // dispatched every tick with { time, duration } — external listeners (e.g. Present mode's seek bar) mirror the playhead without owning the clock

		// Fully halts the live viewport's own render loop (Viewport.js's
		// renderer.setAnimationLoop) — used by Sidebar.Render.js while its own
		// offscreen renderer exports frames, so two renderer backends (e.g. the
		// live WebGPURenderer and the export's WebGLRenderer) never submit to the
		// same scene's shared GPU resources (light shadow maps, etc.) at once.
		pauseViewportRendering: new Signal(),
		resumeViewportRendering: new Signal(),

		intersectionsDetected: new Signal(),

		pathTracerUpdated: new Signal(),

		animationPanelChanged: new Signal(),
		animationPanelResized: new Signal(),

		animationClipAdded: new Signal(),

		morphTargetsUpdated: new Signal(),

		// Universal timeline (one scene-wide absolute clock — the "op-JSON of time")
		timelineChanged:      new Signal(),

		toggleShell:          new Signal(),
		showJSForSelection:   new Signal(),

		// Edit Mode signals
		editModeChanged:      new Signal(),  // { active, mesh, mode? }
		subObjectSelected:    new Signal(),  // { mode, ids }

		// Lasso selection mode
		lassoModeChanged:     new Signal(),  // { active }

		// Git repo/branch/path settings changed programmatically (e.g. a
		// #repo=...&file=... URL hash preload) — the Git sidebar tab reflects it.
		gitSettingsChanged:   new Signal(),

	};

	// A genuine (non-timeline) edit to an object's base pose/opacity should
	// become the new compile baseline — every SetPosition/Rotation/Scale/
	// Material command dispatches this signal (see their execute()/undo()).
	this.signals.objectChanged.add( object => {

		invalidateRestState( object );
		refreshSibylObject( object );
		const sun = this.scene.userData.sun;
		if ( sun && ( object === this.scene || object.uuid === sun.source || object.uuid === sun.light ) ) applySceneSun( this.scene );

	} );

	this.config = new Config( storageFree ? null : undefined );
	// Who drove each operation, kept beside the history and out of the scene (export/oplog.js, guides/ATTRIBUTION.md).
	this.oplog = storageFree ? new OpLog() : openOpLog();
	this.oplog.witness = () => flatState( this.scene );   // lets the Shell's direct changes be seen (export/oplog.js, diffState)
	this.history = new _History( this );
	this.selector = new Selector( this );
	this.storage = storageFree ? null : new _Storage();
	this.strings = new Strings( this.config );

	this.loader = new Loader( this );

	this.camera = _DEFAULT_CAMERA.clone();

	this.scene = new THREE.Scene();
	this.scene.name = 'Scene';

	this.sceneHelpers = new THREE.Scene();
	this.sceneHelpers.add( new THREE.HemisphereLight( 0xffffff, 0x888888, 2 ) );

	this.backgroundType = 'Default';
	this.environmentType = 'Default';

	this.object = {};
	this.geometries = {};
	this.materials = {};
	this.textures = {};
	this.scripts = {};

	this.materialsRefCounter = new Map(); // tracks how often is a material used by a 3D object

	this.mixer = new THREE.AnimationMixer( this.scene );

	// The universal timeline — one scene-wide absolute clock (the canonical,
	// versionable representation; the $S .then() sugar compiles into it).
	this.timeline = new TimelineModel();

	this.selected = null;
	this.selectionMultiple = []; // all currently selected objects ( includes `selected` as primary )
	this.helpers = {};
	this.helperStates = { cameraHelpers: true, lightHelpers: true, skeletonHelpers: true }; // shared by the View menu and the viewport's camera-hide button

	this.cameras = {};

	this.viewportCamera = this.camera;
	this.viewportShading = 'default';
	this.viewportColor = new THREE.Color();

	this.addCamera( this.camera );

}

Editor.prototype = {

	setScene: function ( scene ) {

		this.scene.uuid = scene.uuid;
		this.scene.name = scene.name;

		this.scene.background = scene.background;
		this.scene.environment = scene.environment;
		this.scene.fog = scene.fog;
		this.scene.backgroundBlurriness = scene.backgroundBlurriness;
		this.scene.backgroundIntensity = scene.backgroundIntensity;
		this.scene.backgroundRotation.copy( scene.backgroundRotation );
		this.scene.environmentRotation.copy( scene.environmentRotation );
		this.scene.environmentIntensity = scene.environmentIntensity;

		this.scene.userData = JSON.parse( JSON.stringify( scene.userData ) );

		// avoid render per object

		this.signals.sceneGraphChanged.active = false;

		while ( scene.children.length > 0 ) {

			this.addObject( scene.children[ 0 ] );

		}

		this.signals.sceneGraphChanged.active = true;
		applySceneSun( this.scene );
		this.signals.sceneGraphChanged.dispatch();

		this.signals.sceneEnvironmentChanged.dispatch( this.environmentType, scene.environment );

		// Bug-1 class guard: shared Material instances across nodes silently
		// couple their per-instance animations/edits together. Loud, not silent.
		findSharedMaterials( this.scene );

		// A freshly loaded scene's authored values ARE the new canonical rest
		// state — drop anything cached from whatever scene/session preceded it.
		clearRestStateCache();

		// Restore the universal timeline from the (versioned) scene JSON, then
		// recompile it into the scene-wide clip so it plays / exports immediately.
		this.timeline = TimelineModel.fromJSON( this.scene.userData && this.scene.userData.timeline );
		syncTimeline( this );

	},

	//

	addObject: function ( object, parent, index ) {

		var scope = this;

		optimizeSkinnedMeshes( object );

		object.traverse( function ( child ) {

			settleBakedOutline( child ); // a glTF's own outline hull must not hide the object it outlines
			if ( child.geometry !== undefined ) scope.addGeometry( child.geometry );
			if ( child.material !== undefined ) scope.addMaterial( child.material );

			scope.addCamera( child );
			scope.addHelper( child );

		} );

		if ( parent === undefined ) {

			this.scene.add( object );

		} else {

			parent.children.splice( index, 0, object );
			object.parent = parent;

		}

		this.signals.objectAdded.dispatch( object );
		this.signals.sceneGraphChanged.dispatch();
		if ( object.userData.sibyl?.manifest ) {

			restoreSibylScene( object, () => { this.needsContentRender = true; } ).catch( error => {

				console.error( error );
				alert( error.message );

			} );

		}

	},

	nameObject: function ( object, name ) {

		object.name = name;
		this.signals.sceneGraphChanged.dispatch();

	},

	removeObject: function ( object ) {

		if ( object.parent === null ) return; // avoid deleting the camera or scene

		var scope = this;

		object.traverse( function ( child ) {

			scope.removeCamera( child );
			scope.removeHelper( child );

			if ( child.material !== undefined ) scope.removeMaterial( child.material );

		} );

		object.parent.remove( object );

		this.signals.objectRemoved.dispatch( object );
		this.signals.sceneGraphChanged.dispatch();

	},

	addGeometry: function ( geometry ) {

		this.geometries[ geometry.uuid ] = geometry;

	},

	setGeometryName: function ( geometry, name ) {

		geometry.name = name;
		this.signals.sceneGraphChanged.dispatch();

	},

	addMaterial: function ( material ) {

		if ( Array.isArray( material ) ) {

			for ( var i = 0, l = material.length; i < l; i ++ ) {

				this.addMaterialToRefCounter( material[ i ] );

			}

		} else {

			this.addMaterialToRefCounter( material );

		}

		this.signals.materialAdded.dispatch();

	},

	addMaterialToRefCounter: function ( material ) {

		var materialsRefCounter = this.materialsRefCounter;

		var count = materialsRefCounter.get( material );

		if ( count === undefined ) {

			materialsRefCounter.set( material, 1 );
			this.materials[ material.uuid ] = material;

		} else {

			count ++;
			materialsRefCounter.set( material, count );

		}

	},

	removeMaterial: function ( material ) {

		if ( Array.isArray( material ) ) {

			for ( var i = 0, l = material.length; i < l; i ++ ) {

				this.removeMaterialFromRefCounter( material[ i ] );

			}

		} else {

			this.removeMaterialFromRefCounter( material );

		}

		this.signals.materialRemoved.dispatch();

	},

	removeMaterialFromRefCounter: function ( material ) {

		var materialsRefCounter = this.materialsRefCounter;

		var count = materialsRefCounter.get( material );
		count --;

		if ( count === 0 ) {

			materialsRefCounter.delete( material );
			delete this.materials[ material.uuid ];

		} else {

			materialsRefCounter.set( material, count );

		}

	},

	getMaterialById: function ( id ) {

		var material;
		var materials = Object.values( this.materials );

		for ( var i = 0; i < materials.length; i ++ ) {

			if ( materials[ i ].id === id ) {

				material = materials[ i ];
				break;

			}

		}

		return material;

	},

	setMaterialName: function ( material, name ) {

		material.name = name;
		this.signals.sceneGraphChanged.dispatch();

	},

	addTexture: function ( texture ) {

		this.textures[ texture.uuid ] = texture;

	},

	//

	addCamera: function ( camera ) {

		if ( camera.isCamera ) {

			this.cameras[ camera.uuid ] = camera;

			this.signals.cameraAdded.dispatch( camera );

		}

	},

	removeCamera: function ( camera ) {

		if ( this.cameras[ camera.uuid ] !== undefined ) {

			delete this.cameras[ camera.uuid ];

			this.signals.cameraRemoved.dispatch( camera );

		}

	},

	//

	addHelper: function () {

		var geometry = new THREE.SphereGeometry( 2, 4, 2 );
		var material = new THREE.MeshBasicMaterial( { color: 0xff0000, visible: false } );

		return function ( object, helper ) {

			if ( helper === undefined ) {

				if ( object.isCamera ) {

					helper = new THREE.CameraHelper( object );

				} else if ( object.isPointLight ) {

					helper = new THREE.PointLightHelper( object, 1 );

					helper.matrix = new THREE.Matrix4();
					helper.matrixAutoUpdate = true;

					const light = object;
					const editor = this;

					helper.updateMatrixWorld = function () {

						light.getWorldPosition( this.position );

						const distance = editor.viewportCamera.position.distanceTo( this.position );
						this.scale.setScalar( distance / 30 );

						this.updateMatrix();
						this.matrixWorld.copy( this.matrix );

						const children = this.children;

						for ( let i = 0, l = children.length; i < l; i ++ ) {

							children[ i ].updateMatrixWorld();

						}

					};

				} else if ( object.isDirectionalLight ) {

					helper = new THREE.DirectionalLightHelper( object, 1 );

				} else if ( object.isSpotLight ) {

					helper = new THREE.SpotLightHelper( object );

				} else if ( object.isHemisphereLight ) {

					helper = new THREE.HemisphereLightHelper( object, 1 );

				} else if ( object.isSkinnedMesh ) {

					helper = new THREE.SkeletonHelper( object.skeleton.bones[ 0 ] );

				} else if ( object.isBone === true && object.parent && object.parent.isBone !== true ) {

					helper = new THREE.SkeletonHelper( object );

				} else {

					// no helper for this object type
					return;

				}

				const picker = new THREE.Mesh( geometry, material );
				picker.name = 'picker';
				picker.userData.object = object;
				helper.add( picker );

			}

			this.sceneHelpers.add( helper );
			this.helpers[ object.id ] = helper;

			this.signals.helperAdded.dispatch( helper );

		};

	}(),

	removeHelper: function ( object ) {

		if ( this.helpers[ object.id ] !== undefined ) {

			var helper = this.helpers[ object.id ];
			helper.parent.remove( helper );
			helper.dispose();

			delete this.helpers[ object.id ];

			this.signals.helperRemoved.dispatch( helper );

		}

	},

	//

	addScript: function ( object, script ) {

		if ( this.scripts[ object.uuid ] === undefined ) {

			this.scripts[ object.uuid ] = [];

		}

		this.scripts[ object.uuid ].push( script );

		this.signals.scriptAdded.dispatch( script );

	},

	removeScript: function ( object, script ) {

		if ( this.scripts[ object.uuid ] === undefined ) return;

		var index = this.scripts[ object.uuid ].indexOf( script );

		if ( index !== - 1 ) {

			this.scripts[ object.uuid ].splice( index, 1 );

		}

		this.signals.scriptRemoved.dispatch( script );

	},

	getObjectMaterial: function ( object, slot ) {

		var material = object.material;

		if ( Array.isArray( material ) && slot !== undefined ) {

			material = material[ slot ];

		}

		return material;

	},

	setObjectMaterial: function ( object, slot, newMaterial ) {

		if ( Array.isArray( object.material ) && slot !== undefined ) {

			object.material[ slot ] = newMaterial;

		} else {

			object.material = newMaterial;

		}

	},

	setViewportCamera: function ( uuid ) {

		this.viewportCamera = this.cameras[ uuid ] || this.camera;
		this.signals.viewportCameraChanged.dispatch();

	},

	setViewportShading: function ( value ) {

		this.viewportShading = value;
		this.signals.viewportShadingChanged.dispatch();

	},

	//

	select: function ( object ) {

		this.selector.select( object );

	},

	selectMultiple: function ( object, additive ) {

		this.selector.select( object, additive );

	},

	getSelectedObjects: function () {

		return this.selectionMultiple.slice();

	},

	selectById: function ( id ) {

		if ( id === this.camera.id ) {

			this.select( this.camera );
			return;

		}

		this.select( this.scene.getObjectById( id ) );

	},

	selectByUuid: function ( uuid ) {

		var scope = this;

		this.scene.traverse( function ( child ) {

			if ( child.uuid === uuid ) {

				scope.select( child );

			}

		} );

	},

	deselect: function () {

		this.selector.deselect();

	},

	focus: function ( object ) {

		if ( object !== undefined ) {

			this.signals.objectFocused.dispatch( object );

		}

	},

	focusById: function ( id ) {

		this.focus( this.scene.getObjectById( id ) );

	},

	clear: function () {

		const previousObjects = this.scene.children.slice();
		this.history.clear();
		if ( this.oplog ) this.oplog.note( 'reset' );   // File, New: what was done before is not in the scene any more
		this.storage?.clear();
		this.recordStatus = new Map();
		this.recordReady = null;

		this.camera.copy( _DEFAULT_CAMERA );
		this.signals.cameraResetted.dispatch();

		this.scene.name = 'Scene';
		this.scene.userData = {};
		this.scene.background = null;
		this.scene.environment = null;
		this.scene.fog = null;

		var objects = this.scene.children;

		this.signals.sceneGraphChanged.active = false;

		while ( objects.length > 0 ) {

			this.removeObject( objects[ 0 ] );

		}
		for ( const object of previousObjects ) disposeSibylScene( object );

		this.signals.sceneGraphChanged.active = true;

		this.geometries = {};
		this.materials = {};
		this.textures = {};
		this.scripts = {};

		this.materialsRefCounter.clear();

		this.animations = {};
		this.scene.animations = [];
		this.mixer.stopAllAction();

		this.timeline = new TimelineModel();

		this.deselect();

		this.backgroundType = 'Default';
		this.environmentType = 'Default';

		this.signals.editorCleared.dispatch();

	},

	//

	validateSceneForLoad: function ( json, operation = 'load' ) {

		return assertLoadableScene( json, operation );

	},

	fromJSON: async function ( json ) {

		json = assertLoadableScene( json, 'load' );
		var loader = new THREE.ObjectLoader();

		// A record (scene.userData.record, see export/records.js) is saved without a camera, controls, renderer settings or history: how the last person looked at
		// it is not part of it, and would put a camera matrix in every diff. Its view is derived from the scene below.
		const parse = async ( data, field ) => {

			try {

				return await loader.parseAsync( data );

			} catch ( error ) {

				const root = data?.object;
				throw new Error( `load: "${ root?.name || root?.uuid || field }" ${ field }.object (got ${ root?.type || 'unknown type' }): ${ error.message }`, { cause: error } );

			}

		};
		var camera = json.camera !== undefined ? await parse( json.camera, 'camera' ) : null;
		const scene = await parse( json.scene, 'scene' );

		// `json.camera` is whichever camera the VIEWPORT was looking through at
		// save time (`viewportCamera.toJSON()` in toJSON()) — that may be a genuine
		// SCENE camera, not `this.camera` (the editor's own free/default camera).
		// Only copy its TRANSFORM onto `this.camera` (so the last free-camera view
		// comes back); `this.camera`'s uuid must stay STABLE and never collide with
		// a scene camera's uuid — reassigning it here used to overwrite the default
		// camera's identity with a scene camera's uuid, so once setScene() below
		// re-registered that scene camera into `this.cameras`, it silently replaced
		// the default camera's entry and the "no scene camera" option vanished from
		// the viewport camera dropdown. Which camera to actually VIEW through is
		// re-resolved after the scene (and its cameras) exist again, below.
		const savedViewportCameraUuid = camera ? camera.uuid : this.camera.uuid;
		const defaultCameraName = this.camera.name; // .copy() also copies .name; keep the default camera's own
		if ( camera ) this.camera.copy( camera );
		this.camera.name = defaultCameraName;

		if ( json.controls !== undefined ) {

			this.controls.fromJSON( json.controls );

		}

		this.signals.cameraResetted.dispatch();

		this.history.fromJSON( json.history );
		if ( this.oplog ) this.oplog.note( 'load' );   // what a loaded scene holds was not written in this log
		this.scripts = json.scripts;

		normalizeSkinIndices( scene );

		// Toon materials serialise as standard-material twins (see toon/ToonLook.js);
		// rebuild the MToon materials before the scene goes live.
		if ( sceneHasToon( scene ) ) {

			try {

				( await import( './toon/ToonLook.js' ) ).restoreLooks( scene );

			} catch ( e ) {

				console.warn( 'Editor: toon materials could not be restored; the scene keeps its standard-material twins', e );

			}

		}

		// TSL shader presets (shaders/ShaderLibrary.js) serialise as standard twins too.
		try {

			if ( sceneHasShaders( scene ) ) ( await import( './shaders/ShaderLibrary.js' ) ).restoreShaders( scene );

		} catch ( e ) {

			console.warn( 'Editor: shader presets could not be restored; the scene keeps its standard-material twins', e );

		}

		await restoreSibylScene( scene, () => { this.needsContentRender = true; } );

		// Reattach animation clips (saved separately in toJSON) to their owners by
		// uuid, before setScene() moves the objects into the live scene.

		if ( Array.isArray( json.animations ) && json.animations.length > 0 ) {

			const clipsByUuid = new Map();

			for ( const entry of json.animations ) {

				if ( clipsByUuid.has( entry.object ) === false ) clipsByUuid.set( entry.object, [] );
				clipsByUuid.get( entry.object ).push( THREE.AnimationClip.parse( entry.clip ) );

			}

			scene.traverse( function ( object ) {

				const clips = clipsByUuid.get( object.uuid );
				if ( clips !== undefined ) object.animations = clips;

			} );

		}

		this.backgroundType = json.backgroundType || 'Default';
		this.environmentType = json.environmentType || 'Default';

		this.setScene( scene );

		// Re-select whichever camera the viewport was looking through: a genuine
		// scene camera if setScene() just re-registered one with that uuid (see the
		// note above), otherwise setViewportCamera()'s own fallback picks the
		// default free camera.
		this.setViewportCamera( savedViewportCameraUuid );

		// A record has no saved view: derive it from the scene, the same way every time.
		if ( json.camera === undefined && isRecordScene( this.scene.userData ) ) this.frameRecord();

		// A plan record (packaging "plan") holds its labels and its plan and no geometry: cut it again from its hashed source. The record is open and usable
		// meanwhile, and stays open, marked geometry unavailable, if the source cannot be had. `await editor.recordReady` to wait for it.
		this.recordStatus = new Map();
		this.recordReady = null;
		if ( isRecordScene( this.scene.userData ) && this.scene.userData.record.packaging === 'plan' ) this.recordReady = regenerateRecords( this );

		// setScene() copies the scene's children but not its own animations array
		// — EXCEPT the Universal Timeline clip, which setScene()'s syncTimeline()
		// call already recompiled fresh from scene.userData.timeline (the model)
		// + the just-loaded rest state, and pushed onto this.scene.animations
		// itself. Re-assigning the RAW clip parsed straight out of the saved JSON
		// here would silently throw that fresh recompile away and reinstate
		// whatever (possibly stale/pre-fix) keyframes were baked in at save time
		// — the same "compile must be pure" guarantee canonical-rest-state exists
		// to protect. Keep only genuinely non-Timeline clips from the saved data
		// (e.g. an imported asset's own skeletal/character animations) and merge
		// them in alongside the fresh Timeline clip, instead of overwriting it.
		if ( Array.isArray( scene.animations ) && scene.animations.length > 0 ) {

			const nonTimelineClips = scene.animations.filter( c => ! ( c.userData && c.userData.isTimeline ) );

			if ( nonTimelineClips.length > 0 ) {

				this.scene.animations = [ ...( this.scene.animations || [] ), ...nonTimelineClips ];
				this.signals.sceneGraphChanged.dispatch();
				this.signals.animationsChanged.dispatch();

			}

		}

	},

	toJSON: function () {

		assertSceneGraph( this.scene ); // Three.js serializes children recursively.
		applySceneSun( this.scene );
		// scripts clean up

		var scene = this.scene;
		var scripts = this.scripts;

		for ( var key in scripts ) {

			var script = scripts[ key ];

			if ( script.length === 0 || scene.getObjectByProperty( 'uuid', key ) === undefined ) {

				delete scripts[ key ];

			}

		}

		// Animation clips — three.js scene.toJSON() does not serialize
		// object.animations, so capture them here (keyed by owner uuid) and
		// restore them in fromJSON(). This is what lets clips persist through
		// Save / autosave / the Git commit.

		const animations = [];

		scene.traverse( function ( object ) {

			if ( Array.isArray( object.animations ) ) {

				for ( const clip of object.animations ) {

					animations.push( { object: object.uuid, clip: THREE.AnimationClip.toJSON( clip ) } );

				}

			}

		} );

		const json = {

			metadata: {},
			project: {
				renderer: this.config.getKey( 'project/renderer/type' ),
				shadows: this.config.getKey( 'project/renderer/shadows' ),
				shadowType: this.config.getKey( 'project/renderer/shadowType' ),
				toneMapping: this.config.getKey( 'project/renderer/toneMapping' ),
				toneMappingExposure: this.config.getKey( 'project/renderer/toneMappingExposure' )
			},

			camera: this.viewportCamera.toJSON(),
			controls: this.controls.toJSON(),
			// Serialize the CANONICAL rest state, not whatever transient pose the
			// timeline happens to be showing right now (mid-scrub/mid-play) — see
			// withCanonicalRestState's own doc comment for why this matters. Also
			// strip edge-outline helper children (see withoutEdgeOutlines) since
			// their EdgesGeometry can't round-trip through ObjectLoader.
			scene: withSibylProjectionState( this.scene, () => withAuthoredText( this.scene, () => withCanonicalRestState( this.scene, () => withoutEdgeOutlines( this.scene, () => withoutBakedTextures( this.scene, () => this.scene.toJSON() ) ) ) ) ),
			animations: animations,
			scripts: this.scripts,
			history: this.history.toJSON(),
			backgroundType: this.backgroundType,
			environmentType: this.environmentType

		};

		// A record is saved without how it was last looked at (camera, controls, renderer settings, undo history), so that opening one, orbiting and
		// saving changes nothing. Its view is derived from the scene on open (frameRecord). See export/records.js.
		return isRecordScene( this.scene.userData ) ? canonicalForm( json ) : json;

	},

	sceneForSave: function () {

		return assertLoadableScene( this.toJSON(), 'save' );

	},

	/** The view a record opens with: from the scene's bounding box, the same every time; `scene.userData.record.view` ({ position, target }) wins when one was set deliberately. */
	frameRecord: function () {

		const box = new THREE.Box3().setFromObject( this.scene );
		if ( box.isEmpty() ) return;
		const record = this.scene.userData.record, f = framing( { min: box.min.toArray(), max: box.max.toArray() }, record && record.view );
		this.camera.fov = FRAMING.fov;
		this.camera.near = f.near; this.camera.far = f.far;
		this.camera.position.fromArray( f.position );
		this.camera.updateProjectionMatrix();
		this.controls.center.fromArray( f.target );
		this.camera.lookAt( this.controls.center );
		this.signals.cameraResetted.dispatch();

	},

	objectByUuid: function ( uuid ) {

		return this.scene.getObjectByProperty( 'uuid', uuid, true );

	},

	execute: function ( cmd, optionalName ) {

		const refusal = validateCommand( cmd );
		if ( refusal ) {

			console.warn( refusal.message );
			return refusal;

		}
		this.history.execute( cmd, optionalName );
		return { success: true };

	},

	/** Say who is driving this tab: { id, kind: 'user' | 'agent' }. Self-reported and unauthenticated; an agent that does not say so is logged as the user. */
	setActor: function ( actor ) {

		return declareActor( this.oplog, actor, this.storageFree ? null : undefined );

	},

	/** The two artifacts attribution is computed from, separate from the scene: the operation log, and the final state it is checked against. */
	attributionArtifacts: function () {

		return { oplog: this.oplog.toJSON(), state: snapshotState( this.scene, { timeline: this.timeline && this.timeline.toJSON ? this.timeline.toJSON() : null } ) };

	},

	undo: function () {

		this.history.undo();

	},

	redo: function () {

		this.history.redo();

	},

	utils: {

		save: save,
		saveArrayBuffer: saveArrayBuffer,
		saveString: saveString,
		formatNumber: formatNumber

	}

};

const link = document.createElement( 'a' );

function save( blob, filename ) {

	if ( link.href ) {

		URL.revokeObjectURL( link.href );

	}

	link.href = URL.createObjectURL( blob );
	link.download = filename || 'data.json';
	link.dispatchEvent( new MouseEvent( 'click' ) );

}

function saveArrayBuffer( buffer, filename ) {

	save( new Blob( [ buffer ], { type: 'application/octet-stream' } ), filename );

}

function saveString( text, filename ) {

	save( new Blob( [ text ], { type: 'text/plain' } ), filename );

}

function formatNumber( number ) {

	return new Intl.NumberFormat( 'en-us', { useGrouping: true } ).format( number );

}

export { Editor };
