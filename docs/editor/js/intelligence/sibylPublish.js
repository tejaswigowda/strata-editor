import { demuxMp4, demuxWebMAlpha, demuxFragmentedMp4 } from './sibylVideo.js';
import { resolveSibylStream, SIBYL_RENDERS_DIR } from './sibylCore.js';
import { pickEncoderConfig } from '../export/ladder.js';
import { packageRendition, masterPlaylist } from '../export/fmp4.js';
import { frameTimestampUs, frameDurationUs } from '../export/frames.js';
import { addManifest } from '../export/filesManifest.js';
import { sha256Hex } from '../export/records.js';
import { planRelease, commitRelease } from '../export/releases.js';
import { SetValueCommand } from '../commands/SetValueCommand.js';
import { MultiCmdsCommand } from '../commands/MultiCmdsCommand.js';

// Publishes the media of an imported Sibyl shot as HLS releases in the scene's own Git repository, under renders/<release>/ (the layout
// hls.webcli.app writes: master.m3u8, files.sha256, <rung>/{init.mp4,index.m3u8,seg*.m4s}, tagged <release>/v<N>), then pins each asset to its
// release (see sibylStream.js). The plate is published as a plain H.264 stream; each transparent actor as one stream with its matte stacked under
// the picture, because H.264 has no alpha. Everything is encoded here, with WebCodecs, from the media kept in this browser.

const sleep = ms => new Promise( resolve => setTimeout( resolve, ms ) );
const KEY_SECONDS = 2;
const BITS_PER_PIXEL = { plate: 0.1, actor: 0.12 };

/** A release name for one asset of a shot: "IMG_0202" + "actors/actor_01.webm" -> "img-0202-actor-01" (lowercase words joined by "-", as render names are). */
export function sibylReleaseName( shot, asset ) {

	const stem = String( asset ).split( '/' ).pop().replace( /\.[^.]+$/, '' );
	return `${ shot }-${ stem }`.toLowerCase().replace( /[^a-z0-9]+/g, '-' ).replace( /^-+|-+$/g, '' );

}

/** The picture size of a stream: the source's own, the highest resolution there is, rounded to even sides (H.264). `maxSide` only ever scales it down, when asked to. */
export function sibylStreamSize( width, height, maxSide = Infinity ) {

	const scale = Math.min( 1, maxSide / Math.max( width, height ) );
	const even = value => Math.max( 2, Math.round( value / 2 ) * 2 );
	return { width: even( width * scale ), height: even( height * scale ) };

}

/** The files of one release folder: master.m3u8, files.sha256 and the rung. Returns { files: [{ path, bytes }], manifest: sha256 of files.sha256 }. */
export async function sibylReleaseFiles( release, { packaged, width, height, fps } ) {

	const folder = `${ SIBYL_RENDERS_DIR }/${ release }`;
	const rung = `${ height }p${ fps }`;
	const text = value => new TextEncoder().encode( value );
	const master = masterPlaylist( [ { name: rung, width, height, playlist: `${ rung }/index.m3u8`, codec: packaged.codec, bandwidth: packaged.bandwidth, averageBandwidth: packaged.averageBandwidth } ], fps );
	const set = { files: [
		{ path: `${ folder }/master.m3u8`, bytes: text( master ) },
		{ path: `${ folder }/${ rung }/index.m3u8`, bytes: text( packaged.playlist ) },
		{ path: `${ folder }/${ rung }/init.mp4`, bytes: packaged.init },
		...packaged.segments.map( segment => ( { path: `${ folder }/${ rung }/${ segment.name }`, bytes: segment.data } ) ),
	] };
	await addManifest( set, folder );
	const manifest = set.files.find( file => file.path === `${ folder }/files.sha256` );
	return { files: set.files, manifest: await sha256Hex( manifest.bytes ), folder };

}

/**
 * Decodes every frame of a demuxed video once, in order. onFrame( index, { image, alpha } ) is awaited; `image` is an ImageBitmap (the picture),
 * `alpha` the Uint8Array of the matte (one byte per pixel) for a transparent video, else null. Unlike FrameDecoder this never decodes a frame twice.
 */
export async function decodeSibylFrames( video, { alpha, onFrame, shouldCancel = () => false } ) {

	const { samples, presentationOrder, config } = video;
	const indexOf = new Map( presentationOrder.map( ( n, i ) => [ samples[ n ].timestamp, i ] ) );
	const total = presentationOrder.length;
	const pending = new Map();
	const work = [];
	let failure = null, next = 0, inflight = 0, delivered = Promise.resolve();
	const fail = error => { failure = failure || error; };
	const fresh = index => { if ( ! pending.has( index ) ) pending.set( index, { image: null, alpha: null } ); return pending.get( index ); };
	const drain = () => {

		for ( let entry = pending.get( next ); entry && entry.image && ( ! alpha || entry.alpha ); entry = pending.get( next ) ) {

			const index = next ++;
			pending.delete( index );
			inflight ++;
			delivered = delivered.then( () => failure ? null : onFrame( index, entry ) ).catch( fail ).then( () => { entry.image.close(); inflight --; } );

		}

	};
	const colorDecoder = new VideoDecoder( {
		output( frame ) {

			const index = indexOf.get( frame.timestamp );
			const conversion = index === undefined ? Promise.resolve( null ) : createImageBitmap( frame );
			frame.close();
			work.push( conversion.then( image => { if ( image ) { fresh( index ).image = image; drain(); } }, fail ) );

		},
		error: fail
	} );
	const alphaDecoder = alpha ? new VideoDecoder( {
		output( frame ) {

			work.push( ( async () => {

				try {

					const index = indexOf.get( frame.timestamp );
					const { codedWidth: width, codedHeight: height } = config;
					const data = new Uint8Array( frame.allocationSize() );
					const layout = await frame.copyTo( data );
					const plane = new Uint8Array( width * height );
					for ( let y = 0; y < height; y ++ ) plane.set( data.subarray( layout[ 0 ].offset + y * layout[ 0 ].stride, layout[ 0 ].offset + y * layout[ 0 ].stride + width ), y * width );
					if ( index !== undefined ) { fresh( index ).alpha = plane; drain(); }

				} catch ( error ) { fail( error ); } finally { frame.close(); }

			} )() );

		},
		error: fail
	} ) : null;
	try {

		const support = await VideoDecoder.isConfigSupported( config );
		if ( ! support.supported ) throw new Error( `This browser cannot decode ${ config.codec }; open Strata in Chrome to publish Sibyl media.` );
		colorDecoder.configure( config );
		alphaDecoder?.configure( config );
		for ( const sample of samples ) {

			if ( failure ) throw failure;
			if ( shouldCancel() ) throw new Error( 'Sibyl publish cancelled.' );
			colorDecoder.decode( new EncodedVideoChunk( { type: sample.key ? 'key' : 'delta', timestamp: sample.timestamp, duration: sample.duration, data: sample.data } ) );
			alphaDecoder?.decode( new EncodedVideoChunk( { type: sample.alphaKey ? 'key' : 'delta', timestamp: sample.timestamp, duration: sample.duration, data: sample.alphaData } ) );
			// bounded backpressure: decoded pictures wait as bitmaps, so only a few may be outstanding, whether waiting for their matte or for the encoder
			while ( ! failure && ( colorDecoder.decodeQueueSize > 8 || ( alphaDecoder && alphaDecoder.decodeQueueSize > 8 ) || pending.size + inflight > 12 ) ) await sleep( 1 );

		}
		await Promise.all( [ colorDecoder.flush(), alphaDecoder?.flush() ] );
		await Promise.all( work );
		await delivered;
		if ( failure ) throw failure;
		if ( next !== total ) throw new Error( `The decoder produced ${ next } of ${ total } frames.` );

	} finally {

		for ( const decoder of [ colorDecoder, alphaDecoder ] ) if ( decoder && decoder.state !== 'closed' ) decoder.close();
		await Promise.allSettled( work );
		await delivered;
		for ( const entry of pending.values() ) entry.image?.close();

	}

}

/** Draws one decoded frame into `ctx`: the picture at the top, and for an actor its matte (as grey) in the half below. */
export function drawSibylFrame( ctx, scratch, { image, alpha }, { width, height } ) {

	ctx.drawImage( image, 0, 0, width, height );
	if ( ! alpha ) return;
	const { width: sourceWidth, height: sourceHeight } = image;
	if ( scratch.canvas.width !== sourceWidth || scratch.canvas.height !== sourceHeight ) { scratch.canvas.width = sourceWidth; scratch.canvas.height = sourceHeight; }
	const grey = scratch.createImageData( sourceWidth, sourceHeight );
	for ( let i = 0, p = 0; i < alpha.length; i ++, p += 4 ) { grey.data[ p ] = grey.data[ p + 1 ] = grey.data[ p + 2 ] = alpha[ i ]; grey.data[ p + 3 ] = 255; }
	scratch.putImageData( grey, 0, 0 );
	ctx.drawImage( scratch.canvas, 0, height, width, height );

}

/**
 * Encodes one asset to a packaged H.264 rendition. A transparent actor is 'actor': the stream is width x 2*height with the matte below the picture.
 * @returns {{ packaged, width, height, stackedHeight, frames }}
 */
export async function encodeSibylAsset( bytes, { actor, info, onProgress = () => {}, shouldCancel = () => false } ) {

	if ( ! globalThis.VideoEncoder || ! globalThis.VideoDecoder || ! globalThis.VideoFrame ) throw new Error( 'Publishing Sibyl media needs WebCodecs (Chrome).' );
	const fps = info.fps;
	if ( ! Number.isInteger( fps ) || fps <= 0 ) throw new Error( `HLS publishing needs a whole-number frame rate; this shot is ${ fps } fps.` );
	const video = actor ? demuxWebMAlpha( bytes, { fps } ) : demuxMp4( bytes );
	const total = video.presentationOrder.length;
	if ( total !== info.frameCount ) throw new Error( `The media has ${ total } frames, the manifest says ${ info.frameCount }.` );
	const size = sibylStreamSize( video.config.codedWidth, video.config.codedHeight );
	const stackedHeight = actor ? size.height * 2 : size.height;
	const config = await pickEncoderConfig( { width: size.width, height: stackedHeight, fps, bitrate: Math.round( size.width * stackedHeight * fps * BITS_PER_PIXEL[ actor ? 'actor' : 'plate' ] ) } );
	const canvas = new OffscreenCanvas( size.width, stackedHeight );
	const ctx = canvas.getContext( '2d' );
	ctx.imageSmoothingQuality = 'high';
	const scratch = actor ? new OffscreenCanvas( 1, 1 ).getContext( '2d', { willReadFrequently: true } ) : null;
	const out = { samples: [], keyframes: [], avcC: null };
	let failure = null;
	const encoder = new VideoEncoder( {
		output( chunk, meta ) {

			try {

				const k = out.samples.length;
				if ( Math.abs( chunk.timestamp - frameTimestampUs( k, fps ) ) > 1 ) throw new Error( `encoded frame ${ k } has timestamp ${ chunk.timestamp } \u00b5s, expected ${ frameTimestampUs( k, fps ) } (dropped, repeated or reordered frame)` );
				const data = new Uint8Array( chunk.byteLength );
				chunk.copyTo( data );
				const description = meta && meta.decoderConfig && meta.decoderConfig.description;
				if ( description && ! out.avcC ) out.avcC = new Uint8Array( ArrayBuffer.isView( description ) ? description.buffer.slice( description.byteOffset, description.byteOffset + description.byteLength ) : description.slice( 0 ) );
				if ( chunk.type === 'key' ) out.keyframes.push( k );
				out.samples.push( data );

			} catch ( error ) { failure = failure || error; }

		},
		error: error => { failure = failure || error; }
	} );
	encoder.configure( config );
	try {

		await decodeSibylFrames( video, {
			alpha: actor,
			shouldCancel,
			async onFrame( index, entry ) {

				if ( failure ) throw failure;
				drawSibylFrame( ctx, scratch, entry, size );
				const frame = new VideoFrame( canvas, { timestamp: frameTimestampUs( index, fps ), duration: frameDurationUs( fps ) } );
				encoder.encode( frame, { keyFrame: index % ( fps * KEY_SECONDS ) === 0 } );
				frame.close();
				while ( encoder.encodeQueueSize > 8 ) await sleep( 1 );
				if ( index % 8 === 7 ) { onProgress( ( index + 1 ) / total ); await sleep( 0 ); }

			}
		} );
		await encoder.flush();

	} finally { if ( encoder.state !== 'closed' ) encoder.close(); }
	if ( failure ) throw failure;
	if ( out.samples.length !== total ) throw new Error( `${ out.samples.length } frames were encoded, expected ${ total }.` );
	if ( ! out.avcC ) throw new Error( 'The encoder gave no codec description.' );
	const packaged = packageRendition( { width: size.width, height: stackedHeight, fps, avcC: out.avcC, samples: out.samples, keyframes: out.keyframes } );
	// what gets published must read back as the same number of frames, from the segments as written
	const check = demuxFragmentedMp4( packaged.init, packaged.segments.map( segment => segment.data ) );
	if ( check.presentationOrder.length !== total ) throw new Error( `The packaged stream reads back as ${ check.presentationOrder.length } frames, expected ${ total }.` );
	return { packaged, width: size.width, height: size.height, stackedHeight, frames: total };

}

/** The stream description pinned on an asset once its release is published. */
export function sibylStreamPin( { actor, release, tag, repo, manifest, width, height, frames } ) {

	const version = String( tag ).split( '/' ).pop();
	const stream = actor ? { type: 'hls-stacked-alpha', release, tag: version, manifest, width, height, matteY: height, stackedHeight: height * 2, frames } : { type: 'hls', release, tag: version, manifest, width, height, frames };
	return resolveSibylStream( stream, repo );

}

/**
 * Publishes every asset of a Sibyl shot that has no stream yet, into the repository the Git tab is set to (renders/<shot>-<asset>/, tagged <release>/v<N>), then pins them
 * as one undoable edit. Needs a token in the Git tab. Resolves { published: [{ asset, tag, repo }], skipped?: reason }.
 */
export async function publishSibylShot( editor, root, { onProgress = () => {}, log = () => {}, shouldCancel = () => false } = {} ) {

	const data = root?.userData?.sibyl;
	if ( ! data?.assets ) throw new Error( 'publishSibyl needs a Sibyl shot group.' );
	if ( typeof document === 'undefined' || typeof localStorage === 'undefined' ) return { published: [], skipped: 'publishing runs in the browser' };
	const { githubApi, publishSource } = await import( '../Menubar.Git.js' );
	const source = publishSource();
	if ( ! source ) return { published: [], skipped: 'no repository is set in the Git tab' };
	if ( ! source.hasToken ) return { published: [], skipped: 'no token is set in the Git tab' };
	const { loadSibylMedia } = await import( './sibylImport.js' );
	const shot = root.name.replace( /^shot_/, '' );
	const assets = Object.keys( data.assets ).filter( asset => ! data.assets[ asset ].stream );
	const api = githubApi();
	const streams = {};
	const published = [];
	for ( const [ n, asset ] of assets.entries() ) {

		const actor = asset !== 'plate.mp4';
		const release = sibylReleaseName( shot, asset );
		const part = ( fraction, label ) => onProgress( ( n + fraction ) / assets.length, `${ release } (${ n + 1 }/${ assets.length }): ${ label }` );
		part( 0, 'reading the imported media' );
		const bytes = await loadSibylMedia( data.assets[ asset ] );
		const encoded = await encodeSibylAsset( bytes, { actor, info: data.info, shouldCancel, onProgress: fraction => part( fraction * 0.8, 'encoding' ) } );
		const { files, manifest, folder } = await sibylReleaseFiles( release, { packaged: encoded.packaged, width: encoded.width, height: encoded.stackedHeight, fps: data.info.fps } );
		const plan = await planRelease( api, { repo: source.repo, slug: release, branch: source.branch, sceneRepo: source.repo, allowSceneRepo: true, folder } );
		const result = await commitRelease( api, plan, { files, message: `Publish ${ plan.tag } (Sibyl ${ shot })`, onProgress: ( fraction, label ) => part( 0.8 + fraction * 0.2, label ) } );
		streams[ asset ] = sibylStreamPin( { actor, release, tag: plan.tag, repo: source.repo, manifest, width: encoded.width, height: encoded.height, frames: encoded.frames } );
		published.push( { asset, tag: plan.tag, repo: source.repo, commit: result.commit.sha } );
		log( `Sibyl: published ${ asset } as ${ source.repo }@${ plan.tag } (${ folder }/)` );

	}
	if ( published.length && ! editor.scene.getObjectById( root.id ) ) log( 'Sibyl: the shot was removed while its media uploaded, so the streams are published but not pinned.' );
	else if ( published.length ) {

		// one undoable edit pins them all; re-read the group's data now, since the user may have edited it while this ran
		const current = JSON.parse( JSON.stringify( root.userData ) );
		for ( const [ asset, stream ] of Object.entries( streams ) ) if ( current.sibyl.assets[ asset ] ) current.sibyl.assets[ asset ].stream = stream;
		const command = new MultiCmdsCommand( editor, [ new SetValueCommand( editor, root, 'userData', current ) ] );
		command.name = 'Sibyl HLS streams';
		editor.execute( command );

	}
	return { published };

}
