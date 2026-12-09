import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from '../../../../build/three.module.js';
import {
	applySibylProjection,
	buildSibylCameraEvents,
	buildSibylCameraFrames,
	chooseSibylFovPolicy,
	estimateSibylFloor,
	estimateSibylScale,
	estimateSibylUp,
	sibylCardFrustum,
	validateSibylPackage
} from '../sibylCore.js';

function cameraMatrix( position, euler ) {

	const matrix = new Matrix4().compose( new Vector3( ...position ), new Quaternion().setFromEuler( new Euler( ...euler, 'XYZ' ) ), new Vector3( 1, 1, 1 ) );
	const e = matrix.elements;
	return [
		[ e[ 0 ], e[ 4 ], e[ 8 ], e[ 12 ] ],
		[ e[ 1 ], e[ 5 ], e[ 9 ], e[ 13 ] ],
		[ e[ 2 ], e[ 6 ], e[ 10 ], e[ 14 ] ],
		[ e[ 3 ], e[ 7 ], e[ 11 ], e[ 15 ] ]
	];

}

function frame( index, { position = [ 0, 0, 0 ], euler = [ 0, 0, 0 ], focal = 500, fov = 51.2, cx = 427, cy = 240 } = {} ) {

	return {
		f: index,
		K: [ [ focal, 0, cx ], [ 0, focal, cy ], [ 0, 0, 1 ] ],
		fov_y_deg: fov,
		aspect: 854 / 480,
		c2w_gl: cameraMatrix( position, euler )
	};

}

test( 'validates the package schema and frame counts with clear version errors', () => {

	const manifest = { schema: 'manteia.sibyl.layers/1', source: { width: 854, height: 480, fps: 25, frame_count: 2 }, actors: [ 'actor_01' ] };
	const camera = { frames: [ frame( 0 ), frame( 1 ) ] };
	const tracks = { actors: { actor_01: { frames: [ { f: 0, visible: true, bbox_px: [ 1, 2, 3, 4 ] } ] } } };
	assert.equal( validateSibylPackage( manifest, camera, tracks ).frameCount, 2 );
	assert.throws( () => validateSibylPackage( { ...manifest, schema: 'manteia.sibyl.layers/2' }, camera, tracks ), /Unsupported Sibyl package major version 2/ );
	assert.throws( () => validateSibylPackage( manifest, { frames: [ frame( 0 ) ] }, tracks ), /expected 2/ );
	assert.throws( () => validateSibylPackage( manifest, camera, {
		actors: { actor_01: { frames: [ { f: 2, visible: true, bbox_px: [ 1, 2, 3, 4 ] } ] } }
	} ), /invalid or duplicate frame index/ );

} );

test( 'times the package by its export block, not the variable-rate source', () => {

	const manifest = { schema: 'manteia.sibyl.layers/1', source: { width: 854, height: 480, fps: 30.0199, frame_count: 3 }, export: { fps: 30, frame_count: 2 }, actors: [ 'actor_01' ] };
	const camera = { frames: [ frame( 0 ), frame( 1 ) ] };
	const tracks = { actors: { actor_01: { frames: [ { f: 1, visible: true, bbox_px: [ 1, 2, 3, 4 ] } ] } } };
	const info = validateSibylPackage( manifest, camera, tracks );
	assert.deepEqual( [ info.fps, info.frameCount ], [ 30, 2 ] );
	assert.throws( () => validateSibylPackage( { ...manifest, export: { fps: 30, frame_count: 3 } }, camera, tracks ), /expected 3/ );
	assert.throws( () => validateSibylPackage( { ...manifest, export: { fps: 0, frame_count: 2 } }, camera, tracks ), /invalid export/ );

} );

test( 'builds continuous XYZ camera rotations and exact frame-arrival event times', () => {

	const frames = [ frame( 0, { euler: [ 0, 0, 0 ] } ), frame( 1, { position: [ 1, 2, 3 ], euler: [ Math.PI * 179 / 180, 0, 0 ] } ), frame( 2, { position: [ 2, 3, 4 ], euler: [ Math.PI * 181 / 180, 0, 0 ] } ) ];
	const result = buildSibylCameraFrames( frames, { width: 854, height: 480, fps: 25, fovPolicy: 'per-frame' } );
	assert.ok( Math.abs( result.frames[ 2 ].rotation[ 0 ] - 181 ) < 1e-8 );
	assert.ok( result.frames[ 1 ].quaternion.reduce( ( dot, value, index ) => dot + value * result.frames[ 2 ].quaternion[ index ], 0 ) > 0 );

	const events = buildSibylCameraEvents( result.frames, 25, result.fovPolicy );
	assert.equal( events.length, 2 );
	assert.equal( events[ 0 ].at, 0 );
	assert.equal( events[ 0 ].dur, 1 / 25 );
	assert.equal( events[ 1 ].at + events[ 1 ].dur, 2 / 25 );
	assert.equal( events[ 1 ].args.to.fov, frames[ 2 ].fov_y_deg );

} );

test( 'chooses constant fov only when focal-length spread is below three percent', () => {

	const steady = [ frame( 0, { focal: 500, fov: 50 } ), frame( 1, { focal: 501, fov: 52 } ) ];
	const variable = [ frame( 0, { focal: 400 } ), frame( 1, { focal: 500 } ) ];
	assert.equal( chooseSibylFovPolicy( steady ).policy, 'constant' );
	assert.equal( chooseSibylFovPolicy( steady ).constantFov, 51 );
	assert.equal( chooseSibylFovPolicy( variable ).policy, 'per-frame' );
	assert.equal( chooseSibylFovPolicy( variable, 'constant' ).policy, 'constant' );

} );

test( 'estimates gravity-aligned up and floor from feet, with a low-sample fallback', () => {

	const frames = Array.from( { length: 10 }, ( _, index ) => frame( index, { euler: [ Math.PI / 6, 0, 0 ] } ) );
	const up = estimateSibylUp( frames );
	assert.ok( Math.abs( new Vector3( ...up.up ).length() - 1 ) < 1e-10 );
	assert.ok( new Vector3( ...up.up ).applyQuaternion( new Quaternion( ...up.alignment ) ).distanceTo( new Vector3( 0, 1, 0 ) ) < 1e-10 );

	const actorFrames = frames.map( ( _, index ) => ( { f: index, visible: true, bbox_px: [ 300, 100, 400, 360 ] } ) );
	const floor = estimateSibylFloor( frames, actorFrames, { width: 854, height: 480, depth: 1.6, upAlignment: up.alignment, sceneDepth: 1.6 } );
	assert.equal( floor.sampleCount, 10 );
	assert.equal( floor.fallback, false );
	assert.ok( floor.floorY < 0 );

	const fallback = estimateSibylFloor( frames.slice( 0, 2 ), actorFrames.slice( 0, 2 ), { width: 854, height: 480, depth: 1.6, sceneDepth: 1.6 } );
	assert.deepEqual( fallback, { floorY: - 0.96, sampleCount: 2, fallback: true } );

} );

test( 'fits actor scale and screen-locked card dimensions', () => {

	const actorFrames = Array.from( { length: 12 }, ( _, index ) => ( { f: index, visible: true, bbox_px: [ 100, 100, 200, 300 ] } ) );
	const cameraFrames = Array.from( { length: 12 }, ( _, index ) => frame( index, { fov: 50 } ) );
	const fit = estimateSibylScale( actorFrames, cameraFrames, { width: 854, height: 480, depth: 1.6, actorHeight: 1.75 } );
	assert.ok( fit.scale > 0 );
	assert.equal( fit.sampleCount, 12 );

	const card = sibylCardFrustum( 50, 854 / 480, 1.6, { cx: 400, cy: 250, fx: 503.5, fy: 500.8, width: 854, height: 480 } );
	assert.ok( card.width > card.height );
	assert.notEqual( card.centerX, 0 );
	assert.notEqual( card.centerY, 0 );

} );

test( 'matches the supplied intrinsics at off-center principal points', () => {

	const width = 854, height = 480;
	const intrinsics = { K: [ [ 503.5, 0, 400 ], [ 0, 500.8, 250 ], [ 0, 0, 1 ] ], fov_y_deg: 51.2 };
	const camera = new PerspectiveCamera( intrinsics.fov_y_deg, width / height, 0.1, 100 );
	applySibylProjection( camera, intrinsics, width, height );

	for ( const point of [ new Vector3( 0, 0, -2 ), new Vector3( 0.2, 0.1, -2 ), new Vector3( -0.4, -0.25, -3 ) ] ) {

		const projected = point.clone().project( camera );
		const pixel = [ ( projected.x + 1 ) * width / 2, ( 1 - projected.y ) * height / 2 ];
		const expected = [
			intrinsics.K[ 0 ][ 0 ] * point.x / - point.z + intrinsics.K[ 0 ][ 2 ],
			intrinsics.K[ 1 ][ 2 ] - intrinsics.K[ 1 ][ 1 ] * point.y / - point.z
		];
		assert.ok( Math.abs( pixel[ 0 ] - expected[ 0 ] ) < 0.25 );
		assert.ok( Math.abs( pixel[ 1 ] - expected[ 1 ] ) < 0.25 );

	}

} );

test( 'builds a 60-second 25 fps camera track without dropping frames', () => {

	const frameCount = 1500;
	const frames = Array.from( { length: frameCount }, ( _, index ) => frame( index, { position: [ index / 1000, 0, 0 ] } ) );
	const built = buildSibylCameraFrames( frames, { width: 854, height: 480, fps: 25 } );
	const events = buildSibylCameraEvents( built.frames, 25, built.fovPolicy );
	assert.equal( built.frames.length, frameCount );
	assert.equal( events.length, frameCount - 1 );
	assert.ok( Math.abs( events.at( -1 ).at + events.at( -1 ).dur - ( frameCount - 1 ) / 25 ) < 1e-10 );

} );
