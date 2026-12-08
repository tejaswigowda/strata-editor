// Builds a tiny fragmented MP4 (init + media segments) the way Strata's HLS packager lays one out.
const u16 = n => [ ( n >>> 8 ) & 255, n & 255 ];
const u32 = n => [ ( n >>> 24 ) & 255, ( n >>> 16 ) & 255, ( n >>> 8 ) & 255, n & 255 ];
const u64 = n => [ ...u32( 0 ), ...u32( n ) ];
const text = s => Array.from( s, c => c.charCodeAt( 0 ) );
const box = ( type, ...parts ) => { const body = parts.flat( Infinity ); return [ ...u32( body.length + 8 ), ...text( type ), ...body ]; };
const full = ( version = 0, flags = 0 ) => [ version, ( flags >>> 16 ) & 255, ( flags >>> 8 ) & 255, flags & 255 ];

export const KEY_FLAGS = 0x02000000, DELTA_FLAGS = 0x01010000;

export function fragmentedInit( { width = 2, height = 4, timescale = 1000, trackId = 1, mediaTime = null } = {} ) {

	const visual = Array( 78 ).fill( 0 );
	visual.splice( 6, 2, ...u16( 1 ) );
	visual.splice( 24, 4, ...u16( width ), ...u16( height ) );
	const avcC = box( 'avcC', [ 1, 0x64, 0, 0x20, 0xff, 0xe1, 0, 1, 0x67, 1, 0, 1, 0x68 ] );
	const stbl = box( 'stbl', box( 'stsd', full(), u32( 1 ), box( 'avc1', visual, avcC ) ), box( 'stts', full(), u32( 0 ) ), box( 'stsc', full(), u32( 0 ) ), box( 'stsz', full(), u32( 0 ), u32( 0 ) ), box( 'stco', full(), u32( 0 ) ) );
	const mdia = box( 'mdia', box( 'mdhd', full(), u32( 0 ), u32( 0 ), u32( timescale ), u32( 0 ) ), box( 'hdlr', full(), u32( 0 ), text( 'vide' ) ), box( 'minf', stbl ) );
	const edts = mediaTime === null ? [] : box( 'edts', box( 'elst', full(), u32( 1 ), u32( 1000 ), u32( mediaTime ), u16( 1 ), u16( 0 ) ) );
	const trak = box( 'trak', box( 'tkhd', full( 0, 3 ), u32( 0 ), u32( 0 ), u32( trackId ), u32( 0 ), u32( 0 ) ), edts, mdia );
	const trex = box( 'trex', full(), u32( trackId ), u32( 1 ), u32( 0 ), u32( 0 ), u32( 0 ) );
	return new Uint8Array( [ ...box( 'ftyp', text( 'isom' ), u32( 512 ), text( 'isom' ) ), ...box( 'moov', box( 'mvhd', full(), u32( 0 ), u32( 0 ), u32( 1000 ), u32( 0 ) ), trak, box( 'mvex', trex ) ) ] );

}

/** samples: [{ data: number[], duration, cto, key }] ; decodeTime is the tfdt of the first sample. */
export function fragmentSegment( samples, { decodeTime = 0, trackId = 1, tfdtVersion = 1 } = {} ) {

	const trunFlags = 0x1 | 0x100 | 0x200 | 0x400 | 0x800;
	const makeMoof = dataOffset => box( 'moof', box( 'mfhd', full(), u32( 1 ) ),
		box( 'traf', box( 'tfhd', full( 0, 0x20000 ), u32( trackId ) ), box( 'tfdt', full( tfdtVersion ), tfdtVersion ? u64( decodeTime ) : u32( decodeTime ) ),
			box( 'trun', full( 0, trunFlags ), u32( samples.length ), u32( dataOffset ), samples.map( s => [ ...u32( s.duration ), ...u32( s.data.length ), ...u32( s.key ? KEY_FLAGS : DELTA_FLAGS ), ...u32( s.cto ) ] ) ) ) );
	const moof = makeMoof( makeMoof( 0 ).length + 8 );
	return new Uint8Array( [ ...moof, ...box( 'mdat', samples.map( s => s.data ) ) ] );

}

/** Four frames in two segments: presentation order is sample 0, 2, 1, 3 (a B-frame style reorder). */
export function fragmentedVideo( options = {} ) {

	const init = fragmentedInit( options );
	const first = fragmentSegment( [ { data: [ 10, 200 ], duration: 100, cto: 0, key: true }, { data: [ 11, 201 ], duration: 100, cto: 200, key: false }, { data: [ 12, 202 ], duration: 100, cto: 0, key: false } ] );
	const second = fragmentSegment( [ { data: [ 13, 203 ], duration: 100, cto: 100, key: true } ], { decodeTime: 300, tfdtVersion: 0 } );
	return { init, segments: [ first, second ] };

}
