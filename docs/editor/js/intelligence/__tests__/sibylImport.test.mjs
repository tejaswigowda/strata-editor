import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

const threeURL = new URL( '../../../../build/three.module.js', import.meta.url ).href;
registerHooks( {
	resolve( specifier, context, next ) {

		if ( specifier === 'three' ) return next( threeURL, context );
		if ( specifier.startsWith( 'three/addons/' ) ) return next( new URL( '../../../../examples/jsm/' + specifier.slice( 13 ), import.meta.url ).href, context );
		return next( specifier, context );

	},
	load( url, context, next ) {

		if ( url.endsWith( '/intelligence/sibylVideo.js' ) ) return { format: 'module', shortCircuit: true, source: `
			import { Texture } from ${ JSON.stringify( threeURL ) };
			export class FrameSequenceTexture extends Texture {
				static fromMP4(bytes, options) {
					if (options.fps !== 25 || options.frameCount !== 12) throw new Error('Wrong decoder contract');
					const texture=new FrameSequenceTexture();
					texture.image={width:100,height:100};texture.totalFrames=12;
					return texture;
				}
				static fromWebMAlpha(bytes, options) {
					if (globalThis.sibylTestAlphaUnsupported) throw new Error('test VP9 alpha unsupported');
					return this.fromMP4(bytes, options);
				}
				async setTime(t) {
					if (globalThis.sibylTestDecodeFailure) throw new Error('test decode failure');
					this.selectedTime = t;
				}
			}` };
		return next( url, context );

	}
} );
const THREE = await import( threeURL );
globalThis.window = { THREE };
const { strToU8, zipSync } = await import( '../../../../examples/jsm/libs/fflate.module.js' );
const sibyl = await import( '../sibylImport.js' );
const { TimelineModel } = await import( '../timeline.js' );
const { holdTimelineAt } = await import( '../timelineController.js' );
const { makeQuery } = await import( '../opPrimitive.js' );

// Only IndexedDB's request/transaction boundary is mocked; scene construction,
// command execution, timeline compilation/sampling and JSON roundtrip are real.
const blobs = new Map();
let failStorage = false;
const db = {
	close() {},
	createObjectStore() {},
	transaction() {

		if ( failStorage ) throw new Error( 'test storage unavailable' );
		const transaction = {
			objectStore: () => ( {
				put: ( blob, hash ) => blobs.set( hash, blob ),
				get: hash => {

					const request = {};
					queueMicrotask( () => { request.result = blobs.get( hash ); request.onsuccess?.(); } );
					return request;

				}
			} )
		};
		setTimeout( () => transaction.oncomplete?.(), 0 );
		return transaction;

	}
};
globalThis.indexedDB = {
	open() {

		const request = { result: db };
		queueMicrotask( () => request.onsuccess() );
		return request;

	}
};

function packageFiles() {

	const manifest = { schema: 'manteia.sibyl.layers/1', source: { width: 100, height: 100, fps: 25, frame_count: 12 }, actors: [ 'actor_01' ], solve: { scene_depth: 2 } };
	const frames = Array.from( { length: 12 }, ( _, f ) => ( {
		f, K: [ [ 100 + f * 5, 0, 40 ], [ 0, 100 + f * 5, 45 ], [ 0, 0, 1 ] ], fov_y_deg: 53 - f,
		c2w_gl: [ [ 1, 0, 0, f / 10 ], [ 0, Math.cos( 0.1 ), - Math.sin( 0.1 ), 0 ], [ 0, Math.sin( 0.1 ), Math.cos( 0.1 ), 0 ], [ 0, 0, 0, 1 ] ]
	} ) );
	const tracks = { actors: { actor_01: { frames: frames.map( ( { f } ) => ( { f, visible: f !== 3, bbox_px: [ 20, 10, 70, 90 ] } ) ) } } };
	return {
		'shot/manifest.json': strToU8( JSON.stringify( manifest ) ),
		'shot/camera.json': strToU8( JSON.stringify( { frames } ) ),
		'shot/tracks.json': strToU8( JSON.stringify( tracks ) ),
		'shot/plate.mp4': new Uint8Array( [ 1, 2, 3 ] ),
		'shot/actors/actor_01.webm': new Uint8Array( [ 4, 5, 6 ] )
	};

}

function editorStub() {

	const callbacks = new Map();
	const signals = new Proxy( {}, {
		get( target, key ) {

			return target[ key ] ||= { active: true, dispatch( ...args ) { for ( const fn of callbacks.get( key ) || [] ) fn( ...args ); }, add( fn ) { callbacks.set( key, [ ...callbacks.get( key ) || [], fn ] ); } };

		}
	} );
	const scene = new THREE.Scene();
	const editor = {
		scene, signals, cameras: {}, camera: new THREE.PerspectiveCamera(), timeline: new TimelineModel(), mixer: new THREE.AnimationMixer( scene ),
		strings: { getKey: key => key }, commands: [],
		execute( command ) { command.execute(); this.commands.push( command ); },
		addObject( object ) { scene.add( object ); object.traverse( node => { if ( node.isCamera ) this.cameras[ node.uuid ] = node; } ); },
		removeObject( object ) { scene.remove( object ); object.traverse( node => { if ( node.isCamera ) delete this.cameras[ node.uuid ]; } ); },
		select() {}, deselect() {}, objectByUuid: uuid => scene.getObjectByProperty( 'uuid', uuid )
	};
	signals.objectChanged.add( sibyl.refreshSibylObject );
	return editor;

}

test( 'zip/folder validation and unscaled floor correction reject unsupported inputs', async () => {

	const files = packageFiles();
	const fromZip = await sibyl.readSibylFiles( zipSync( files ) );
	const folder = Object.entries( files ).map( ( [ name, bytes ] ) => ( { name: name.split( '/' ).at( - 1 ), webkitRelativePath: name, arrayBuffer: async () => bytes.buffer } ) );
	assert.deepEqual( await sibyl.readSibylFiles( folder ), fromZip );
	const data = sibyl.parseSibylFiles( files );
	assert.equal( data.info.fps, 25 );
	const fit = sibyl.sibylWorldTransform( data, { up: false, scale: 3, floor: - 2 } );
	assert.equal( fit.y, 6 );
	assert.deepEqual( fit.quaternion, [ 0, 0, 0, 1 ] );
	delete files[ 'shot/actors/actor_01.webm' ];
	files[ 'shot/actors/actor_01_green.mp4' ] = new Uint8Array( [ 4, 5, 6 ] );
	assert.throws( () => sibyl.parseSibylFiles( files ), /missing actors\/actor_01.webm/ );
	files[ 'shot/manifest.json' ] = strToU8( '{"schema":"manteia.sibyl.layers/2"}' );
	assert.throws( () => sibyl.parseSibylFiles( files ), /Unsupported.*major/ );

} );

test( 'import is one undo step; exact intrinsics/cards, twins, and local-only reload survive JSON', async () => {

	sibyl.installSibylShellTwins();
	const editor = editorStub();
	const root = await sibyl.importSibyl( editor, zipSync( packageFiles() ), { name: 'take', scale: 2, upAlign: false, plate: true, ground: true } );
	const camera = root.getObjectByName( 'sibyl_take_cam' );
	const actor = root.getObjectByName( 'sibyl_take_actor_01' );
	const plate = root.getObjectByName( 'sibyl_take_plate' );
	assert.equal( editor.commands.length, 1 );
	assert.equal( camera.parent, root );
	assert.equal( actor.parent, camera );
	assert.equal( actor.material.transparent, true );
	assert.equal( actor.userData.sibyl.asset, 'actors/actor_01.webm' );
	assert.equal( camera.userData.sibyl.locked, true );
	assert.equal( camera.userData.sibyl.frames.length, 12 );
	const ground = root.getObjectByName( 'sibyl_take_ground' );
	ground.position.x = 7;
	sibyl.refreshSibylObject( ground );
	assert.equal( ground.position.x, 7, 'starter environment objects remain editable' );
	assert.ok( Math.abs( editor.timeline.duration - 12 / 25 ) < 1e-8 );
	assert.equal( editor.scene.userData.renderShots[ 0 ].camera, camera.uuid );
	holdTimelineAt( editor, 3 / 25 );
	assert.equal( actor.visible, false );
	assert.ok( Math.abs( camera.position.x - 0.3 ) < 1e-6 );
	assert.ok( Math.abs( camera.projectionMatrix.elements[ 0 ] - 2 * 115 / 100 ) < 1e-10 );
	assert.ok( Math.abs( camera.projectionMatrix.elements[ 8 ] - 0.2 ) < 1e-10 );
	assert.ok( Math.abs( actor.scale.x - 100 * 2 / 115 ) < 1e-10 );
	const projection = camera.projectionMatrix.clone();
	sibyl.withSibylProjectionState( editor.scene, () => camera.updateProjectionMatrix() );
	assert.deepEqual( camera.projectionMatrix.elements, projection.elements, 'saving/rest-state refresh must retain exact intrinsics' );
	await sibyl.prepareSibylFrame( editor.scene, 3 / 25 );
	assert.equal( actor.material.map.selectedTime, 3 / 25 );
	assert.equal( plate.visible, true );
	sibyl.withSibylRenderState( editor.scene, () => assert.equal( plate.visible, false ) );
	assert.equal( plate.visible, true );
	const query = makeQuery( editor );
	query( '#shot_take' ).sibylPlate( true );
	sibyl.withSibylRenderState( editor.scene, () => assert.equal( plate.visible, true ) );
	query( '#sibyl_take_actor_01' ).sibylDepth( [ [ 0, 1 ], [ 1, 3 ] ] );
	query( '#shot_take' ).sibylWorld( { up: false, floor: - 2 } );
	assert.equal( root.position.y, 4 );
	query( '#sibyl_take_cam' ).sibylFov( 'constant' );
	sibyl.applySibylFrameState( editor.scene, 0.24 );
	assert.equal( camera.fov, root.userData.sibyl.constantFov );
	ground.position.x = 9;
	editor.scene.updateMatrixWorld( true );
	const serialized = editor.scene.toJSON();
	assert.equal( serialized.images, undefined, 'no video canvas snapshots in scene JSON' );
	assert.equal( serialized.textures, undefined );
	assert.match( root.userData.sibyl.assets[ 'plate.mp4' ].sha256, /^[a-f0-9]{64}$/ );
	assert.equal( root.userData.sibyl.assets[ 'actors/actor_01.webm' ].mime, 'video/webm' );
	assert.equal( JSON.stringify( serialized ).includes( '_green.mp4' ), false );
	assert.equal( typeof root.userData.sibyl.assets[ 'plate.mp4' ], 'object' );
	const reloaded = new THREE.ObjectLoader().parse( JSON.parse( JSON.stringify( serialized ) ) );
	await sibyl.restoreSibylScene( reloaded );
	assert.equal( reloaded.getObjectByName( ground.name ).position.x, 9 );
	await sibyl.prepareSibylFrame( reloaded, 0.2 );
	assert.equal( reloaded.getObjectByName( actor.name ).material.map.selectedTime, 0.2 );
	editor.commands[ 0 ].undo();
	assert.equal( editor.scene.children.length, 0 );
	assert.equal( editor.timeline.tracks.length, 0 );
	editor.commands[ 0 ].execute();
	assert.equal( editor.scene.children[ 0 ], root );
	await sibyl.prepareSibylFrame( editor.scene, 0 );
	await new Promise( resolve => setImmediate( resolve ) );
	globalThis.sibylTestDecodeFailure = true;
	await assert.rejects( sibyl.prepareSibylFrame( editor.scene, 0.32 ), /test decode failure/ );
	globalThis.sibylTestDecodeFailure = false;
	sibyl.disposeSibylScene( reloaded );
	sibyl.disposeSibylScene( editor.scene );

} );

test( 'by default only the actor layers are imported: no plate (wall), no ground (floor), and no plate media stored', async () => {

	const editor = editorStub();
	const files = packageFiles();
	delete files[ 'shot/plate.mp4' ];
	const root = await sibyl.importSibyl( editor, zipSync( files ), { name: 'cast' } );
	assert.deepEqual( root.getObjectByName( 'sibyl_cast_cam' ).children.map( card => card.name ), [ 'sibyl_cast_actor_01' ] );
	assert.equal( root.getObjectByName( 'sibyl_cast_plate' ), undefined );
	assert.equal( root.getObjectByName( 'sibyl_cast_ground' ), undefined );
	assert.deepEqual( Object.keys( root.userData.sibyl.assets ), [ 'actors/actor_01.webm' ] );
	await assert.rejects( sibyl.importSibyl( editor, zipSync( files ), { name: 'again', plate: true } ), /missing plate\.mp4/ );
	sibyl.disposeSibylScene( editor.scene );

} );

test( 'unavailable storage and missing local blobs fail explicitly without adding a shot', async () => {

	const editor = editorStub();
	failStorage = true;
	await assert.rejects( sibyl.importSibyl( editor, zipSync( packageFiles() ) ), /storage unavailable/ );
	assert.equal( editor.scene.children.length, 0 );
	failStorage = false;
	globalThis.sibylTestAlphaUnsupported = true;
	await assert.rejects( sibyl.importSibyl( editor, zipSync( packageFiles() ) ), /VP9 alpha unsupported/ );
	assert.equal( editor.scene.children.length, 0 );
	assert.equal( editor.commands.length, 0 );
	globalThis.sibylTestAlphaUnsupported = false;
	const refs = await sibyl.storeSibylMedia( { 'plate.mp4': new Uint8Array( [ 7, 8 ] ) } );
	blobs.delete( refs[ 'plate.mp4' ].sha256 );
	await assert.rejects( sibyl.loadSibylMedia( refs[ 'plate.mp4' ] ), /Missing local Sibyl media.*Reimport/ );
	const storage = globalThis.indexedDB;
	delete globalThis.indexedDB;
	await assert.rejects( sibyl.storeSibylMedia( {} ), /requires IndexedDB and SHA-256/ );
	globalThis.indexedDB = storage;

} );
