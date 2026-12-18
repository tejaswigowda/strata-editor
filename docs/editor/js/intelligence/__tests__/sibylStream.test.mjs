import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { demuxFragmentedMp4, FrameSequenceTexture, StackedAlphaFrameDecoder } from '../sibylVideo.js';
import { validateSibylStream, parseFilesManifest, chooseVariant, parseMediaPlaylist, loadSibylStream } from '../sibylStream.js';
import { resolveSibylStream } from '../sibylCore.js';
import { sibylReleaseName, sibylStreamSize, sibylReleaseFiles, sibylStreamPin } from '../sibylPublish.js';
import { codecFromAvcC } from '../../export/fmp4.js';
import { fragmentedInit, fragmentSegment, fragmentedVideo } from './fmp4Fixture.mjs';

const sha = bytes => createHash( 'sha256' ).update( bytes ).digest( 'hex' );
const saved = { VideoDecoder: globalThis.VideoDecoder, EncodedVideoChunk: globalThis.EncodedVideoChunk, createImageBitmap: globalThis.createImageBitmap, document: globalThis.document };
afterEach( () => { for ( const [ key, value ] of Object.entries( saved ) ) { if ( value === undefined ) delete globalThis[ key ]; else globalThis[ key ] = value; } } );

test( 'demuxes fragmented AVC segments: timeline across segments, composition offsets and sync flags', () => {

	const { init, segments } = fragmentedVideo();
	const video = demuxFragmentedMp4( init, segments );
	assert.equal( video.config.codec, 'avc1.640020' );
	assert.deepEqual( [ video.config.codedWidth, video.config.codedHeight ], [ 2, 4 ] );
	assert.deepEqual( video.samples.map( s => s.timestamp ), [ 0, 300000, 200000, 400000 ] );
	assert.deepEqual( video.samples.map( s => s.duration ), [ 100000, 100000, 100000, 100000 ] );
	assert.deepEqual( video.samples.map( s => s.key ), [ true, false, false, true ] );
	assert.deepEqual( video.samples.map( s => Array.from( s.data ) ), [ [ 10, 200 ], [ 11, 201 ], [ 12, 202 ], [ 13, 203 ] ] );
	assert.deepEqual( video.presentationOrder, [ 0, 2, 1, 3 ] );

} );

test( 'a media edit hides the frames before its media time without changing timestamps', () => {

	const { init, segments } = fragmentedVideo( { mediaTime: 200 } );
	const video = demuxFragmentedMp4( init, segments );
	assert.deepEqual( video.presentationOrder.map( i => video.samples[ i ].timestamp ), [ 200000, 300000, 400000 ] );

} );

test( 'rejects fragments that do not belong to the video track or point outside their segment', () => {

	const { init, segments } = fragmentedVideo();
	assert.throws( () => demuxFragmentedMp4( init, [ fragmentSegment( [ { data: [ 1 ], duration: 100, cto: 0, key: true } ], { trackId: 2 } ) ] ), /another track/ );
	assert.throws( () => demuxFragmentedMp4( init, [ segments[ 0 ].subarray( 0, segments[ 0 ].length - 3 ) ] ), /invalid mdat box size|outside its segment/ );
	assert.throws( () => demuxFragmentedMp4( init, [] ), /empty video track/ );
	assert.throws( () => demuxFragmentedMp4( init, [ fragmentSegment( [ { data: [ 1 ], duration: 100, cto: 0, key: false } ] ) ] ), /first sample is not a sync sample/ );
	assert.throws( () => demuxFragmentedMp4( new Uint8Array( 4 ), segments ), /./ );

} );

function installStackedDecoder( { side = false } = {} ) {

	const decoders = [], pixelsOf = new WeakMap();
	globalThis.EncodedVideoChunk = class { constructor( init ) { Object.assign( this, init ); } };
	// Stacked frame: top 2 rows are the picture [color, 80, 90, 255], bottom 2 rows the grey matte.
	globalThis.createImageBitmap = async source => source.stackedColor !== undefined
		? { width: side ? 4 : 2, height: side ? 2 : 4, color: source.stackedColor, matte: source.stackedMatte, closed: false, close() { this.closed = true; } }
		: { width: source.width, height: source.height, pixels: pixelsOf.get( source ).slice(), closed: false, close() { this.closed = true; } };
	globalThis.document = { createElement: () => {

		const canvas = { width: 0, height: 0, store: null };
		const context = {
			drawImage( image ) {

				canvas.store = new Uint8ClampedArray( canvas.width * canvas.height * 4 );
				for ( let y = 0; y < canvas.height; y ++ ) for ( let x = 0; x < canvas.width; x ++ ) canvas.store.set( ( side ? x < 2 : y < 2 ) ? [ image.color, 80, 90, 255 ] : [ image.matte, image.matte, image.matte, 255 ], ( y * canvas.width + x ) * 4 );

			},
			getImageData( x, y, w, h ) {

				const data = new Uint8ClampedArray( w * h * 4 );
				for ( let row = 0; row < h; row ++ ) data.set( canvas.store.subarray( ( ( y + row ) * canvas.width + x ) * 4, ( ( y + row ) * canvas.width + x + w ) * 4 ), row * w * 4 );
				return { data, width: w, height: h };

			},
			putImageData( image ) { canvas.store = image.data.slice(); pixelsOf.set( canvas, canvas.store ); }
		};
		canvas.getContext = () => context;
		return canvas;

	} };
	globalThis.VideoDecoder = class {

		static async isConfigSupported() { return { supported: true }; }
		constructor( callbacks ) { this.callbacks = callbacks; this.state = 'unconfigured'; this.chunks = []; decoders.push( this ); }
		configure() { this.state = 'configured'; }
		decode( chunk ) { this.chunks.push( chunk ); }
		async flush() { for ( const chunk of this.chunks ) this.callbacks.output( { timestamp: chunk.timestamp, stackedColor: chunk.data[ 0 ], stackedMatte: chunk.data[ 1 ], close() {} } ); }
		close() { this.state = 'closed'; }

	};
	return { decoders };

}

test( 'stacked alpha texture turns the lower matte into the alpha channel of the picture', async () => {

	const { decoders } = installStackedDecoder();
	const { init, segments } = fragmentedVideo();
	const video = demuxFragmentedMp4( init, segments );
	const texture = await FrameSequenceTexture.fromStackedAlpha( video, { layout: { width: 2, height: 2, matteY: 2 }, fps: 10, frameCount: 4, maxCacheFrames: 2 } );
	assert.ok( texture.frameDecoder instanceof StackedAlphaFrameDecoder );
	assert.deepEqual( [ texture.image.width, texture.image.height, texture.totalFrames ], [ 2, 2, 4 ] );
	assert.deepEqual( Array.from( texture.frameDecoder.pixelCache.get( 0 ).data.slice( 0, 4 ) ), [ 10, 80, 90, 200 ] );
	await texture.setTime( 0.2 ); // presentation index 2 is sample 1 (timestamp 300000)... frame order: 0, 2, 1, 3
	assert.deepEqual( Array.from( texture.frameDecoder.pixelCache.get( 2 ).data.slice( 0, 4 ) ), [ 11, 80, 90, 201 ] );
	await texture.setTime( 0.1 );
	assert.deepEqual( Array.from( texture.frameDecoder.pixelCache.get( 1 ).data.slice( 0, 4 ) ), [ 12, 80, 90, 202 ] );
	texture.dispose();
	assert.ok( decoders.every( d => d.state === 'closed' ) );

} );

test( 'compression noise just above black in the matte is not kept as alpha', async () => {

	installStackedDecoder();
	const { init } = fragmentedVideo();
	const noisy = fragmentSegment( [ { data: [ 10, 2 ], duration: 100, cto: 0, key: true }, { data: [ 11, 5 ], duration: 100, cto: 0, key: false } ] );
	const texture = await FrameSequenceTexture.fromStackedAlpha( demuxFragmentedMp4( init, [ noisy ] ), { layout: { width: 2, height: 2, matteY: 2 }, fps: 10, frameCount: 2 } );
	assert.equal( texture.frameDecoder.pixelCache.get( 0 ).data[ 3 ], 0 );
	await texture.setTime( 0.1 );
	assert.equal( texture.frameDecoder.pixelCache.get( 1 ).data[ 3 ], 5 );
	texture.dispose();

} );

test( 'a matte placed beside the picture is read from its own column range', async () => {

	installStackedDecoder( { side: true } );
	const { init, segments } = fragmentedVideo( { width: 4, height: 2 } );
	const video = demuxFragmentedMp4( init, segments );
	const texture = await FrameSequenceTexture.fromStackedAlpha( video, { layout: { width: 2, height: 2, matteX: 2 }, fps: 10, frameCount: 4 } );
	assert.deepEqual( Array.from( texture.frameDecoder.pixelCache.get( 0 ).data.slice( 0, 8 ) ), [ 10, 80, 90, 200, 10, 80, 90, 200 ] );
	assert.deepEqual( [ texture.image.width, texture.image.height ], [ 2, 2 ] );
	texture.dispose();
	assert.throws( () => new StackedAlphaFrameDecoder( video, { layout: { width: 2, height: 2, matteX: 3 } } ), /does not fit/ );

} );

test( 'stacked layout must fit inside the decoded video', () => {

	const { init, segments } = fragmentedVideo();
	const video = demuxFragmentedMp4( init, segments );
	assert.throws( () => new StackedAlphaFrameDecoder( video, { layout: { width: 2, height: 3, matteY: 3 } } ), /does not fit/ );
	assert.throws( () => new StackedAlphaFrameDecoder( video, { layout: { width: 2, height: 3, matteY: 2 } } ), /overlap/ );

} );

const stream = ( overrides = {} ) => ( { type: 'hls-stacked-alpha', master: 'https://cdn.test/gh/r@t/v1/n/master.m3u8', manifest: 'a'.repeat( 64 ), width: 2, height: 2, matteY: 2, stackedHeight: 4, frames: 4, ...overrides } );

test( 'stream descriptions are validated', () => {

	assert.doesNotThrow( () => validateSibylStream( stream( { mirrors: [ 'https://raw.test/r/t/v1/n/' ] } ) ) );
	assert.doesNotThrow( () => validateSibylStream( stream( { matteX: 2, matteY: 0, stackedWidth: 4, stackedHeight: 2 } ) ) );
	assert.throws( () => validateSibylStream( stream( { matteX: 1, matteY: 0, stackedWidth: 4, stackedHeight: 2 } ) ), /beside/ );
	assert.throws( () => validateSibylStream( stream( { matteX: 3, matteY: 0, stackedWidth: 4, stackedHeight: 2 } ) ), /inside/ );
	assert.throws( () => validateSibylStream( stream( { type: 'hls' } ) ), /type/ );
	assert.throws( () => validateSibylStream( stream( { master: 'http://cdn.test/master.m3u8' } ) ), /https/ );
	assert.throws( () => validateSibylStream( stream( { manifest: 'abc' } ) ), /SHA-256/ );
	assert.throws( () => validateSibylStream( stream( { matteY: 1 } ) ), /layout/ );
	assert.throws( () => validateSibylStream( stream( { stackedHeight: 3 } ) ), /layout/ );
	assert.throws( () => validateSibylStream( stream( { frames: 0 } ) ), /frames/ );
	assert.throws( () => validateSibylStream( stream( { mirrors: [ 'https://raw.test/folder' ] } ) ), /mirrors/ );

} );

test( 'a release name resolves to renders/<name>/ of the default repository', () => {

	const { master, ...rest } = stream();
	const resolved = resolveSibylStream( { ...rest, release: 'actor' }, 'me/scenes' );
	assert.equal( resolved.master, 'https://cdn.jsdelivr.net/gh/me/scenes@actor/v1/renders/actor/master.m3u8' );
	assert.deepEqual( resolved.mirrors, [ 'https://raw.githubusercontent.com/me/scenes/actor/v1/renders/actor/' ] );
	assert.doesNotThrow( () => validateSibylStream( resolved ) );
	assert.equal( resolveSibylStream( { ...rest, release: 'actor', tag: 'actor/v3', repo: 'o/r' } ).master, 'https://cdn.jsdelivr.net/gh/o/r@actor/v3/renders/actor/master.m3u8' );
	assert.equal( resolveSibylStream( stream() ).master, master );
	assert.throws( () => resolveSibylStream( { ...rest, release: 'actor' } ), /repository/ );
	assert.throws( () => resolveSibylStream( { ...rest, release: 'actor', tag: 'other/v1' }, 'o/r' ), /tag/ );
	assert.throws( () => resolveSibylStream( { ...stream(), release: 'actor' }, 'o/r' ), /either/ );

} );

test( 'a plain hls stream (the plate) carries no matte and loads without a layout', async () => {

	const plain = ( overrides = {} ) => ( { type: 'hls', master: 'https://cdn.test/gh/r@t/v1/n/master.m3u8', manifest: 'a'.repeat( 64 ), width: 2, height: 4, frames: 4, ...overrides } );
	assert.doesNotThrow( () => validateSibylStream( plain() ) );
	assert.throws( () => validateSibylStream( plain( { matteY: 4 } ) ), /no matte/ );
	assert.throws( () => validateSibylStream( plain( { frames: 0 } ) ), /frames/ );
	const { files, pin } = release();
	const { video, layout } = await loadSibylStream( plain( { manifest: pin } ), { fetchImpl: server( files ).fetchImpl, retryDelayMs: 0 } );
	assert.equal( layout, null );
	assert.equal( video.presentationOrder.length, 4 );
	await assert.rejects( loadSibylStream( plain( { manifest: pin, height: 2 } ), { fetchImpl: server( files ).fetchImpl, retryDelayMs: 0 } ), /no 2x2 variant/ );

} );

test( 'release names, stream sizes and the published folder follow the hls.webcli.app layout under renders/', async () => {

	assert.equal( sibylReleaseName( 'IMG_0202', 'plate.mp4' ), 'img-0202-plate' );
	assert.equal( sibylReleaseName( 'IMG_0202', 'actors/actor_01.webm' ), 'img-0202-actor-01' );
	assert.deepEqual( sibylStreamSize( 1920, 1080 ), { width: 1920, height: 1080 }, 'the source resolution is kept' );
	assert.deepEqual( sibylStreamSize( 1080, 1920 ), { width: 1080, height: 1920 } );
	assert.deepEqual( sibylStreamSize( 1920, 1080, 1280 ), { width: 1280, height: 720 }, 'only scaled down when a cap is given' );
	const { width, height } = sibylStreamSize( 1921, 1081 );
	assert.ok( width % 2 === 0 && height % 2 === 0 && Math.abs( width / height - 1921 / 1081 ) < 0.002 );

	const { init, segments } = fragmentedVideo();
	const packaged = { init, segments: segments.map( ( data, i ) => ( { name: `seg0000${ i + 1 }.m4s`, data } ) ), playlist: '#EXTM3U\n', codec: codecFromAvcC( Uint8Array.of( 1, 100, 0, 32 ) ), bandwidth: 900, averageBandwidth: 800 };
	const out = await sibylReleaseFiles( 'img-0202-plate', { packaged, width: 2, height: 4, fps: 10 } );
	assert.deepEqual( out.files.map( file => file.path ).sort(), [
		'renders/img-0202-plate/4p10/index.m3u8', 'renders/img-0202-plate/4p10/init.mp4', 'renders/img-0202-plate/4p10/seg00001.m4s', 'renders/img-0202-plate/4p10/seg00002.m4s',
		'renders/img-0202-plate/files.sha256', 'renders/img-0202-plate/master.m3u8' ] );
	const manifest = out.files.find( file => file.path.endsWith( 'files.sha256' ) );
	assert.equal( out.manifest, sha( manifest.bytes ) );
	assert.match( new TextDecoder().decode( out.files.find( file => file.path.endsWith( 'master.m3u8' ) ).bytes ), /RESOLUTION=2x4.*\n4p10\/index\.m3u8/ );
	assert.match( new TextDecoder().decode( manifest.bytes ), new RegExp( `^${ sha( init ) }  4p10/init\\.mp4$`, 'm' ) );

	const pin = sibylStreamPin( { actor: true, release: 'img-0202-actor-01', tag: 'img-0202-actor-01/v1', repo: 'me/scenes', manifest: out.manifest, width: 1280, height: 720, frames: 795 } );
	assert.deepEqual( [ pin.type, pin.matteY, pin.stackedHeight ], [ 'hls-stacked-alpha', 720, 1440 ] );
	assert.equal( pin.master, 'https://cdn.jsdelivr.net/gh/me/scenes@img-0202-actor-01/v1/renders/img-0202-actor-01/master.m3u8' );
	const plate = sibylStreamPin( { actor: false, release: 'img-0202-plate', tag: 'img-0202-plate/v3', repo: 'me/scenes', manifest: out.manifest, width: 1280, height: 720, frames: 795 } );
	assert.deepEqual( [ plate.type, plate.stackedHeight, plate.master.includes( '@img-0202-plate/v3/' ) ], [ 'hls', undefined, true ] );

} );

test( 'parses files.sha256, picks only the exactly-sized variant, and requires fMP4 playlists', () => {

	assert.equal( parseFilesManifest( `${ 'b'.repeat( 64 ) }  1080p25/init.mp4\n` ).get( '1080p25/init.mp4' ), 'b'.repeat( 64 ) );
	assert.throws( () => parseFilesManifest( 'not a hash line' ), /sha256sum/ );
	const master = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=900,RESOLUTION=568x720\n720p25/index.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=3500,RESOLUTION=854x1080,CODECS="avc1.640020"\n1080p25/index.m3u8\n';
	assert.equal( chooseVariant( master, 'https://h/n/master.m3u8', 854, 1080 ).uri, 'https://h/n/1080p25/index.m3u8' );
	assert.throws( () => chooseVariant( master, 'https://h/n/master.m3u8', 854, 960 ), /no 854x960 variant/ );
	const media = '#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:4,\nseg00001.m4s\n#EXT-X-ENDLIST\n';
	assert.deepEqual( parseMediaPlaylist( media, 'https://h/n/1080p25/index.m3u8' ), { map: 'https://h/n/1080p25/init.mp4', segments: [ 'https://h/n/1080p25/seg00001.m4s' ] } );
	assert.throws( () => parseMediaPlaylist( '#EXTM3U\n#EXTINF:4,\nseg.ts\n', 'https://h/a/index.m3u8' ), /EXT-X-MAP/ );
	assert.throws( () => parseMediaPlaylist( '#EXTM3U\n#EXT-X-MAP:URI="i.mp4"\n#EXT-X-BYTERANGE:10@0\n#EXTINF:4,\ns.m4s\n', 'https://h/a/index.m3u8' ), /Byte-range/ );

} );

function release() {

	const { init, segments } = fragmentedVideo();
	const enc = new TextEncoder();
	const files = {
		'master.m3u8': enc.encode( '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=3500,RESOLUTION=2x4\n1080p25/index.m3u8\n' ),
		'1080p25/index.m3u8': enc.encode( '#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:0.4,\nseg00001.m4s\n#EXTINF:0.1,\nseg00002.m4s\n#EXT-X-ENDLIST\n' ),
		'1080p25/init.mp4': init, '1080p25/seg00001.m4s': segments[ 0 ], '1080p25/seg00002.m4s': segments[ 1 ]
	};
	const manifest = enc.encode( Object.entries( files ).map( ( [ path, bytes ] ) => `${ sha( bytes ) }  ${ path }\n` ).join( '' ) );
	return { files: { ...files, 'files.sha256': manifest }, pin: sha( manifest ) };

}

const server = ( files, { base = 'https://cdn.test/gh/r@t/v1/n/', failFirst = 0 } = {} ) => {

	const seen = [];
	let failures = failFirst;
	const fetchImpl = async url => {

		seen.push( url );
		const path = url.startsWith( base ) ? url.slice( base.length ) : null;
		if ( failures > 0 ) { failures --; return { ok: false, status: 404 }; }
		return path && files[ path ] ? { ok: true, status: 200, arrayBuffer: async () => files[ path ].slice().buffer } : { ok: false, status: 404 };

	};
	return { fetchImpl, seen };

};

test( 'loads a pinned release, checking every file against files.sha256', async () => {

	const { files, pin } = release();
	const { fetchImpl, seen } = server( files );
	const { video, layout } = await loadSibylStream( stream( { manifest: pin } ), { fetchImpl, retryDelayMs: 0 } );
	assert.deepEqual( layout, { width: 2, height: 2, matteX: 0, matteY: 2 } );
	assert.equal( video.presentationOrder.length, 4 );
	assert.deepEqual( seen.map( url => url.slice( 'https://cdn.test/gh/r@t/v1/n/'.length ) ).sort(), Object.keys( files ).sort() );

} );

test( 'refuses a republished manifest, a tampered segment, and a scene whose size disagrees', async () => {

	const { files, pin } = release();
	await assert.rejects( loadSibylStream( stream( { manifest: 'c'.repeat( 64 ) } ), { fetchImpl: server( files ).fetchImpl, retryDelayMs: 0 } ), /not the one this scene pins/ );
	const tampered = { ...files, '1080p25/seg00001.m4s': files[ '1080p25/seg00001.m4s' ].map( ( b, i, a ) => i === a.length - 1 ? b ^ 1 : b ) };
	await assert.rejects( loadSibylStream( stream( { manifest: pin } ), { fetchImpl: server( tampered ).fetchImpl, retryDelayMs: 0 } ), /seg00001\.m4s does not match files\.sha256/ );
	await assert.rejects( loadSibylStream( stream( { manifest: pin, frames: 5 } ), { fetchImpl: server( files ).fetchImpl, retryDelayMs: 0 } ), /expects 5/ );
	await assert.rejects( loadSibylStream( stream( { manifest: pin, stackedHeight: 5, matteY: 3 } ), { fetchImpl: server( files ).fetchImpl, retryDelayMs: 0 } ), /no 2x5 variant/ );

} );

test( 'retries a CDN that has not propagated a new tag yet, then falls back to a mirror', async () => {

	const { files, pin } = release();
	const retried = server( files, { failFirst: 2 } );
	await loadSibylStream( stream( { manifest: pin } ), { fetchImpl: retried.fetchImpl, retryDelayMs: 0 } );
	assert.equal( retried.seen[ 0 ], retried.seen[ 1 ] ); // same file asked again

	const mirrorBase = 'https://raw.test/r/t/v1/n/';
	const calls = [];
	const fetchImpl = async url => {

		calls.push( url );
		if ( url.startsWith( 'https://cdn.test/' ) ) return { ok: false, status: 404 };
		const path = url.slice( mirrorBase.length );
		return { ok: true, status: 200, arrayBuffer: async () => files[ path ].slice().buffer };

	};
	const { video } = await loadSibylStream( stream( { manifest: pin, mirrors: [ mirrorBase ] } ), { fetchImpl, retryDelayMs: 0 } );
	assert.equal( video.presentationOrder.length, 4 );
	assert.ok( calls.some( url => url.startsWith( mirrorBase ) ) );
	await assert.rejects( loadSibylStream( stream( { manifest: pin } ), { fetchImpl: async () => ( { ok: false, status: 404 } ), retryDelayMs: 0 } ), /HTTP 404/ );

} );
