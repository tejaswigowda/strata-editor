import { Euler, Matrix4, MathUtils, Quaternion, Vector3 } from '../../../build/three.module.js';

const SCHEMA_PREFIX = 'manteia.sibyl.layers/';
const SUPPORTED_MAJOR = 1;
const DEFAULT_FOV_THRESHOLD = 0.03;

function median( values ) {

	const sorted = values.slice().sort( ( a, b ) => a - b );
	const middle = Math.floor( sorted.length / 2 );
	return sorted.length % 2 ? sorted[ middle ] : ( sorted[ middle - 1 ] + sorted[ middle ] ) / 2;

}

function matrixFromRows( rows ) {

	if ( ! Array.isArray( rows ) || rows.length !== 4 || rows.some( ( row ) => ! Array.isArray( row ) || row.length !== 4 ) ) {
		throw new Error( 'Sibyl camera transform must be a 4×4 matrix.' );
	}

	const values = rows.flat().map( Number );
	if ( values.some( ( value ) => ! Number.isFinite( value ) ) ) throw new Error( 'Sibyl camera transform contains a non-finite value.' );

	return new Matrix4().set( ...values );

}

function unwrapDegrees( value, previous ) {

	if ( previous === null ) return value;
	return value + 360 * Math.round( ( previous - value ) / 360 );

}

function focalLengthSpread( frames ) {

	const focalLengths = frames.map( ( frame ) => {

		const fx = Number( frame.K?.[ 0 ]?.[ 0 ] );
		const fy = Number( frame.K?.[ 1 ]?.[ 1 ] );
		if ( ! Number.isFinite( fx ) || ! Number.isFinite( fy ) || fx <= 0 || fy <= 0 ) throw new Error( 'Sibyl camera frame has invalid focal lengths.' );
		return Math.sqrt( fx * fy );

	} );

	const center = median( focalLengths );
	const mean = focalLengths.reduce( ( sum, value ) => sum + value, 0 ) / focalLengths.length;
	const deviation = Math.sqrt( focalLengths.reduce( ( sum, value ) => sum + ( value - mean ) ** 2, 0 ) / focalLengths.length );
	return deviation / center;

}

export function validateSibylPackage( manifest, camera, tracks ) {

	const match = typeof manifest?.schema === 'string' && manifest.schema.startsWith( SCHEMA_PREFIX )
		? /^manteia\.sibyl\.layers\/(\d+)(?:\.\d+)?$/.exec( manifest.schema )
		: null;

	if ( ! match ) throw new Error( `Not a Sibyl layers package: expected schema ${ SCHEMA_PREFIX }<major>.` );
	if ( Number( match[ 1 ] ) !== SUPPORTED_MAJOR ) throw new Error( `Unsupported Sibyl package major version ${ match[ 1 ] }.` );

	const source = manifest.source;
	if ( ! Number.isInteger( source?.width ) || source.width <= 0 || ! Number.isInteger( source?.height ) || source.height <= 0 ) {
		throw new Error( 'Sibyl package has invalid source dimensions.' );
	}
	if ( ! Number.isFinite( source?.fps ) || source.fps <= 0 || ! Number.isInteger( source?.frame_count ) || source.frame_count <= 0 ) {
		throw new Error( 'Sibyl package has invalid source fps or frame count.' );
	}

	// The exported media (plate, actors, camera, tracks) is timed by the `export` block when present: a variable-rate source such as
	// 30.0199 fps is resampled to the exact exported rate, which is the rate the WebM/MP4 timestamps actually use.
	const exported = manifest.export;
	let fps = source.fps, frameCount = source.frame_count;
	if ( exported !== undefined ) {
		if ( ! Number.isFinite( exported?.fps ) || exported.fps <= 0 || ! Number.isInteger( exported?.frame_count ) || exported.frame_count <= 0 ) {
			throw new Error( 'Sibyl package has invalid export fps or frame count.' );
		}
		fps = exported.fps; frameCount = exported.frame_count;
	}

	const frames = camera?.frames;
	if ( ! Array.isArray( frames ) || frames.length !== frameCount ) {
		throw new Error( `Sibyl camera has ${ frames?.length ?? 0 } frames; expected ${ frameCount }.` );
	}

	for ( let index = 0; index < frames.length; index ++ ) {

		const frame = frames[ index ];
		if ( frame.f !== index || ! Array.isArray( frame.K ) || ! Number.isFinite( frame.fov_y_deg ) || frame.fov_y_deg <= 0 ||
			! Array.isArray( frame.c2w_gl ) ) {
			throw new Error( `Sibyl camera frame ${ index } is incomplete or out of order.` );
		}
		matrixFromRows( frame.c2w_gl );

	}

	const actors = tracks?.actors;
	if ( ! actors || typeof actors !== 'object' || Array.isArray( actors ) ) throw new Error( 'Sibyl tracks.json has no actors object.' );
	const declaredActors = Array.isArray( manifest.actors ) ? manifest.actors : Object.keys( actors );
	for ( const id of declaredActors ) {

		const actorFrames = actors[ id ]?.frames;
		if ( ! Array.isArray( actorFrames ) || actorFrames.length > frameCount ) {
			throw new Error( `Sibyl actor "${ id }" has an invalid frame list.` );
		}

		const seen = new Set();
		for ( const actorFrame of actorFrames ) {

			if ( ! Number.isInteger( actorFrame.f ) || actorFrame.f < 0 || actorFrame.f >= frameCount || seen.has( actorFrame.f ) ) {
				throw new Error( `Sibyl actor "${ id }" has an invalid or duplicate frame index.` );
			}
			seen.add( actorFrame.f );
			if ( actorFrame.visible && ( ! Array.isArray( actorFrame.bbox_px ) || actorFrame.bbox_px.length !== 4 ||
				actorFrame.bbox_px.some( ( value ) => ! Number.isFinite( value ) ) ) ) {
				throw new Error( `Sibyl actor "${ id }" has an invalid visible-frame bounding box.` );
			}

		}

	}

	return { schema: manifest.schema, width: source.width, height: source.height, fps, frameCount, actors: declaredActors };

}

export function chooseSibylFovPolicy( frames, override = 'auto', threshold = DEFAULT_FOV_THRESHOLD ) {

	if ( ! Array.isArray( frames ) || frames.length === 0 ) throw new Error( 'Sibyl camera has no frames for field-of-view policy.' );
	if ( ! [ 'auto', 'constant', 'per-frame' ].includes( override ) ) throw new Error( 'Sibyl fov policy must be auto, constant or per-frame.' );
	if ( ! Number.isFinite( threshold ) || threshold < 0 ) throw new Error( 'Sibyl fov threshold must be a non-negative number.' );

	const spread = focalLengthSpread( frames );
	const policy = override === 'auto' ? ( spread < threshold ? 'constant' : 'per-frame' ) : override;
	const constantFov = median( frames.map( ( frame ) => Number( frame.fov_y_deg ) ) );
	return { policy, spread, constantFov };

}

export function buildSibylCameraFrames( frames, { width, height, fps, fovPolicy = 'auto' } ) {

	if ( ! Array.isArray( frames ) || frames.length === 0 ) throw new Error( 'Sibyl camera has no frames.' );
	const { policy, spread, constantFov } = chooseSibylFovPolicy( frames, fovPolicy );
	const previousEuler = [ null, null, null ];
	let previousQuaternion = null;

	const records = frames.map( ( frame, index ) => {

		const matrix = matrixFromRows( frame.c2w_gl );
		const position = new Vector3();
		const quaternion = new Quaternion();
		const scale = new Vector3();
		matrix.decompose( position, quaternion, scale );
		quaternion.normalize();
		if ( previousQuaternion && previousQuaternion.dot( quaternion ) < 0 ) {
			quaternion.set( - quaternion.x, - quaternion.y, - quaternion.z, - quaternion.w );
		}
		previousQuaternion = quaternion.clone();

		const euler = new Euler().setFromQuaternion( quaternion, 'XYZ' );
		const rotation = [ euler.x, euler.y, euler.z ].map( MathUtils.radToDeg ).map( ( value, axis ) => {

			const unwrapped = unwrapDegrees( value, previousEuler[ axis ] );
			previousEuler[ axis ] = unwrapped;
			return unwrapped;

		} );

		const fov = policy === 'constant' ? constantFov : Number( frame.fov_y_deg );
		const k = frame.K;
		const cx = Number( k[ 0 ][ 2 ] );
		const cy = Number( k[ 1 ][ 2 ] );
		if ( ! Number.isFinite( cx ) || ! Number.isFinite( cy ) ) throw new Error( `Sibyl camera frame ${ index } has an invalid principal point.` );

		return {
			frame: index,
			position: position.toArray(),
			quaternion: quaternion.toArray(),
			rotation,
			fov,
			principalPoint: [ cx, cy ],
			viewOffset: [ width / 2 - cx, height / 2 - cy ],
			aspect: width / height,
			time: index / fps
		};

	} );

	return { frames: records, fovPolicy: policy, focalLengthSpread: spread, constantFov };

}

export function applySibylProjection( camera, intrinsics, width, height ) {

	const fx = Number( intrinsics.K?.[ 0 ]?.[ 0 ] );
	const fy = Number( intrinsics.K?.[ 1 ]?.[ 1 ] );
	const cx = Number( intrinsics.K?.[ 0 ]?.[ 2 ] );
	const cy = Number( intrinsics.K?.[ 1 ]?.[ 2 ] );
	if ( [ fx, fy, cx, cy, width, height ].some( ( value ) => ! Number.isFinite( value ) ) || fx <= 0 || fy <= 0 || width <= 0 || height <= 0 ) {
		throw new Error( 'Sibyl camera projection requires valid intrinsics and image dimensions.' );
	}

	camera.fov = Number( intrinsics.fov_y_deg );
	camera.aspect = width / height;
	if ( Math.abs( cx - width / 2 ) > 1e-8 || Math.abs( cy - height / 2 ) > 1e-8 ) {
		camera.setViewOffset( width, height, width / 2 - cx, height / 2 - cy, width, height );
	} else if ( camera.view?.enabled ) {
		camera.clearViewOffset();
	}
	camera.updateProjectionMatrix();

	const projection = camera.projectionMatrix;
	projection.elements[ 0 ] = 2 * fx / width;
	projection.elements[ 5 ] = 2 * fy / height;
	projection.elements[ 8 ] = 1 - 2 * cx / width;
	projection.elements[ 9 ] = 2 * cy / height - 1;
	camera.projectionMatrixInverse.copy( projection ).invert();

}

export function buildSibylCameraEvents( cameraFrames, fps, fovPolicy ) {

	if ( ! Array.isArray( cameraFrames ) || cameraFrames.length < 2 || ! Number.isFinite( fps ) || fps <= 0 ) {
		throw new Error( 'Sibyl camera event generation requires at least two frames and a positive fps.' );
	}

	const duration = 1 / fps;
	return cameraFrames.slice( 1 ).map( ( frame, index ) => {

		const target = { position: frame.position, rotation: frame.rotation };
		if ( fovPolicy === 'per-frame' ) target.fov = frame.fov;

		return {
			at: index * duration,
			dur: duration,
			op: 'animate',
			args: { to: target, easing: 'linear' }
		};

	} );

}

export function estimateSibylUp( frames ) {

	if ( ! Array.isArray( frames ) || frames.length === 0 ) throw new Error( 'Cannot estimate Sibyl up without camera frames.' );
	const up = new Vector3();
	for ( const frame of frames ) {

		const rows = frame.c2w_gl;
		up.add( new Vector3( rows[ 0 ][ 1 ], rows[ 1 ][ 1 ], rows[ 2 ][ 1 ] ).normalize() );

	}

	if ( up.lengthSq() < 1e-12 ) throw new Error( 'Sibyl camera up vectors cancel out; choose a manual up direction.' );
	up.normalize();
	return { up: up.toArray(), alignment: new Quaternion().setFromUnitVectors( up, new Vector3( 0, 1, 0 ) ).toArray() };

}

export function estimateSibylFloor( frames, actorFrames, { width, height, depth, upAlignment, sceneDepth } ) {

	if ( ! Array.isArray( frames ) || ! Array.isArray( actorFrames ) || ! Number.isFinite( depth ) || depth <= 0 ) {
		throw new Error( 'Sibyl floor fit requires camera frames, actor frames and a positive actor depth.' );
	}

	const alignment = upAlignment ? new Quaternion( ...upAlignment ) : new Quaternion();
	const samples = [];
	for ( const actorFrame of actorFrames ) {

		if ( ! actorFrame.visible || ! Array.isArray( actorFrame.bbox_px ) ) continue;
		const [ x0, , x1, bottom ] = actorFrame.bbox_px;
		if ( bottom >= height - 2 || actorFrame.f < 0 || actorFrame.f >= frames.length ) continue;

		const cameraFrame = frames[ actorFrame.f ];
		const cameraMatrix = matrixFromRows( cameraFrame.c2w_gl );
		const origin = new Vector3();
		const cameraRotation = new Quaternion();
		const cameraScale = new Vector3();
		cameraMatrix.decompose( origin, cameraRotation, cameraScale );

		const k = cameraFrame.K;
		const px = ( ( x0 + x1 ) / 2 - k[ 0 ][ 2 ] ) / k[ 0 ][ 0 ];
		const py = - ( bottom - k[ 1 ][ 2 ] ) / k[ 1 ][ 1 ];
		const ray = new Vector3( px, py, - 1 ).normalize().applyQuaternion( cameraRotation );
		const point = origin.addScaledVector( ray, depth ).applyQuaternion( alignment );
		samples.push( point.y );

	}

	if ( samples.length < 10 ) {

		if ( ! Number.isFinite( sceneDepth ) || sceneDepth <= 0 ) throw new Error( 'Too few Sibyl foot samples and no valid scene depth fallback.' );
		return { floorY: - sceneDepth * 0.6, sampleCount: samples.length, fallback: true };

	}

	return { floorY: median( samples ), sampleCount: samples.length, fallback: false };

}

export function estimateSibylScale( actorFrames, cameraFrames, { width, height, depth, actorHeight = 1.75 } ) {

	if ( ! Number.isFinite( depth ) || depth <= 0 || ! Number.isFinite( actorHeight ) || actorHeight <= 0 ) {
		throw new Error( 'Sibyl scale fit requires positive actor depth and actor height.' );
	}

	const heights = [];
	for ( const actorFrame of actorFrames ) {

		if ( ! actorFrame.visible || ! Array.isArray( actorFrame.bbox_px ) || actorFrame.f < 0 || actorFrame.f >= cameraFrames.length ) continue;
		const [ left, top, right, bottom ] = actorFrame.bbox_px;
		if ( left <= 0 || top <= 0 || right >= width || bottom >= height ) continue;
		const fov = ( cameraFrames[ actorFrame.f ].fov_y_deg ?? cameraFrames[ actorFrame.f ].fov ) * Math.PI / 180;
		heights.push( ( bottom - top ) / height * 2 * depth * Math.tan( fov / 2 ) );

	}

	if ( heights.length === 0 ) throw new Error( 'Sibyl actor has no fully visible frames for scale estimation.' );
	const extent = median( heights );
	return { scale: actorHeight / extent, worldHeight: extent, sampleCount: heights.length };

}

export function sibylCardFrustum( fovDegrees, aspect, distance, { cx, cy, fx, fy, width, height } ) {

	if ( ! Number.isFinite( fovDegrees ) || fovDegrees <= 0 || fovDegrees >= 180 ||
		! Number.isFinite( aspect ) || aspect <= 0 || ! Number.isFinite( distance ) || distance <= 0 ) {
		throw new Error( 'Sibyl card frustum requires valid fov, aspect and distance.' );
	}

	const fovHeight = 2 * distance * Math.tan( MathUtils.degToRad( fovDegrees ) / 2 );
	const frustumHeight = Number.isFinite( fy ) && Number.isFinite( height ) ? height * distance / fy : fovHeight;
	const frustumWidth = Number.isFinite( fx ) && Number.isFinite( width ) ? width * distance / fx : frustumHeight * aspect;
	const centerX = Number.isFinite( cx ) && Number.isFinite( width )
		? Number.isFinite( fx ) ? distance * ( width / 2 - cx ) / fx : ( width / 2 - cx ) / width * frustumWidth
		: 0;
	const centerY = Number.isFinite( cy ) && Number.isFinite( height )
		? Number.isFinite( fy ) ? distance * ( cy - height / 2 ) / fy : ( cy - height / 2 ) / height * frustumHeight
		: 0;
	return { width: frustumWidth, height: frustumHeight, centerX, centerY };

}

// hls.webcli.app publishes a release under renders/<name>/ of the scene's Git repository and tags it <name>/v<N>.
// { release: '<name>', tag?: 'v1' | '<name>/v1', repo?: 'owner/name' } stands for the jsDelivr master URL of that folder (repo defaults to
// the Git tab's repository) with raw.githubusercontent.com as the mirror, so the scene pins explicit, portable URLs.
export const SIBYL_RENDERS_DIR = 'renders';

export function resolveSibylStream( stream, defaultRepo = '' ) {

	if ( ! stream || stream.release === undefined ) return stream;
	const { release, tag = 'v1', repo = defaultRepo, ...rest } = stream;
	if ( typeof release !== 'string' || ! /^[A-Za-z0-9._-]+$/.test( release ) ) throw new Error( 'Sibyl stream release must be the release name (letters, digits, ".", "_" and "-").' );
	if ( stream.master !== undefined ) throw new Error( 'Sibyl stream takes either release or master, not both.' );
	if ( ! /^[\w.-]+\/[\w.-]+$/.test( repo ) ) throw new Error( 'Sibyl stream release needs a repository: set one in the Git tab or pass repo: "owner/name".' );
	const ref = /^v[1-9]\d*$/.test( tag ) ? `${ release }/${ tag }` : tag;
	if ( ! new RegExp( `^${ release.replace( /[.]/g, '\\.' ) }/v[1-9]\\d*$` ).test( ref ) ) throw new Error( `Sibyl stream tag must be vN or ${ release }/vN.` );
	const folder = `${ SIBYL_RENDERS_DIR }/${ release }/`;
	return { ...rest, master: `https://cdn.jsdelivr.net/gh/${ repo }@${ ref }/${ folder }master.m3u8`, mirrors: rest.mirrors ?? [ `https://raw.githubusercontent.com/${ repo }/${ ref }/${ folder }` ] };

}

// A Sibyl asset published as an HLS release, loaded by sibylStream.js: a transparent actor as 'hls-stacked-alpha' (picture with its matte stacked
// under it), the opaque plate as plain 'hls' (width, height and frames only).
export const SIBYL_STREAM_TYPES = [ 'hls-stacked-alpha', 'hls' ];
const HEX = /^[0-9a-f]{64}$/;

export function validateSibylStream( stream ) {

	if ( ! stream || ! SIBYL_STREAM_TYPES.includes( stream.type ) ) throw new Error( 'Sibyl stream type must be "hls-stacked-alpha" or "hls".' );
	let master;
	try { master = new URL( stream.master ); } catch ( e ) { throw new Error( 'Sibyl stream master must be an absolute URL.' ); }
	if ( master.protocol !== 'https:' || ! /\/master\.m3u8$/.test( master.pathname ) ) throw new Error( 'Sibyl stream master must be an https .../master.m3u8 URL.' );
	if ( ! HEX.test( stream.manifest ) ) throw new Error( 'Sibyl stream manifest must be the SHA-256 of the release\'s files.sha256.' );
	const plain = stream.type === 'hls';
	for ( const key of plain ? [ 'width', 'height', 'frames' ] : [ 'width', 'height', 'stackedHeight', 'frames' ] ) if ( ! Number.isInteger( stream[ key ] ) || stream[ key ] <= 0 ) throw new Error( `Sibyl stream ${ key } must be a positive integer.` );
	for ( const key of [ 'matteX', 'matteY' ] ) if ( stream[ key ] !== undefined && ( ! Number.isInteger( stream[ key ] ) || stream[ key ] < 0 ) ) throw new Error( `Sibyl stream ${ key } must be a non-negative integer.` );
	if ( stream.stackedWidth !== undefined && ( ! Number.isInteger( stream.stackedWidth ) || stream.stackedWidth <= 0 ) ) throw new Error( 'Sibyl stream stackedWidth must be a positive integer.' );
	for ( const mirror of stream.mirrors ?? [] ) {

		let url;
		try { url = new URL( mirror ); } catch ( e ) { throw new Error( 'Sibyl stream mirrors must be absolute URLs.' ); }
		if ( url.protocol !== 'https:' || ! url.pathname.endsWith( '/' ) ) throw new Error( 'Sibyl stream mirrors must be https folder URLs ending in "/".' );

	}
	if ( plain ) {

		for ( const key of [ 'matteX', 'matteY', 'stackedWidth', 'stackedHeight' ] ) if ( stream[ key ] !== undefined ) throw new Error( `Sibyl stream type "hls" has no ${ key }; it carries no matte.` );
		return stream;

	}
	const matteX = stream.matteX ?? 0, matteY = stream.matteY ?? 0, stackedWidth = stream.stackedWidth ?? stream.width;
	if ( matteX < stream.width && matteY < stream.height ) throw new Error( 'Sibyl stream layout does not fit: the matte must sit beside (matteX >= width) or below (matteY >= height) the picture.' );
	if ( stackedWidth < matteX + stream.width || stream.stackedHeight < matteY + stream.height ) throw new Error( 'Sibyl stream layout does not fit: the picture and matte must both lie inside stackedWidth x stackedHeight.' );
	return stream;

}
