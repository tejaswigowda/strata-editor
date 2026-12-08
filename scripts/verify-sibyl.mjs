#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Euler, Matrix4, MathUtils, PerspectiveCamera, Quaternion, Vector3 } from '../docs/build/three.module.js';
import { unzipSync, strFromU8 } from '../docs/examples/jsm/libs/fflate.module.js';
import { applySibylProjection, buildSibylCameraEvents, buildSibylCameraFrames, validateSibylPackage } from '../docs/editor/js/intelligence/sibylCore.js';

function packageFiles( zipBytes ) {

	const entries = unzipSync( zipBytes );
	const names = Object.keys( entries );
	const manifestPath = names.find( ( name ) => name.endsWith( '/manifest.json' ) || name === 'manifest.json' );
	if ( ! manifestPath ) throw new Error( 'Package archive does not contain manifest.json.' );
	const root = manifestPath === 'manifest.json' ? '' : manifestPath.slice( 0, - 'manifest.json'.length );
	const readJson = ( name ) => {

		const path = root + name;
		const bytes = entries[ path ];
		if ( ! bytes ) throw new Error( `Package archive is missing ${ name }.` );
		return JSON.parse( strFromU8( bytes ) );

	};

	return { manifest: readJson( 'manifest.json' ), camera: readJson( 'camera.json' ), tracks: readJson( 'tracks.json' ) };

}

function matrixFromRows( rows ) {

	return new Matrix4().set( ...rows.flat() );

}

function multiplyPoint( matrix, point ) {

	const x = point[ 0 ], y = point[ 1 ], z = point[ 2 ];
	return [
		matrix[ 0 ][ 0 ] * x + matrix[ 0 ][ 1 ] * y + matrix[ 0 ][ 2 ] * z + matrix[ 0 ][ 3 ],
		matrix[ 1 ][ 0 ] * x + matrix[ 1 ][ 1 ] * y + matrix[ 1 ][ 2 ] * z + matrix[ 1 ][ 3 ],
		matrix[ 2 ][ 0 ] * x + matrix[ 2 ][ 1 ] * y + matrix[ 2 ][ 2 ] * z + matrix[ 2 ][ 3 ]
	];

}

function verifyPackage( pkg ) {

	const { manifest, camera, tracks } = pkg;
	const { width, height, fps, frameCount } = validateSibylPackage( manifest, camera, tracks );
	const built = buildSibylCameraFrames( camera.frames, { width, height, fps } );
	const events = buildSibylCameraEvents( built.frames, fps, built.fovPolicy );
	assert.equal( events.length, frameCount - 1 );

	for ( let index = 0; index < frameCount; index ++ ) {

		const expected = matrixFromRows( camera.frames[ index ].c2w_gl );
		const record = built.frames[ index ];
		const actual = new Matrix4().compose(
			new Vector3( ...record.position ),
			new Quaternion( ...record.quaternion ),
			new Vector3( 1, 1, 1 )
		);
		for ( let element = 0; element < 16; element ++ ) {

			assert.ok( Math.abs( actual.elements[ element ] - expected.elements[ element ] ) <= 1e-5,
				`camera matrix mismatch at frame ${ index }, element ${ element }` );

		}

		if ( index > 0 ) {

			const event = events[ index - 1 ];
			assert.ok( Math.abs( event.at + event.dur - index / fps ) < 1e-10, `key arrival time mismatch at frame ${ index }` );
			const targetRotation = event.args.to.rotation.map( MathUtils.degToRad );
			const eventQuaternion = new Quaternion().setFromEuler( new Euler( ...targetRotation, 'XYZ' ) );
			const poseQuaternion = new Quaternion( ...record.quaternion );
			assert.ok( 1 - Math.abs( eventQuaternion.dot( poseQuaternion ) ) < 1e-10, `timeline Euler conversion mismatch at frame ${ index }` );

		}

	}

	const framesToCheck = [ 0, Math.min( 49, frameCount - 1 ), frameCount - 1 ];
	for ( const index of new Set( framesToCheck ) ) {

		const frame = camera.frames[ index ];
		const record = built.frames[ index ];
		const camera3d = new PerspectiveCamera( record.fov, width / height, 0.01, 100000 );
		camera3d.position.fromArray( record.position );
		camera3d.quaternion.fromArray( record.quaternion );
		applySibylProjection( camera3d, frame, width, height );
		camera3d.updateMatrixWorld( true );

		const localPoint = new Vector3( 0.2, 0.15, -3 );
		const worldPoint = localPoint.clone().applyMatrix4( matrixFromRows( frame.c2w_gl ) );
		const projected = worldPoint.clone().project( camera3d );
		const actualPixel = [ ( projected.x + 1 ) * width / 2, ( 1 - projected.y ) * height / 2 ];

		const [ cvX, cvY, cvZ ] = multiplyPoint( frame.w2c_opencv, [ worldPoint.x, - worldPoint.y, - worldPoint.z ] );
		const expectedPixel = [
			frame.K[ 0 ][ 0 ] * cvX / cvZ + frame.K[ 0 ][ 2 ],
			frame.K[ 1 ][ 1 ] * cvY / cvZ + frame.K[ 1 ][ 2 ]
		];
		assert.ok( cvZ > 0, `reprojection test point is behind camera at frame ${ index }` );
		assert.ok( Math.abs( actualPixel[ 0 ] - expectedPixel[ 0 ] ) <= 0.25,
			`horizontal reprojection mismatch at frame ${ index }: ${ actualPixel[ 0 ] } vs ${ expectedPixel[ 0 ] }` );
		assert.ok( Math.abs( actualPixel[ 1 ] - expectedPixel[ 1 ] ) <= 0.25,
			`vertical reprojection mismatch at frame ${ index }: ${ actualPixel[ 1 ] } vs ${ expectedPixel[ 1 ] }` );

	}

	return {
		schema: manifest.schema,
		frames: frameCount,
		fps,
		actors: Object.keys( tracks.actors ),
		fovPolicy: built.fovPolicy,
		focalLengthSpread: built.focalLengthSpread,
		cameraMatricesChecked: frameCount,
		reprojectionFramesChecked: [ ...new Set( framesToCheck ) ]
	};

}

const zipPath = process.argv[ 2 ];
if ( ! zipPath ) {

	console.error( 'Usage: node scripts/verify-sibyl.mjs <package.zip>' );
	process.exitCode = 2;

} else {

	try {

		const result = verifyPackage( packageFiles( await readFile( resolve( zipPath ) ) ) );
		console.log( JSON.stringify( result, null, 2 ) );

	} catch ( error ) {

		console.error( error instanceof Error ? error.message : String( error ) );
		process.exitCode = 1;

	}

}
