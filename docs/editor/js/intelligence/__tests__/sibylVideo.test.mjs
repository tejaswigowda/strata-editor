import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { demuxMp4, demuxWebMAlpha, FrameDecoder, FrameSequenceTexture } from '../sibylVideo.js';

const u16 = ( n ) => [ ( n >>> 8 ) & 255, n & 255 ];
const u32 = ( n ) => [ ( n >>> 24 ) & 255, ( n >>> 16 ) & 255, ( n >>> 8 ) & 255, n & 255 ];
const u64 = ( n ) => [ ...u32( 0 ), ...u32( n ) ];
const text = ( s ) => Array.from( s, ( c ) => c.charCodeAt( 0 ) );
const box = ( type, ...parts ) => {
	const body = parts.flat();
	return [ ...u32( body.length + 8 ), ...text( type ), ...body ];
};
const full = ( version = 0 ) => [ version, 0, 0, 0 ];
const entries = ( rows ) => [ ...u32( rows.length ), ...rows.flat() ];

function fixture( { co64 = false, badTiming = false, badOffset = false, edit = false, noSync = false, noCtts = false, variable = false } = {} ) {

	const mdat = box( 'mdat', variable ? [ 11, 12, 13, 99, 14 ] : [ 11, 12, 13, 14 ] );
	const visual = Array( 78 ).fill( 0 );
	visual.splice( 6, 2, ...u16( 1 ) );
	visual.splice( 24, 4, ...u16( 16 ), ...u16( 9 ) );
	const avcC = box( 'avcC', [ 1, 0x64, 0, 0x1f, 0xff, 0xe1, 0, 1, 0x67, 1, 0, 1, 0x68 ] );
	const stsd = box( 'stsd', full(), u32( 1 ), box( 'avc1', visual, avcC ) );
	const stts = box( 'stts', full(), entries( [ [ ...u32( badTiming ? 3 : 4 ), ...u32( 100 ) ] ] ) );
	const ctts = noCtts ? [] : box( 'ctts', full( 1 ), entries( [ [ ...u32( 1 ), ...u32( 0 ) ], [ ...u32( 1 ), ...u32( 100 ) ], [ ...u32( 1 ), ...u32( - 100 ) ], [ ...u32( 1 ), ...u32( 0 ) ] ] ) );
	const stss = noSync ? [] : box( 'stss', full(), entries( [ u32( 1 ), u32( 4 ) ] ) );
	const stsc = box( 'stsc', full(), entries( variable ? [ [ ...u32( 1 ), ...u32( 1 ), ...u32( 1 ) ], [ ...u32( 2 ), ...u32( 3 ), ...u32( 1 ) ] ] : [ [ ...u32( 1 ), ...u32( 2 ), ...u32( 1 ) ] ] ) );
	const stsz = box( 'stsz', full(), u32( variable ? 0 : 1 ), u32( 4 ), variable ? [ ...u32( 1 ), ...u32( 1 ), ...u32( 2 ), ...u32( 1 ) ] : [] );
	const offsets = [ badOffset ? 0 : 8, variable ? 9 : 10 ];
	const chunkBox = box( co64 ? 'co64' : 'stco', full(), entries( offsets.map( co64 ? u64 : u32 ) ) );
	const stbl = box( 'stbl', stsd, stts, ctts, stss, stsc, stsz, chunkBox );
	const mdhd = box( 'mdhd', full(), u32( 0 ), u32( 0 ), u32( 1000 ), u32( 400 ) );
	const hdlr = box( 'hdlr', full(), u32( 0 ), text( 'vide' ) );
	const mdia = box( 'mdia', mdhd, hdlr, box( 'minf', stbl ) );
	const edts = edit ? box( 'edts', box( 'elst', full(), u32( 1 ), u32( 300 ), u32( 100 ), u16( 1 ), u16( 0 ) ) ) : [];
	const mvhd = box( 'mvhd', full(), u32( 0 ), u32( 0 ), u32( 1000 ), u32( 400 ) );
	return new Uint8Array( [ ...mdat, ...box( 'moov', mvhd, box( 'trak', edts, mdia ) ) ] );

}

const saved = { VideoDecoder: globalThis.VideoDecoder, EncodedVideoChunk: globalThis.EncodedVideoChunk, createImageBitmap: globalThis.createImageBitmap, document: globalThis.document };
afterEach( () => { for ( const [ key, value ] of Object.entries( saved ) ) { if ( value === undefined ) delete globalThis[ key ]; else globalThis[ key ] = value; } } );

function installDecoder() {

	const bitmaps = [], decoders = [];
	globalThis.EncodedVideoChunk = class { constructor( init ) { Object.assign( this, init ); } };
	globalThis.createImageBitmap = async ( frame ) => {

		const bitmap = { timestamp: frame.timestamp, closed: false, close() { assert.equal( this.closed, false ); this.closed = true; } };
		bitmaps.push( bitmap ); return bitmap;

	};
	globalThis.VideoDecoder = class {

		static async isConfigSupported() { return { supported: true }; }
		constructor( callbacks ) { this.callbacks = callbacks; this.state = 'unconfigured'; this.chunks = []; decoders.push( this ); }
		configure() { this.state = 'configured'; }
		decode( chunk ) { this.chunks.push( chunk ); }
		async flush() {

			for ( const chunk of [ ...this.chunks ].sort( ( a, b ) => a.timestamp - b.timestamp ) ) {

				this.callbacks.output( { timestamp: chunk.timestamp, close() {} } );

			}

		}
		close() { this.state = 'closed'; }

	};
	return { bitmaps, decoders };

}

test( 'demuxes AVC samples in decode order with signed composition times and sync flags', () => {

	for ( const co64 of [ false, true ] ) {

		const video = demuxMp4( fixture( { co64 } ) );
		assert.equal( video.config.codec, 'avc1.64001f' );
		assert.deepEqual( [ video.config.codedWidth, video.config.codedHeight ], [ 16, 9 ] );
		assert.deepEqual( video.samples.map( ( s ) => s.timestamp ), [ 0, 200000, 100000, 300000 ] );
		assert.deepEqual( video.samples.map( ( s ) => s.duration ), [ 100000, 100000, 100000, 100000 ] );
		assert.deepEqual( video.samples.map( ( s ) => s.key ), [ true, false, false, true ] );
		assert.deepEqual( video.samples.map( ( s ) => s.data[ 0 ] ), [ 11, 12, 13, 14 ] );
		assert.deepEqual( video.presentationOrder, [ 0, 2, 1, 3 ] );

	}
	assert.ok( demuxMp4( fixture( { noSync: true } ) ).samples.every( ( s ) => s.key ) );

} );

test( 'supports variable sample sizes, changing chunk mappings, and absent ctts', () => {

	const video = demuxMp4( fixture( { variable: true, noCtts: true } ) );
	assert.deepEqual( video.samples.map( ( s ) => Array.from( s.data ) ), [ [ 11 ], [ 12 ], [ 13, 99 ], [ 14 ] ] );
	assert.deepEqual( video.samples.map( ( s ) => s.timestamp ), [ 0, 100000, 200000, 300000 ] );
	assert.deepEqual( video.presentationOrder, [ 0, 1, 2, 3 ] );

} );

test( 'applies a single media edit without changing media timestamps', () => {

	const video = demuxMp4( fixture( { edit: true } ) );
	assert.deepEqual( video.presentationOrder, [ 2, 1, 3 ] );
	assert.deepEqual( video.presentationOrder.map( ( i ) => video.samples[ i ].timestamp ), [ 100000, 200000, 300000 ] );

} );

test( 'rejects malformed or unsupported MP4 tables', () => {

	assert.throws( () => demuxMp4( fixture( { badTiming: true } ) ), /stts sample count mismatch/ );
	assert.throws( () => demuxMp4( fixture( { badOffset: true } ) ), /outside mdat/ );
	assert.throws( () => demuxMp4( fixture().subarray( 0, 20 ) ), /invalid moov box size/ );
	const bytes = fixture();
	const avc1 = Buffer.from( bytes ).indexOf( 'avc1' ); bytes.set( text( 'hev1' ), avc1 );
	assert.throws( () => demuxMp4( bytes ), /only avc1 H.264/ );

} );

test( 'random and sequential requests decode from sync samples, retain a bounded LRU, and close resources', async () => {

	const { bitmaps, decoders } = installDecoder();
	const decoder = new FrameDecoder( demuxMp4( fixture() ), { cacheSize: 2 } );
	const frame = await decoder.getFrame( 1 );
	assert.equal( frame.timestamp, 100000 );
	assert.deepEqual( decoders[ 0 ].chunks.map( ( c ) => [ c.type, c.timestamp ] ), [ [ 'key', 0 ], [ 'delta', 200000 ], [ 'delta', 100000 ] ] );
	assert.equal( decoders[ 0 ].state, 'closed' );
	assert.equal( decoder.cache.size, 2 );
	assert.equal( await decoder.getFrame( 1 ), frame );
	await decoder.getFrame( 3 );
	assert.deepEqual( decoders[ 1 ].chunks.map( ( c ) => c.timestamp ), [ 300000 ] );
	assert.equal( decoder.cache.size, 2 );
	assert.ok( bitmaps.some( ( b ) => b.closed ) );
	decoder.close();
	assert.ok( bitmaps.every( ( b ) => b.closed ) );
	await assert.rejects( decoder.getFrame( 0 ), /closed/ );
	await assert.rejects( decoder.getFrame( 4 ), /out of range/ );

} );

test( 'rejects missing APIs and unsupported decoder configurations', async () => {

	delete globalThis.VideoDecoder;
	const video = demuxMp4( fixture() );
	const decoder = new FrameDecoder( video );
	await assert.rejects( decoder.getFrame( 0 ), /WebCodecs/ );
	installDecoder();
	globalThis.VideoDecoder.isConfigSupported = async () => ( { supported: false } );
	await assert.rejects( decoder.getFrame( 0 ), /Unsupported video decoder configuration/ );
	decoder.close();

} );

test( 'texture clamps floor-based frame selection and exposes awaitable drawing', async () => {

	installDecoder();
	const drawn = [];
	globalThis.document = { createElement: () => ( { width: 0, height: 0, getContext: () => ( { clearRect() {}, drawImage( bitmap ) { drawn.push( bitmap.timestamp ); } } ) } ) };
	assert.throws( () => FrameSequenceTexture.fromMP4( fixture(), { fps: 10, frameCount: 3 } ), /frameCount does not match/ );
	const texture = FrameSequenceTexture.fromMP4( fixture(), { fps: 10, frameCount: 4, maxCacheFrames: 2 } );
	assert.deepEqual( [ texture.width, texture.height, texture.totalFrames ], [ 16, 9, 4 ] );
	assert.equal( await texture.selectFrame( - 5 ), 0 );
	assert.equal( await texture.setTime( 0.1999999999 ), undefined );
	assert.equal( ( await texture.frameAt( 0.1 ) ).timestamp, 100000 );
	assert.equal( await texture.selectFrame( 100 ), 3 );
	assert.deepEqual( drawn, [ 0, 200000, 300000 ] );
	assert.ok( texture.frameDecoder.cache.size <= 2 );
	await assert.rejects( texture.selectFrame( NaN ), /finite/ );
	texture.dispose();
	await assert.rejects( texture.selectFrame( 0 ), /disposed/ );
	await assert.rejects( texture.frameAt( 0 ), /disposed/ );

} );

test( 'failed decoding closes resources and does not retain partial bitmaps', async () => {

	const { bitmaps, decoders } = installDecoder();
	globalThis.VideoDecoder.prototype.flush = async function () {

		this.callbacks.output( { timestamp: this.chunks[ 0 ].timestamp, close() {} } );
		throw new Error( 'decode failed' );

	};
	const decoder = new FrameDecoder( demuxMp4( fixture() ) );
	await assert.rejects( decoder.getFrame( 1 ), /decode failed/ );
	assert.equal( decoders[ 0 ].state, 'closed' );
	assert.equal( decoder.cache.size, 0 );
	assert.ok( bitmaps.every( ( b ) => b.closed ) );
	decoder.close();

} );

test( 'closing during a bitmap conversion releases the result and rejects the request', async () => {

	const { decoders } = installDecoder();
	let complete, conversionStarted;
	const started = new Promise( ( resolve ) => { conversionStarted = resolve; } );
	const bitmap = { closed: false, close() { this.closed = true; } };
	globalThis.createImageBitmap = () => {

		conversionStarted();
		return new Promise( ( resolve ) => { complete = resolve; } );

	};
	const decoder = new FrameDecoder( demuxMp4( fixture() ) );
	const request = decoder.getFrame( 3 );
	await started;
	decoder.close();
	complete( bitmap );
	await assert.rejects( request, /closed/ );
	assert.equal( bitmap.closed, true );
	assert.equal( decoders[ 0 ].state, 'closed' );
	assert.equal( decoder.cache.size, 0 );

} );

function ebml( id, ...parts ) {

	const body = parts.flat();
	const size = body.length < 127 ? [ 0x80 | body.length ] : [ 0x40 | ( body.length >> 8 ), body.length & 255 ];
	return [ ...id, ...size, ...body ];

}

function alphaFixture( { codec = 'V_VP9', missingAlpha = false, laced = false, alphaMode = 1 } = {} ) {

	const key = codec === 'V_VP8' ? [ 0, 0, 0, 0x9d, 1, 0x2a, 0, 0, 0, 0 ] : [ 0x82, 0 ];
	const delta = codec === 'V_VP8' ? [ 1, 0, 0, 0 ] : [ 0x86, 0 ];
	const track = ebml( [ 0xae ],
		ebml( [ 0xd7 ], [ 1 ] ), ebml( [ 0x83 ], [ 1 ] ), ebml( [ 0x86 ], text( codec ) ),
		ebml( [ 0xe0 ], ebml( [ 0xb0 ], [ 2 ] ), ebml( [ 0xba ], [ 2 ] ), ebml( [ 0x53, 0xc0 ], [ alphaMode ] ) )
	);
	const groups = [ 0, 1, 2 ].map( ( i ) => {

		const color = [ ... ( i === 0 ? key : delta ) ]; color[ color.length - 1 ] = 20 + i;
		const alpha = [ ... ( i <= 1 ? key : delta ) ]; alpha[ alpha.length - 1 ] = 50 + i;
		const block = ebml( [ 0xa1 ], [ 0x81, 0, i * 40, laced ? 2 : 0 ], color );
		const additions = missingAlpha && i === 1 ? [] : ebml( [ 0x75, 0xa1 ], ebml( [ 0xa6 ], ebml( [ 0xa5 ], alpha ) ) );
		return ebml( [ 0xa0 ], block, additions );

	} );
	return new Uint8Array( [
		...ebml( [ 0x1a, 0x45, 0xdf, 0xa3 ], ebml( [ 0x42, 0x82 ], text( 'webm' ) ) ),
		...ebml( [ 0x18, 0x53, 0x80, 0x67 ],
			ebml( [ 0x15, 0x49, 0xa9, 0x66 ], ebml( [ 0x2a, 0xd7, 0xb1 ], [ 0x0f, 0x42, 0x40 ] ) ),
			ebml( [ 0x16, 0x54, 0xae, 0x6b ], track ),
			ebml( [ 0x1f, 0x43, 0xb6, 0x75 ], ebml( [ 0xe7 ], [ 0 ] ), groups.flat() )
		)
	] );

}

function installAlphaDecoder() {

	const decoders = [], bitmaps = [];
	const bitmap = ( props ) => {

		const value = { ...props, closed: false, close() { assert.equal( this.closed, false ); this.closed = true; } };
		bitmaps.push( value ); return value;

	};
	globalThis.document = { createElement: () => {

		const canvas = { width: 0, height: 0, pixels: null };
		const context = {
			drawImage( image ) {

				canvas.pixels = new Uint8ClampedArray( canvas.width * canvas.height * 4 );
				for ( let i = 0; i < canvas.pixels.length; i += 4 ) canvas.pixels.set( [ image.color, 80, 90, 255 ], i );

			},
			getImageData() { return { data: canvas.pixels.slice() }; },
			putImageData( image ) { canvas.pixels = image.data.slice(); }
		};
		canvas.getContext = () => context;
		return canvas;

	} };
	globalThis.EncodedVideoChunk = class { constructor( init ) { Object.assign( this, init ); } };
	globalThis.createImageBitmap = async ( source ) => source.pixels ? bitmap( { pixels: source.pixels.slice() } ) : bitmap( { color: source.color } );
	globalThis.VideoDecoder = class {

		static async isConfigSupported() { return { supported: true }; }
		constructor( callbacks ) { this.callbacks = callbacks; this.state = 'unconfigured'; this.chunks = []; decoders.push( this ); }
		configure() { this.state = 'configured'; }
		decode( chunk ) { this.chunks.push( chunk ); }
		async flush() {

			for ( const chunk of this.chunks ) {

				const value = chunk.data[ chunk.data.length - 1 ];
				this.callbacks.output( {
					timestamp: chunk.timestamp, color: value, format: 'I420', visibleRect: { width: 2, height: 2 },
					allocationSize() { return 7; },
					async copyTo( data ) { data.set( [ 0, 0, value, 0, 255, value, 0 ] ); return [ { offset: 1, stride: 3 } ]; },
					close() {}
				} );

			}

		}
		close() { this.state = 'closed'; }

	};
	return { decoders, bitmaps };

}

test( 'demuxes VP9 and VP8 alpha blocks with independent sync points', () => {

	for ( const codec of [ 'V_VP9', 'V_VP8' ] ) {

		const video = demuxWebMAlpha( alphaFixture( { codec } ), { fps: 25 } );
		assert.equal( video.config.codec, codec === 'V_VP9' ? 'vp09.00.10.08' : 'vp8' );
		assert.deepEqual( video.samples.map( ( s ) => s.timestamp ), [ 0, 40000, 80000 ] );
		assert.deepEqual( video.samples.map( ( s ) => s.key ), [ true, false, false ] );
		assert.deepEqual( video.samples.map( ( s ) => s.alphaKey ), [ true, true, false ] );

	}

} );

test( 'rejects malformed, non-alpha, laced or non-CFR WebM', () => {

	assert.throws( () => demuxWebMAlpha( alphaFixture( { missingAlpha: true } ), { fps: 25 } ), /BlockAdditions/ );
	assert.throws( () => demuxWebMAlpha( alphaFixture( { alphaMode: 0 } ), { fps: 25 } ), /AlphaMode/ );
	assert.throws( () => demuxWebMAlpha( alphaFixture( { laced: true } ), { fps: 25 } ), /laced/ );
	assert.throws( () => demuxWebMAlpha( alphaFixture(), { fps: 30 } ), /constant fps/ );
	assert.throws( () => demuxWebMAlpha( alphaFixture().subarray( 0, 20 ), { fps: 25 } ), /truncated/ );

} );

test( 'alpha texture preflights and composites both streams with bounded, seekable pixel cache', async () => {

	const { decoders, bitmaps } = installAlphaDecoder();
	const texture = await FrameSequenceTexture.fromWebMAlpha( alphaFixture(), { fps: 25, frameCount: 3, maxCacheFrames: 1 } );
	assert.deepEqual( [ texture.width, texture.height, texture.totalFrames ], [ 2, 2, 3 ] );
	assert.deepEqual( Array.from( texture.context.getImageData().data ), [ 20, 80, 90, 0, 20, 80, 90, 50, 20, 80, 90, 255, 20, 80, 90, 50 ] );
	await texture.setTime( 2 / 25 );
	assert.deepEqual( Array.from( texture.context.getImageData().data ), [ 22, 80, 90, 0, 22, 80, 90, 52, 22, 80, 90, 255, 22, 80, 90, 52 ] );
	assert.deepEqual( decoders[ 2 ].chunks.map( ( c ) => c.timestamp ), [ 0, 40000, 80000 ] );
	assert.deepEqual( decoders[ 3 ].chunks.map( ( c ) => c.timestamp ), [ 40000, 80000 ] );
	assert.equal( texture.frameDecoder.cache.size, 1 );
	assert.equal( texture.frameDecoder.pixelCache.size, 1 );
	await texture.setTime( 0 );
	assert.deepEqual( Array.from( texture.context.getImageData().data ), [ 20, 80, 90, 0, 20, 80, 90, 50, 20, 80, 90, 255, 20, 80, 90, 50 ] );
	texture.dispose();
	assert.ok( decoders.every( ( d ) => d.state === 'closed' ) );
	assert.ok( bitmaps.every( ( b ) => b.closed ) );
	assert.equal( texture.frameDecoder.pixelCache.size, 0 );

} );

test( 'alpha factory rejects frame count and unsupported browser codecs', async () => {

	installAlphaDecoder();
	await assert.rejects( FrameSequenceTexture.fromWebMAlpha( alphaFixture(), { fps: 25, frameCount: 2 } ), /frameCount does not match/ );
	globalThis.VideoDecoder.isConfigSupported = async () => ( { supported: false } );
	await assert.rejects( FrameSequenceTexture.fromWebMAlpha( alphaFixture(), { fps: 25 } ), /Unsupported alpha video decoder configuration/ );

} );

test( 'alpha factory rejects unreadable alpha frames and closes both decoders', async () => {

	const { decoders, bitmaps } = installAlphaDecoder();
	const flush = globalThis.VideoDecoder.prototype.flush;
	globalThis.VideoDecoder.prototype.flush = async function () {

		if ( this === decoders[ 1 ] ) {

			this.callbacks.output( { timestamp: 0, format: null, visibleRect: { width: 2, height: 2 }, close() {} } );

		} else {

			await flush.call( this );

		}

	};
	await assert.rejects( FrameSequenceTexture.fromWebMAlpha( alphaFixture(), { fps: 25 } ), /Unsupported alpha frame pixel format/ );
	assert.ok( decoders.every( ( d ) => d.state === 'closed' ) );
	assert.ok( bitmaps.every( ( b ) => b.closed ) );

} );
