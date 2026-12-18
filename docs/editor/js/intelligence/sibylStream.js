import { demuxFragmentedMp4 } from './sibylVideo.js';
import { validateSibylStream } from './sibylCore.js';

// A Sibyl actor published as HLS (hls.webcli.app / Strata's Publish path): one H.264 rung, fMP4 segments, with the picture on
// top and its matte stacked underneath, because H.264 has no alpha. The scene pins the release by the SHA-256 of its
// files.sha256; every playlist, init segment and media segment is then checked against that manifest before it is decoded.
//
//   stream = { type: 'hls-stacked-alpha', master: 'https://…/<name>/master.m3u8', manifest: '<sha256 of files.sha256>',
//              width, height, matteX?, matteY?, stackedWidth?, stackedHeight, frames, mirrors?: ['https://…/<name>/'] }
// An opaque asset (the plate) is { type: 'hls', master, manifest, width, height, frames, mirrors? }: the picture itself, no matte.
// A mirror is another host of the same folder; the hash checks make it as trustworthy as the primary.

export { validateSibylStream };

const hex = buffer => Array.from( new Uint8Array( buffer ), byte => byte.toString( 16 ).padStart( 2, '0' ) ).join( '' );
const text = bytes => new TextDecoder().decode( bytes );

export function parseFilesManifest( source ) {

	const hashes = new Map();
	for ( const line of source.split( /\r?\n/ ) ) {

		if ( ! line.trim() ) continue;
		const match = /^([0-9a-f]{64}) [ *](.+)$/.exec( line );
		if ( ! match ) throw new Error( `files.sha256 has a line that is not "sha256sum" format: ${ line.slice( 0, 60 ) }` );
		hashes.set( match[ 2 ], match[ 1 ] );

	}
	return hashes;

}

function attributes( line ) {

	const result = {};
	for ( const match of line.slice( line.indexOf( ':' ) + 1 ).matchAll( /([A-Z0-9-]+)=("[^"]*"|[^,]*)/g ) ) result[ match[ 1 ] ] = match[ 2 ].replace( /^"|"$/g, '' );
	return result;

}

/** The variant whose RESOLUTION is exactly the stacked size; the highest bandwidth wins when several match. */
export function chooseVariant( master, base, width, height ) {

	const lines = master.split( /\r?\n/ ).map( line => line.trim() );
	const variants = [];
	for ( let i = 0; i < lines.length; i ++ ) {

		if ( ! lines[ i ].startsWith( '#EXT-X-STREAM-INF:' ) ) continue;
		const attrs = attributes( lines[ i ] ), uri = lines.slice( i + 1 ).find( line => line && ! line.startsWith( '#' ) );
		if ( ! uri ) throw new Error( 'master.m3u8 has a variant without a playlist.' );
		variants.push( { uri: new URL( uri, base ).href, resolution: attrs.RESOLUTION, bandwidth: Number( attrs.BANDWIDTH ) || 0 } );

	}
	const fits = variants.filter( variant => variant.resolution === `${ width }x${ height }` ).sort( ( a, b ) => b.bandwidth - a.bandwidth );
	if ( ! fits.length ) throw new Error( `master.m3u8 has no ${ width }x${ height } variant; the matte would be resampled. Publish with only the full-size rung.` );
	return fits[ 0 ];

}

export function parseMediaPlaylist( source, base ) {

	let map = null;
	const segments = [];
	for ( const line of source.split( /\r?\n/ ).map( item => item.trim() ) ) {

		if ( line.startsWith( '#EXT-X-BYTERANGE' ) ) throw new Error( 'Byte-range HLS segments are not supported.' );
		if ( line.startsWith( '#EXT-X-MAP:' ) ) map = new URL( attributes( line ).URI, base ).href;
		else if ( line && ! line.startsWith( '#' ) ) segments.push( new URL( line, base ).href );

	}
	if ( ! map ) throw new Error( 'The media playlist has no EXT-X-MAP init segment (fMP4 is required).' );
	if ( ! segments.length ) throw new Error( 'The media playlist has no segments.' );
	return { map, segments };

}

/**
 * Download, verify and demux a release. Resolves { video, layout } (layout is null for a plain 'hls' stream, else for FrameSequenceTexture.fromStackedAlpha).
 * Fails, rather than falling back, on any hash mismatch, missing file or size that disagrees with the scene.
 */
export async function loadSibylStream( stream, { fetchImpl = globalThis.fetch, retryDelayMs = 600 } = {} ) {

	validateSibylStream( stream );
	if ( typeof fetchImpl !== 'function' || ! globalThis.crypto?.subtle ) throw new Error( 'Sibyl streams need fetch and SHA-256 in a secure browser context.' );
	const base = new URL( '.', stream.master ).href;
	const bases = [ base, ...( stream.mirrors ?? [] ) ];
	const pause = ms => new Promise( resolve => setTimeout( resolve, ms ) );
	// A CDN can answer 404 for a file of a brand-new tag for a few seconds; retry, then try each mirror.
	const get = async path => {

		let failure = null;
		for ( const origin of bases ) {

			for ( let attempt = 0; attempt < 3; attempt ++ ) {

				if ( attempt ) await pause( retryDelayMs * attempt );
				try {

					const response = await fetchImpl( origin + path );
					if ( response.ok ) return new Uint8Array( await response.arrayBuffer() );
					failure = new Error( `Sibyl stream download failed: HTTP ${ response.status } for ${ origin + path }` );
					if ( response.status !== 404 && response.status < 500 ) break;

				} catch ( error ) { failure = new Error( `Sibyl stream download failed for ${ origin + path }: ${ error.message }` ); }

			}

		}
		throw failure;

	};
	const manifest = await get( 'files.sha256' );
	if ( hex( await crypto.subtle.digest( 'SHA-256', manifest ) ) !== stream.manifest ) throw new Error( 'The published files.sha256 is not the one this scene pins; the stream was republished or altered.' );
	const hashes = parseFilesManifest( text( manifest ) );
	const checked = async url => {

		if ( ! url.startsWith( base ) ) throw new Error( `Sibyl stream file is outside its release folder: ${ url }` );
		const path = decodeURIComponent( url.slice( base.length ) ), expected = hashes.get( path );
		if ( ! expected ) throw new Error( `${ path } is not listed in files.sha256.` );
		const bytes = await get( path );
		if ( hex( await crypto.subtle.digest( 'SHA-256', bytes ) ) !== expected ) throw new Error( `${ path } does not match files.sha256.` );
		return bytes;

	};
	const plain = stream.type === 'hls';
	const stackedWidth = plain ? stream.width : stream.stackedWidth ?? stream.width, stackedHeight = plain ? stream.height : stream.stackedHeight;
	const variant = chooseVariant( text( await checked( stream.master ) ), stream.master, stackedWidth, stackedHeight );
	const playlist = parseMediaPlaylist( text( await checked( variant.uri ) ), variant.uri );
	const [ init, ...segments ] = await Promise.all( [ playlist.map, ...playlist.segments ].map( checked ) );
	const video = demuxFragmentedMp4( init, segments );
	if ( video.config.codedWidth !== stackedWidth || video.config.codedHeight !== stackedHeight ) throw new Error( `The stream is ${ video.config.codedWidth }x${ video.config.codedHeight }, the scene expects ${ stackedWidth }x${ stackedHeight }.` );
	if ( video.presentationOrder.length !== stream.frames ) throw new Error( `The stream has ${ video.presentationOrder.length } frames, the scene expects ${ stream.frames }.` );
	if ( plain ) return { video, layout: null };
	return { video, layout: { width: stream.width, height: stream.height, matteX: stream.matteX ?? 0, matteY: stream.matteY ?? 0 } };

}
