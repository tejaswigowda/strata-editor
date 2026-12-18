import * as THREE from '../../../build/three.module.js';
import { unzipSync, strFromU8 } from '../../../examples/jsm/libs/fflate.module.js';
import { validateSibylPackage, validateSibylStream, resolveSibylStream, buildSibylCameraFrames, buildSibylCameraEvents, applySibylProjection, estimateSibylUp, estimateSibylFloor, estimateSibylScale, sibylCardFrustum } from './sibylCore.js';
import { AddObjectCommand } from '../commands/AddObjectCommand.js';
import { SetValueCommand } from '../commands/SetValueCommand.js';
import { SetTimelineCommand } from '../commands/SetTimelineCommand.js';
import { MultiCmdsCommand } from '../commands/MultiCmdsCommand.js';
import { ChainableSet } from './opPrimitive.js';

const runtimes = new WeakMap();
const clone = value => JSON.parse( JSON.stringify( value ) );

// The Git tab's repository ("owner/name"), where hls.webcli.app releases are published under renders/.
function defaultSceneRepo() {

	try {

		const url = String( JSON.parse( globalThis.localStorage?.getItem( 'git-settings' ) )?.repoUrl ?? '' ).trim().replace( /\.git$/, '' );
		const match = /github\.com[/:]([^/]+)\/([^/]+)/.exec( url ) ?? /^([\w.-]+)\/([\w.-]+)$/.exec( url );
		return match ? `${ match[ 1 ] }/${ match[ 2 ] }` : '';

	} catch ( e ) { return ''; }

}

function localMediaDB() {

	if ( ! globalThis.indexedDB || ! globalThis.crypto?.subtle ) throw new Error( 'Sibyl local-only media requires IndexedDB and SHA-256 in a secure browser context.' );
	return new Promise( ( resolve, reject ) => {

		const request = indexedDB.open( 'strata-sibyl-media', 1 );
		request.onupgradeneeded = () => request.result.createObjectStore( 'blobs' );
		request.onsuccess = () => resolve( request.result );
		request.onerror = () => reject( new Error( `Sibyl local media database unavailable: ${ request.error?.message }` ) );
		request.onblocked = () => reject( new Error( 'Sibyl local media database is blocked by another browser tab.' ) );

	} );

}

export async function storeSibylMedia( assets ) {

	const db = await localMediaDB();
	try {

		const entries = await Promise.all( Object.entries( assets ).map( async ( [ name, bytes ] ) => {

			const hash = await crypto.subtle.digest( 'SHA-256', bytes );
			const sha256 = Array.from( new Uint8Array( hash ), byte => byte.toString( 16 ).padStart( 2, '0' ) ).join( '' );
			return { name, bytes, sha256 };

		} ) );
		await new Promise( ( resolve, reject ) => {

			const transaction = db.transaction( 'blobs', 'readwrite' );
			transaction.oncomplete = resolve;
			transaction.onabort = transaction.onerror = () => reject( new Error( `Sibyl local media storage failed: ${ transaction.error?.message || 'transaction aborted' }` ) );
			for ( const { name, bytes, sha256 } of entries ) transaction.objectStore( 'blobs' ).put( new Blob( [ bytes ], { type: name.endsWith( '.webm' ) ? 'video/webm' : 'video/mp4' } ), sha256 );

		} );
		return Object.fromEntries( entries.map( ( { name, bytes, sha256 } ) => [ name, { name, sha256, byteLength: bytes.byteLength, mime: name.endsWith( '.webm' ) ? 'video/webm' : 'video/mp4' } ] ) );

	} finally { db.close(); }

}

export async function loadSibylMedia( ref ) {

	if ( ! /^[0-9a-f]{64}$/.test( ref?.sha256 ) ) throw new Error( 'Sibyl media reference has no valid SHA-256 hash.' );
	const db = await localMediaDB();
	try {

		const blob = await new Promise( ( resolve, reject ) => {

			const transaction = db.transaction( 'blobs', 'readonly' );
			const request = transaction.objectStore( 'blobs' ).get( ref.sha256 );
			request.onsuccess = () => resolve( request.result );
			request.onerror = () => reject( request.error );
			transaction.onabort = () => reject( transaction.error );

		} );
		if ( ! blob ) throw new Error( `Missing local Sibyl media "${ ref.name }" (${ ref.sha256 }). Reimport the original package in this browser; Git stores references only.` );
		const bytes = new Uint8Array( await blob.arrayBuffer() );
		const digest = new Uint8Array( await crypto.subtle.digest( 'SHA-256', bytes ) );
		const hash = Array.from( digest, byte => byte.toString( 16 ).padStart( 2, '0' ) ).join( '' );
		if ( bytes.byteLength !== ref.byteLength || hash !== ref.sha256 ) throw new Error( `Sibyl local media integrity check failed for "${ ref.name }". Reimport the package.` );
		return bytes;

	} finally { db.close(); }

}

export async function readSibylFiles( input ) {

	if ( typeof input === 'string' || input instanceof URL ) {

		const response = await fetch( input );
		if ( ! response.ok ) throw new Error( `Sibyl download failed: HTTP ${ response.status }` );
		input = new Uint8Array( await response.arrayBuffer() );

	}
	if ( input instanceof ArrayBuffer ) input = new Uint8Array( input );
	if ( input instanceof Uint8Array ) return unzipSync( input );
	const files = Array.from( input || [] );
	if ( files.length === 1 && /\.zip$/i.test( files[ 0 ].name ) ) return unzipSync( new Uint8Array( await files[ 0 ].arrayBuffer() ) );
	const entries = await Promise.all( files.map( async file => [ file.webkitRelativePath || file.name, new Uint8Array( await file.arrayBuffer() ) ] ) );
	return Object.fromEntries( entries );

}

export function parseSibylFiles( files, { plate = true } = {} ) {

	const manifests = Object.keys( files ).filter( path => /(^|\/)manifest\.json$/.test( path ) && ! path.startsWith( '__MACOSX/' ) );
	if ( manifests.length !== 1 ) throw new Error( 'Sibyl import requires exactly one manifest.json.' );
	const prefix = manifests[ 0 ].slice( 0, - 'manifest.json'.length );
	const required = path => {

		if ( ! files[ prefix + path ] ) throw new Error( `Sibyl package is missing ${ path }.` );
		return files[ prefix + path ];

	};
	const json = path => JSON.parse( strFromU8( required( path ) ) );
	const manifest = json( 'manifest.json' ), camera = json( 'camera.json' ), tracks = json( 'tracks.json' );
	const info = validateSibylPackage( manifest, camera, tracks );
	const assets = plate ? { 'plate.mp4': required( 'plate.mp4' ) } : {};
	for ( const id of info.actors ) assets[ `actors/${ id }.webm` ] = required( `actors/${ id }.webm` );
	return { manifest, camera, tracks, info, assets };

}

function positive( value, label ) {

	if ( ! Number.isFinite( value ) || value <= 0 ) throw new Error( `${ label } must be positive and finite.` );
	return value;

}

export function sibylWorldTransform( data, settings ) {

	const { manifest, camera, tracks, info } = data;
	const depth = positive( manifest.solve?.scene_depth, 'Sibyl scene_depth' );
	const up = settings.up === false ? [ 0, 0, 0, 1 ] : estimateSibylUp( camera.frames ).alignment;
	const actorFrames = info.actors.flatMap( id => tracks.actors[ id ].frames );
	const scale = settings.scale === 'auto' ? estimateSibylScale( actorFrames, camera.frames, { ...info, depth, actorHeight: settings.actorHeight } ).scale : positive( settings.scale, 'Sibyl scale' );
	const floor = settings.floor === 'feet' ? estimateSibylFloor( camera.frames, actorFrames, { ...info, depth, upAlignment: up, sceneDepth: depth } ) : { floorY: Number( settings.floor ), fallback: false };
	if ( ! Number.isFinite( floor.floorY ) ) throw new Error( 'Sibyl floor must be "feet" or a finite local height.' );
	return { quaternion: up, scale, y: - floor.floorY * scale, floor };

}

function applyWorld( root, updateGround = true ) {

	const data = root.userData.sibyl;
	const fit = sibylWorldTransform( data, data.world );
	root.quaternion.fromArray( fit.quaternion );
	root.scale.setScalar( fit.scale );
	root.position.y = fit.y;
	data.floorFit = fit.floor;
	if ( ! updateGround ) return;
	for ( const child of root.children ) {

		if ( child.userData.sibyl?.role !== 'ground' ) continue;
		const inverse = root.quaternion.clone().invert();
		child.position.set( 0, fit.floor.floorY, 0 ).applyQuaternion( inverse );
		child.quaternion.copy( inverse ).multiply( new THREE.Quaternion().setFromEuler( new THREE.Euler( - Math.PI / 2, 0, 0 ) ) );
		child.scale.setScalar( 20 / fit.scale );

	}

}

function depthAt( keys, time ) {

	if ( typeof keys === 'number' ) return keys;
	if ( time <= keys[ 0 ][ 0 ] ) return keys[ 0 ][ 1 ];
	for ( let i = 1; i < keys.length; i ++ ) {

		if ( time <= keys[ i ][ 0 ] ) {

			const [ t0, d0 ] = keys[ i - 1 ], [ t1, d1 ] = keys[ i ];
			return THREE.MathUtils.lerp( d0, d1, ( time - t0 ) / ( t1 - t0 ) );

		}

	}
	return keys[ keys.length - 1 ][ 1 ];

}

function projectionFrame( data, index ) {

	const frame = data.camera.frames[ index ];
	const result = { ...frame, K: frame.K.map( row => row.slice() ) };
	if ( data.fovPolicy === 'constant' ) {

		const ratio = Math.tan( THREE.MathUtils.degToRad( frame.fov_y_deg ) / 2 ) / Math.tan( THREE.MathUtils.degToRad( data.constantFov ) / 2 );
		result.K[ 0 ][ 0 ] *= ratio;
		result.K[ 1 ][ 1 ] *= ratio;
		result.fov_y_deg = data.constantFov;

	}
	return result;

}

function updateShot( root, time ) {

	const runtime = runtimes.get( root );
	if ( ! runtime ) return;
	const data = root.userData.sibyl, { info } = data;
	const index = Math.max( 0, Math.min( info.frameCount - 1, Math.floor( time * info.fps + 1e-7 ) ) );
	runtime.index = index;
	const frame = projectionFrame( data, index ), k = frame.K;
	applySibylProjection( runtime.camera, frame, info.width, info.height );
	for ( const card of runtime.cards ) {

		const meta = card.userData.sibyl;
		const distance = meta.actor ? depthAt( meta.depth, time ) : data.manifest.solve.scene_depth * 2;
		const size = sibylCardFrustum( frame.fov_y_deg, info.width / info.height, distance, { cx: k[ 0 ][ 2 ], cy: k[ 1 ][ 2 ], fx: k[ 0 ][ 0 ], fy: k[ 1 ][ 1 ], width: info.width, height: info.height } );
		card.position.set( size.centerX, size.centerY, - distance );
		card.scale.set( size.width, size.height, 1 );
		if ( meta.actor ) card.visible = !! data.tracks.actors[ meta.actor ].frames.find( item => item.f === index )?.visible;
		const caster = runtime.casters?.get( card );
		if ( caster ) placeShadowCaster( root, runtime, card, caster );

	}

}

// The plate and transparent actor use separate, explicit decoder entry points.
async function videoTexture( bytes, info, actor ) {

	const { FrameSequenceTexture } = await import( './sibylVideo.js' );
	const options = { fps: info.fps, frameCount: info.frameCount, maxCacheFrames: 12 };
	if ( actor && typeof FrameSequenceTexture.fromWebMAlpha !== 'function' ) throw new Error( 'Sibyl transparent actor import requires FrameSequenceTexture.fromWebMAlpha (dual color/alpha decoding), which is not available. No green-screen fallback is permitted.' );
	const texture = await ( actor ? FrameSequenceTexture.fromWebMAlpha( bytes, options ) : FrameSequenceTexture.fromMP4( bytes, options ) );
	try {

		const width = texture.width ?? texture.image?.width, height = texture.height ?? texture.image?.height;
		if ( width !== info.width || height !== info.height || texture.totalFrames !== info.frameCount ) throw new Error( 'Sibyl media dimensions/frame count do not match manifest.source.' );
		texture.colorSpace = THREE.SRGBColorSpace;
		await texture.setTime( 0 );
		return texture;

	} catch ( error ) { texture.dispose(); throw error; }

}

// A card's userData.sibyl can carry two optional adjustments, stored as data so they survive the material being rebuilt on restore:
// `grade` (any THREE.Color input) multiplies the footage, a flat relight toward a new set's key light; `alphaCut` (0..1) drops the
// matte's faintest edge pixels, which carry the original background's colour as a light fringe.
function cardMaterial( texture, actor, { grade, alphaCut } = {} ) {

	const material = new THREE.MeshBasicMaterial( { map: texture, transparent: actor, depthWrite: ! actor, toneMapped: false, side: THREE.DoubleSide } );
	if ( grade !== undefined ) material.color.set( grade );
	if ( alphaCut > 0 ) material.alphaTest = alphaCut;
	return material;

}

// An asset published as HLS (ref.stream, see sibylStream.js) is the shared source and decodes the same in any browser. The local
// original is only a fallback when the stream cannot be fetched or verified, and that is logged, not silent.
async function streamTexture( stream, info ) {

	const [ { loadSibylStream }, { FrameSequenceTexture } ] = await Promise.all( [ import( './sibylStream.js' ), import( './sibylVideo.js' ) ] );
	const { video, layout } = await loadSibylStream( stream );
	const texture = layout
		? await FrameSequenceTexture.fromStackedAlpha( video, { layout, fps: info.fps, frameCount: info.frameCount, maxCacheFrames: 12 } )
		: new FrameSequenceTexture( video, info.fps, { cacheSize: 12 } );
	try {

		// A stream may be a downscaled copy of the source (lighter to decode); it must keep the source's aspect ratio and frame count.
		const width = texture.width ?? texture.image?.width, height = texture.height ?? texture.image?.height;
		if ( Math.abs( width / height - info.width / info.height ) > 0.002 || texture.totalFrames !== info.frameCount ) throw new Error( 'Sibyl stream aspect ratio/frame count do not match manifest.source.' );
		texture.colorSpace = THREE.SRGBColorSpace;
		if ( ! layout ) await texture.setTime( 0 );
		return texture;

	} catch ( error ) { texture.dispose(); throw error; }

}

async function mediaTexture( ref, info, actor ) {

	if ( ref?.stream ) {

		try { return await streamTexture( ref.stream, info ); } catch ( streamError ) {

			let bytes;
			try { bytes = await loadSibylMedia( ref ); } catch ( e ) { throw streamError; }
			console.warn( `Sibyl: HLS stream for "${ ref.name }" failed (${ streamError.message }); using the local original instead.` );
			return videoTexture( bytes, info, actor );

		}

	}
	return videoTexture( await loadSibylMedia( ref ), info, actor );

}

// The actor card faces the camera, so its own shadow would be the full rectangle seen at whatever angle the sun happens to
// have. Each actor gets an invisible caster instead: a card of the same size and position that stands upright and faces the
// sun, so its shadow is the video's silhouette. The shadow pass reads the material's own map and alphaTest (WebGPU ignores
// customDepthMaterial), so the caster carries the live video texture and writes no colour or depth. Casters are runtime-only:
// root.toJSON detaches them and restoreSibylShot rebuilds them.
function createShadowCaster( card, texture ) {

	const caster = new THREE.Mesh( new THREE.PlaneGeometry( 1, 1 ), new THREE.MeshBasicMaterial( { map: texture, alphaTest: 0.5, colorWrite: false, depthWrite: false, side: THREE.DoubleSide } ) );
	caster.name = `${ card.name }_shadow`;
	caster.castShadow = true;
	caster.frustumCulled = false;
	caster.raycast = () => {};
	caster.userData.sibylShadowCaster = true;
	return caster;

}

const shadowScratch = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), m: new THREE.Matrix4(), forward: new THREE.Vector3( 0, 0, 1 ) };

function placeShadowCaster( root, runtime, card, caster ) {

	const t = shadowScratch;
	let sun = runtime.sun;
	if ( ! sun || ! sun.parent ) {

		sun = null;
		root.parent?.traverse( node => { if ( ! sun && node.isDirectionalLight && node.castShadow ) sun = node; } );
		runtime.sun = sun;

	}
	caster.visible = !! sun && card.visible;
	if ( ! sun ) return;
	card.parent.updateWorldMatrix( true, false );
	card.updateMatrix();
	card.matrixWorld.multiplyMatrices( card.parent.matrixWorld, card.matrix );
	card.matrixWorld.decompose( t.p, t.q, t.s );
	sun.updateWorldMatrix( true, false );
	sun.target.updateWorldMatrix( true, false );
	t.a.setFromMatrixPosition( sun.matrixWorld ).sub( t.b.setFromMatrixPosition( sun.target.matrixWorld ) );
	t.a.y = 0;
	if ( t.a.lengthSq() < 1e-8 ) t.a.set( 0, 0, 1 );
	t.q.setFromUnitVectors( t.forward, t.a.normalize() );
	t.s.x = Math.abs( t.s.x ); t.s.y = Math.abs( t.s.y ); t.s.z = 1;
	root.updateWorldMatrix( true, false );
	t.m.copy( root.matrixWorld ).invert().multiply( new THREE.Matrix4().compose( t.p, t.q, t.s ) );
	t.m.decompose( caster.position, caster.quaternion, caster.scale );

}

export async function restoreSibylShot( root ) {

	if ( runtimes.has( root ) ) return;
	const data = root.userData.sibyl;
	const camera = root.getObjectByName( data.cameraName );
	if ( ! camera?.isPerspectiveCamera ) throw new Error( 'Sibyl saved shot camera is missing.' );
	const textures = [], cards = [], casters = new Map();
	try {

		for ( const child of camera.children ) {

			const meta = child.userData.sibyl;
			if ( ! meta?.asset ) continue;
			const texture = await mediaTexture( data.assets[ meta.asset ], data.info, !! meta.actor );
			textures.push( texture );
			child.material = cardMaterial( texture, !! meta.actor, meta );
			if ( meta.actor ) casters.set( child, createShadowCaster( child, texture ) );
			cards.push( child );

		}
		const runtime = { camera, textures, cards, casters, index: 0, world: JSON.stringify( data.world ) };
		runtimes.set( root, runtime );
		for ( const caster of casters.values() ) root.add( caster );
		applyWorld( root, false );
		updateShot( root, 0 );
		// Neither source video nor canvas snapshots may enter scene/history JSON.
		root.toJSON = function ( meta ) {

			const maps = cards.map( card => [ card.material, card.material.map ] );
			for ( const [ material ] of maps ) material.map = null;
			for ( const caster of casters.values() ) this.remove( caster );
			try { return THREE.Object3D.prototype.toJSON.call( this, meta ); }
			finally {

				for ( const [ material, map ] of maps ) material.map = map;
				for ( const caster of casters.values() ) this.add( caster );

			}

		};

	} catch ( error ) {

		textures.forEach( texture => texture.dispose() );
		runtimes.delete( root );
		throw error;

	}

}

export async function restoreSibylScene( scene, onReady ) {

	const roots = [];
	scene.traverse( node => { if ( node.userData.sibyl?.manifest ) roots.push( node ); } );
	const results = await Promise.allSettled( roots.map( root => restoreSibylShot( root ) ) );
	const failure = results.find( result => result.status === 'rejected' );
	if ( failure ) { disposeSibylScene( scene ); throw failure.reason; }
	for ( const root of roots ) runtimes.get( root ).onReady = onReady;

}

function selectTime( runtime, time ) {

	if ( runtime.time !== time ) {

		runtime.time = time;
		runtime.ready = Promise.all( runtime.textures.map( texture => texture.setTime( time ) ) );

	}
	return runtime.ready;

}

export function applySibylFrameState( scene, time ) {

	scene.traverse( root => {

		const runtime = runtimes.get( root );
		if ( ! runtime ) return;
		updateShot( root, time );
		runtime.previewTime = time;
		if ( runtime.previewQueued ) return;
		runtime.previewQueued = true;
		// Coalesce synchronous timeline warm-up/scrub samples before decoding.
		queueMicrotask( () => {

			runtime.previewQueued = false;
			if ( runtime.disposed ) return;
			selectTime( runtime, runtime.previewTime ).then( () => {

				if ( ! runtime.disposed && runtime.onReady ) runtime.onReady();

			} ).catch( error => {

				if ( runtime.disposed ) return;
				if ( runtime.lastError !== error.message ) console.error( 'Sibyl preview decode failed:', error );
				runtime.lastError = error.message;

			} );

		} );

	} );

}

export async function prepareSibylFrame( scene, time ) {

	const tasks = [];
	scene.traverse( root => {

		const runtime = runtimes.get( root );
		if ( ! runtime ) {

			if ( root.userData.sibyl?.manifest ) throw new Error( `Sibyl shot "${ root.name }" is not ready: restore/reimport its local media before rendering.` );
			return;

		}
		updateShot( root, time );
		tasks.push( selectTime( runtime, time ) );

	} );
	await Promise.all( tasks );
	return tasks.length > 0;

}

export function disposeSibylScene( scene ) {

	scene.traverse( root => {

		const runtime = runtimes.get( root );
		if ( ! runtime ) return;
		runtime.disposed = true;
		runtime.textures.forEach( texture => texture.dispose() );
		for ( const caster of runtime.casters?.values() ?? [] ) { caster.removeFromParent(); caster.geometry.dispose(); caster.material.dispose(); }
		runtimes.delete( root );

	} );

}

export function refreshSibylObject( object ) {

	let root = object;
	while ( root && ! root.userData.sibyl?.manifest ) root = root.parent;
	if ( root && runtimes.has( root ) ) {

		const runtime = runtimes.get( root ), world = JSON.stringify( root.userData.sibyl.world );
		if ( runtime.world !== world ) {

			applyWorld( root );
			runtime.world = world;

		}
		if ( object === root || object.isCamera || object.userData.sibyl?.actor ) updateShot( root, runtime.previewTime ?? runtime.time ?? 0 );

	}

}

/**
 * Publishes a shot's media as HLS in the Git tab's repository under renders/ and pins it (sibylPublish.js). `shot` is the group, or its name with or without "shot_".
 * Reports through the editor's import log and a progress banner; resolves { published, skipped? }.
 */
export async function publishSibyl( editor, shot ) {

	const root = typeof shot === 'string' ? editor.scene.getObjectByName( shot.startsWith( 'shot_' ) ? shot : `shot_${ shot }` ) : shot;
	if ( ! root?.userData?.sibyl?.manifest ) throw new Error( 'publishSibyl needs a Sibyl shot group, or the name of one.' );
	const log = message => editor.importLog ? editor.importLog( message ) : console.log( message );
	if ( typeof document === 'undefined' || typeof localStorage === 'undefined' ) return { published: [], skipped: 'publishing runs in the browser' };
	const { publishSibylShot } = await import( './sibylPublish.js' );
	let banner = null;
	try {

		const result = await publishSibylShot( editor, root, {
			log,
			onProgress: ( fraction, label ) => {

				if ( typeof document === 'undefined' ) return;
				banner ??= import( '../mesh/GeometryOptimizer.js' ).then( module => module.createProgressBanner( 'Publishing Sibyl media\u2026' ) );
				banner.then( bar => bar.update( fraction, 1, `Publishing Sibyl media \u2014 ${ label }` ) );

			}
		} );
		if ( result.skipped ) log( `Sibyl: the media stays local to this browser (${ result.skipped }).` );
		return result;

	} finally { if ( banner ) ( await banner ).remove(); }

}

// The transparent actors are VP9 WebM; some browsers (the editor embedded in VS Code, for one) cannot decode VP9 at all. Say so before anything is stored, not as a
// decoder error on the first frame. Skipped where WebCodecs is absent (the checks then run in the texture, as before).
async function assertActorDecoder( info ) {

	if ( ! info.actors.length || typeof globalThis.VideoDecoder?.isConfigSupported !== 'function' ) return;
	let supported = false;
	try { supported = ( await VideoDecoder.isConfigSupported( { codec: 'vp09.00.10.08', codedWidth: info.width, codedHeight: info.height } ) ).supported; } catch ( e ) { /* unsupported */ }
	if ( ! supported ) throw new Error( 'This browser cannot decode VP9, which the transparent actors in a Sibyl package use (the browser built into VS Code cannot). Open Strata in Google Chrome and import the package there; nothing was imported.' );

}

// Only the actor and object layers are imported by default. `plate: true` adds the full-frame video backdrop (the wall) and `ground: true` the floor
// plane, for aligning a take against its own footage.
export async function importSibyl( editor, input, { name = 'import', scale = 'auto', upAlign = true, publish = true, plate = false, ground = false } = {} ) {

	const { assets, ...data } = parseSibylFiles( await readSibylFiles( input ), { plate } );
	await assertActorDecoder( data.info );
	name = String( name ).replace( /[^a-zA-Z0-9_]/g, '_' );
	if ( ! name ) throw new Error( 'Sibyl shot name is empty.' );
	if ( editor.scene.getObjectByName( `shot_${ name }` ) || editor.scene.getObjectByName( `sibyl_${ name }_cam` ) ) throw new Error( `Sibyl shot "${ name }" already exists.` );
	const built = buildSibylCameraFrames( data.camera.frames, data.info );
	const root = new THREE.Group();
	root.name = `shot_${ name }`;
	data.cameraName = `sibyl_${ name }_cam`;
	data.fovPolicy = built.fovPolicy;
	data.constantFov = built.constantFov;
	data.plateInRender = false;
	data.world = { up: upAlign === false ? false : 'auto', floor: 'feet', actorHeight: 1.75, scale };
	root.userData.sibyl = data;
	applyWorld( root );
	data.assets = await storeSibylMedia( assets );
	data.mediaPolicy = 'local_only';
	const camera = new THREE.PerspectiveCamera( built.frames[ 0 ].fov, data.info.width / data.info.height, 0.001, 10000 );
	camera.name = data.cameraName;
	camera.userData.sibyl = { locked: true, frames: built.frames, intrinsics: data.camera.frames, fps: data.info.fps };
	camera.position.fromArray( built.frames[ 0 ].position );
	camera.quaternion.fromArray( built.frames[ 0 ].quaternion );
	root.add( camera );
	const origin = new THREE.AxesHelper( 0.2 );
	origin.name = `sibyl_${ name }_origin`;
	origin.visible = false;
	root.add( origin );
	if ( ground ) {

		const floor = new THREE.Mesh( new THREE.PlaneGeometry( 1, 1 ), new THREE.MeshStandardMaterial( { color: 0x777777, roughness: 1, side: THREE.DoubleSide } ) );
		floor.name = `sibyl_${ name }_ground`;
		floor.userData.sibyl = { role: 'ground' };
		floor.receiveShadow = true;
		root.add( floor );

	}
	const ambient = new THREE.HemisphereLight( 0xffffff, 0x444444, 1.5 );
	ambient.name = `sibyl_${ name }_ambient`;
	root.add( ambient );
	const key = new THREE.DirectionalLight( 0xffffff, 2 );
	key.name = `sibyl_${ name }_key`;
	key.position.set( 3, 5, 2 );
	root.add( key );
	for ( const [ index, actor ] of ( plate ? [ null, ...data.info.actors ] : data.info.actors ).entries() ) {

		const card = new THREE.Mesh( new THREE.PlaneGeometry( 1, 1 ), new THREE.MeshBasicMaterial() );
		card.name = actor ? `sibyl_${ name }_${ actor }` : `sibyl_${ name }_plate`;
		card.userData.sibyl = { role: actor ? 'actor' : 'plate', asset: actor ? `actors/${ actor }.webm` : 'plate.mp4', actor, depth: data.manifest.solve.scene_depth };
		card.renderOrder = index;
		camera.add( card );

	}
	applyWorld( root );
	await restoreSibylShot( root );
	if ( editor.scene.getObjectByName( root.name ) || editor.scene.getObjectByName( camera.name ) ) {

		disposeSibylScene( root );
		throw new Error( `Sibyl shot "${ name }" was imported while its media was loading.` );

	}
	runtimes.get( root ).onReady = () => { editor.needsContentRender = true; };
	const model = clone( editor.timeline.toJSON() );
	const events = data.info.frameCount > 1 ? buildSibylCameraEvents( built.frames, data.info.fps, built.fovPolicy ).map( event => ( { ...event, args: { props: { to: event.args.to }, easing: event.args.easing } } ) ) : [];
	// A terminal hold includes the last source frame's full display interval.
	events.push( { at: ( data.info.frameCount - 1 ) / data.info.fps, dur: 1 / data.info.fps, op: 'animate', args: { props: { to: { position: built.frames.at( - 1 ).position } }, easing: 'linear' } } );
	model.tracks.push( { target: camera.uuid, events } );
	const settings = { ...clone( editor.scene.userData ), renderShots: [ { id: `sibyl-${ root.uuid }`, at: 0, camera: camera.uuid, transition: 'cut', transitionDur: 0 } ], sibylRender: { fps: data.info.fps, width: data.info.width, height: data.info.height } };
	const command = new MultiCmdsCommand( editor, [
		new AddObjectCommand( editor, root ),
		new SetValueCommand( editor, editor.scene, 'userData', settings ),
		new SetTimelineCommand( editor, model )
	] );
	command.name = `Import Sibyl: ${ name }`;
	editor.execute( command );
	// The video goes to HLS in the background, so the shot is usable at once; it is pinned when the upload is done.
	if ( publish ) publishSibyl( editor, root ).catch( error => { console.error( error ); const message = `Sibyl: publishing the media as HLS failed: ${ error.message }`; if ( editor.importLog ) editor.importLog( message ); } );
	return root;

}

export function installSibylShellTwins() {

	if ( ChainableSet.prototype.sibylFov ) return;
	ChainableSet.prototype.sibylPlate = function ( visible ) {

		if ( typeof visible !== 'boolean' ) throw new Error( 'sibylPlate requires true or false.' );
		return editTwin( this, 'Sibyl render plate', node => {

			if ( ! node.userData.sibyl?.manifest ) throw new Error( 'sibylPlate requires a Sibyl shot group.' );
			return { object: node, change: data => { data.sibyl.plateInRender = visible; } };

		} );

	};
	ChainableSet.prototype.sibylStream = function ( asset, stream ) {

		return editTwin( this, 'Sibyl stream', node => {

			if ( ! node.userData.sibyl?.manifest ) throw new Error( 'sibylStream requires a Sibyl shot group.' );
			if ( ! node.userData.sibyl.assets?.[ asset ] ) throw new Error( `Sibyl shot has no asset "${ asset }".` );
			return { object: node, change: data => {

				if ( stream === null ) delete data.sibyl.assets[ asset ].stream;
				else data.sibyl.assets[ asset ].stream = validateSibylStream( resolveSibylStream( clone( stream ), defaultSceneRepo() ) );

			} };

		} );

	};
	ChainableSet.prototype.sibylFov = function ( policy ) {

		if ( ! [ 'constant', 'per-frame' ].includes( policy ) ) throw new Error( 'sibylFov requires constant or per-frame.' );
		return editTwin( this, 'Sibyl FOV', node => {

			if ( ! node.isCamera || ! node.userData.sibyl?.locked ) throw new Error( 'sibylFov requires a Sibyl camera.' );
			return { object: node.parent, change: data => { data.sibyl.fovPolicy = policy; } };

		} );

	};
	ChainableSet.prototype.sibylDepth = function ( depth ) {

		if ( typeof depth === 'number' ) positive( depth, 'Sibyl depth' );
		else if ( ! Array.isArray( depth ) || ! depth.length || depth.some( ( key, i ) => ! Array.isArray( key ) || key.length !== 2 || ! Number.isFinite( key[ 0 ] ) || key[ 0 ] < 0 || ! Number.isFinite( key[ 1 ] ) || key[ 1 ] <= 0 || ( i > 0 && key[ 0 ] <= depth[ i - 1 ][ 0 ] ) ) ) throw new Error( 'sibylDepth requires positive depth or sorted [time, depth] keys.' );
		return editTwin( this, 'Sibyl depth', node => {

			if ( ! node.userData.sibyl?.actor ) throw new Error( 'sibylDepth requires a Sibyl actor card.' );
			return { object: node, change: data => { data.sibyl.depth = clone( depth ); } };

		} );

	};
	ChainableSet.prototype.sibylWorld = function ( options = {} ) {

		if ( options.up !== undefined && options.up !== 'auto' && options.up !== false ) throw new Error( 'sibylWorld up must be auto or false.' );
		if ( options.actorHeight !== undefined ) positive( options.actorHeight, 'Actor height' );
		return editTwin( this, 'Sibyl world', node => {

			if ( ! node.userData.sibyl?.manifest ) throw new Error( 'sibylWorld requires a Sibyl shot group.' );
			return { object: node, change: data => {

				data.sibyl.world = { ...data.sibyl.world, ...options };
				if ( options.actorHeight !== undefined ) data.sibyl.world.scale = 'auto';
				sibylWorldTransform( data.sibyl, data.sibyl.world );

			} };

		} );

	};

}

export function withSibylRenderState( scene, draw, camera ) {

	const hidden = [];
	scene.traverse( root => {

		const runtime = runtimes.get( root );
		if ( ! runtime ) return;
		for ( const card of runtime.cards ) {

			const otherShot = camera && runtime.camera !== camera;
			if ( ! otherShot && ( card.userData.sibyl.role !== 'plate' || root.userData.sibyl.plateInRender ) ) continue;
			hidden.push( [ card, card.visible ] );
			card.visible = false;

		}

	} );
	try { return draw(); }
	finally { for ( const [ card, visible ] of hidden ) card.visible = visible; }

}

export function withSibylProjectionState( scene, serialize ) {

	const projections = [];
	scene.traverse( root => {

		const camera = runtimes.get( root )?.camera;
		if ( camera ) projections.push( [ camera, camera.projectionMatrix.clone(), camera.projectionMatrixInverse.clone() ] );

	} );
	try { return serialize(); }
	finally {

		for ( const [ camera, projection, inverse ] of projections ) {

			camera.projectionMatrix.copy( projection );
			camera.projectionMatrixInverse.copy( inverse );

		}

	}

}

function editTwin( chain, name, resolve ) {

	const commands = chain.nodes.map( node => {

		const { object, change } = resolve( node );
		const data = clone( object.userData );
		change( data );
		return new SetValueCommand( chain.editor, object, 'userData', data );

	} );
	if ( ! commands.length ) throw new Error( `${ name }: no objects matched.` );
	const command = new MultiCmdsCommand( chain.editor, commands );
	command.name = name;
	chain.editor.execute( command );
	return chain;

}
