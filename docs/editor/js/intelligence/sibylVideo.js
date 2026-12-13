import { CanvasTexture } from '../../../build/three.module.js';

// This module supports non-fragmented AVC tracks with one sample description.
// Timestamps returned by demuxMp4 are media presentation timestamps in microseconds.
const fail = ( message ) => { throw new Error( `Unsupported or malformed MP4: ${ message }` ); };

function boxes( bytes, start, end ) {

	const view = new DataView( bytes.buffer, bytes.byteOffset, bytes.byteLength );
	const result = [];
	for ( let p = start; p < end; ) {

		if ( end - p < 8 ) fail( 'truncated box header' );
		let size = view.getUint32( p );
		const type = String.fromCharCode( ...bytes.subarray( p + 4, p + 8 ) );
		let header = 8;
		if ( size === 1 ) {

			if ( end - p < 16 ) fail( `truncated ${ type } box` );
			const n = view.getBigUint64( p + 8 );
			if ( n > BigInt( Number.MAX_SAFE_INTEGER ) ) fail( `${ type } box too large` );
			size = Number( n ); header = 16;

		} else if ( size === 0 ) size = end - p;
		if ( size < header || size > end - p ) fail( `invalid ${ type } box size` );
		result.push( { type, start: p + header, end: p + size, offset: p } );
		p += size;

	}
	return result;

}

function one( list, type, optional = false ) {

	const matches = list.filter( ( box ) => box.type === type );
	if ( matches.length > 1 || ( ! optional && matches.length !== 1 ) ) fail( `expected ${ optional ? 'at most one' : 'one' } ${ type } box` );
	return matches[ 0 ];

}

function need( box, offset, length ) {

	if ( offset < 0 || length < 0 || offset + length > box.end - box.start ) fail( `truncated ${ box.type }` );

}

function table( view, box, entrySize, read ) {

	need( box, 0, 8 );
	if ( view.getUint8( box.start ) !== 0 && ! ( box.type === 'ctts' && view.getUint8( box.start ) === 1 ) ) fail( `unknown ${ box.type } version` );
	const count = view.getUint32( box.start + 4 );
	need( box, 8, count * entrySize );
	return Array.from( { length: count }, ( _, i ) => read( box.start + 8 + i * entrySize ) );

}

/** The AVC decoder configuration of a track's single avc1 sample description (a stsd box). */
function readAvcSampleEntry( bytes, view, stsd ) {

	need( stsd, 0, 8 );
	if ( bytes[ stsd.start ] !== 0 ) fail( 'unknown stsd version' );
	if ( view.getUint32( stsd.start + 4 ) !== 1 ) fail( 'exactly one AVC sample description is required' );
	const descriptions = boxes( bytes, stsd.start + 8, stsd.end );
	if ( descriptions.length !== 1 || descriptions[ 0 ].type !== 'avc1' ) fail( 'only avc1 H.264 video is supported' );
	const desc = descriptions[ 0 ];
	need( desc, 0, 78 );
	if ( view.getUint16( desc.start + 6 ) !== 1 ) fail( 'external or invalid sample data reference' );
	const width = view.getUint16( desc.start + 24 ), height = view.getUint16( desc.start + 26 );
	if ( ! width || ! height ) fail( 'invalid AVC dimensions' );
	const avcC = one( boxes( bytes, desc.start + 78, desc.end ), 'avcC' );
	need( avcC, 0, 7 );
	const configBytes = bytes.slice( avcC.start, avcC.end );
	if ( configBytes[ 0 ] !== 1 || ( configBytes[ 4 ] & 3 ) === 2 ) fail( 'invalid avcC configuration' );
	let cp = 6;
	const readParameterSets = ( count ) => {

		if ( ! count ) fail( 'avcC requires SPS and PPS' );
		for ( let i = 0; i < count; i ++ ) {

			if ( cp + 2 > configBytes.length ) fail( 'truncated avcC parameter set' );
			const length = configBytes[ cp ] * 256 + configBytes[ cp + 1 ]; cp += 2;
			if ( ! length || cp + length > configBytes.length ) fail( 'invalid avcC parameter set' );
			cp += length;

		}

	};
	readParameterSets( configBytes[ 5 ] & 31 );
	if ( cp >= configBytes.length ) fail( 'truncated avcC PPS count' );
	readParameterSets( configBytes[ cp ++ ] );
	const codec = `avc1.${ Array.from( configBytes.subarray( 1, 4 ), ( b ) => b.toString( 16 ).padStart( 2, '0' ) ).join( '' ) }`;
	return { codec, codedWidth: width, codedHeight: height, description: configBytes };

}

/** Parse an ArrayBuffer or byte view into AVC decoder configuration and decode-order samples. */
export function demuxMp4( input ) {

	if ( ! ( input instanceof ArrayBuffer ) && ! ArrayBuffer.isView( input ) ) throw new TypeError( 'MP4 input must be an ArrayBuffer or byte view' );
	const bytes = input instanceof ArrayBuffer ? new Uint8Array( input ) : new Uint8Array( input.buffer, input.byteOffset, input.byteLength );
	const view = new DataView( bytes.buffer, bytes.byteOffset, bytes.byteLength );
	const children = ( box ) => boxes( bytes, box.start, box.end );
	const top = boxes( bytes, 0, bytes.length );
	if ( top.some( ( b ) => b.type === 'moof' ) ) fail( 'fragmented MP4 is not supported' );
	const moov = one( top, 'moov' );
	const mdats = top.filter( ( b ) => b.type === 'mdat' );
	const movie = children( moov );
	if ( movie.some( ( b ) => b.type === 'mvex' ) ) fail( 'fragmented MP4 is not supported' );
	let track, editBox;
	for ( const trak of movie.filter( ( b ) => b.type === 'trak' ) ) {

		const tk = children( trak );
		const mdia = one( tk, 'mdia' );
		const md = children( mdia );
		const hdlr = one( md, 'hdlr' );
		need( hdlr, 0, 12 );
		if ( String.fromCharCode( ...bytes.subarray( hdlr.start + 8, hdlr.start + 12 ) ) === 'vide' ) {

			if ( track ) fail( 'multiple video tracks are not supported' );
			const edts = one( tk, 'edts', true );
			if ( edts ) editBox = one( children( edts ), 'elst' );
			track = md;

		}

	}
	if ( ! track ) fail( 'no video track' );
	const mdhd = one( track, 'mdhd' );
	need( mdhd, 0, 4 );
	const version = bytes[ mdhd.start ];
	if ( version !== 0 && version !== 1 ) fail( 'unknown mdhd version' );
	const timeOffset = version === 1 ? 20 : 12;
	need( mdhd, timeOffset, 4 );
	const timescale = view.getUint32( mdhd.start + timeOffset );
	if ( ! timescale ) fail( 'zero media timescale' );
	let edit = null;
	if ( editBox ) {

		const mvhd = one( movie, 'mvhd' );
		need( mvhd, 0, 4 );
		const movieVersion = bytes[ mvhd.start ];
		if ( movieVersion !== 0 && movieVersion !== 1 ) fail( 'unknown mvhd version' );
		const movieTimeOffset = movieVersion === 1 ? 20 : 12;
		need( mvhd, movieTimeOffset, 4 );
		const movieTimescale = view.getUint32( mvhd.start + movieTimeOffset );
		need( editBox, 0, 8 );
		const editVersion = bytes[ editBox.start ];
		if ( ! movieTimescale || ( editVersion !== 0 && editVersion !== 1 ) || view.getUint32( editBox.start + 4 ) !== 1 ) fail( 'only a single rate-one media edit is supported' );
		const p = editBox.start + 8;
		need( editBox, 8, editVersion === 1 ? 20 : 12 );
		const duration = editVersion === 1 ? view.getBigUint64( p ) : BigInt( view.getUint32( p ) );
		const mediaTime = editVersion === 1 ? view.getBigInt64( p + 8 ) : BigInt( view.getInt32( p + 4 ) );
		const rateOffset = editVersion === 1 ? 16 : 8;
		if ( mediaTime < 0n || duration === 0n || view.getInt16( p + rateOffset ) !== 1 || view.getInt16( p + rateOffset + 2 ) !== 0 ) fail( 'only a single rate-one media edit is supported' );
		edit = { mediaTime, duration, movieTimescale: BigInt( movieTimescale ) };

	}
	const minf = one( track, 'minf' );
	const minfBoxes = children( minf );
	const dinf = one( minfBoxes, 'dinf', true );
	if ( dinf ) {

		const dref = one( children( dinf ), 'dref' );
		need( dref, 0, 8 );
		if ( bytes[ dref.start ] !== 0 ) fail( 'unknown dref version' );
		const refs = boxes( bytes, dref.start + 8, dref.end );
		if ( refs.length !== view.getUint32( dref.start + 4 ) || ! refs.length ) fail( 'invalid dref entries' );
		need( refs[ 0 ], 0, 4 );
		if ( refs[ 0 ].type !== 'url ' || ( view.getUint32( refs[ 0 ].start ) & 0xffffff ) !== 1 ) fail( 'external sample data is not supported' );

	}
	const stbl = one( minfBoxes, 'stbl' );
	const st = children( stbl );
	const config = readAvcSampleEntry( bytes, view, one( st, 'stsd' ) );

	const sz = one( st, 'stsz' ); need( sz, 0, 12 );
	if ( bytes[ sz.start ] !== 0 ) fail( 'unknown stsz version' );
	const fixedSize = view.getUint32( sz.start + 4 ), count = view.getUint32( sz.start + 8 );
	if ( ! count ) fail( 'empty video track' );
	if ( ! fixedSize ) need( sz, 12, count * 4 );
	// Every sample must occupy at least one byte in an mdat.
	if ( count > bytes.length ) fail( 'invalid sample count' );
	const sizes = Array.from( { length: count }, ( _, i ) => fixedSize || view.getUint32( sz.start + 12 + i * 4 ) );
	if ( sizes.some( ( n ) => ! n ) ) fail( 'empty video sample' );
	const timingBox = one( st, 'stts' );
	const timing = table( view, timingBox, 8, ( p ) => [ view.getUint32( p ), view.getUint32( p + 4 ) ] );
	const ctts = one( st, 'ctts', true );
	let offsets = null;
	if ( ctts ) {

		need( ctts, 0, 4 );
		const v = bytes[ ctts.start ];
		if ( v !== 0 && v !== 1 ) fail( 'unknown ctts version' );
		offsets = table( view, ctts, 8, ( p ) => [ view.getUint32( p ), v === 1 ? view.getInt32( p + 4 ) : view.getUint32( p + 4 ) ] );

	}
	const expand = ( entries, name, positive ) => {

		const values = [];
		for ( const [ n, value ] of entries ) {

			if ( ! n || ( positive && ! value ) || n > count - values.length ) fail( `invalid ${ name } entries` );
			for ( let i = 0; i < n; i ++ ) values.push( value );

		}
		if ( values.length !== count ) fail( `${ name } sample count mismatch` );
		return values;

	};
	const durations = expand( timing, 'stts', true );
	const composition = offsets ? expand( offsets, 'ctts', false ) : Array( count ).fill( 0 );
	const sync = one( st, 'stss', true );
	const keys = sync ? table( view, sync, 4, ( p ) => view.getUint32( p ) ) : Array.from( { length: count }, ( _, i ) => i + 1 );
	if ( ! keys.length || keys[ 0 ] !== 1 || keys.some( ( k, i ) => k > count || ( i && k <= keys[ i - 1 ] ) ) ) fail( 'invalid or non-decodable stss sync samples' );
	const keySet = new Set( keys );
	const stsc = table( view, one( st, 'stsc' ), 12, ( p ) => [ view.getUint32( p ), view.getUint32( p + 4 ), view.getUint32( p + 8 ) ] );
	const stco = one( st, 'stco', true ), co64 = one( st, 'co64', true );
	if ( Boolean( stco ) === Boolean( co64 ) ) fail( 'expected exactly one stco or co64' );
	const chunks = table( view, stco || co64, stco ? 4 : 8, ( p ) => {

		const n = stco ? BigInt( view.getUint32( p ) ) : view.getBigUint64( p );
		if ( n > BigInt( Number.MAX_SAFE_INTEGER ) ) fail( 'chunk offset too large' );
		return Number( n );

	} );
	if ( ! chunks.length || ! stsc.length || stsc[ 0 ][ 0 ] !== 1 || stsc.some( ( e, i ) => ! e[ 1 ] || e[ 2 ] !== 1 || e[ 0 ] > chunks.length || ( i && e[ 0 ] <= stsc[ i - 1 ][ 0 ] ) ) ) fail( 'invalid stsc chunk mapping' );
	const positions = [];
	let mapping = 0;
	for ( let i = 0; i < chunks.length; i ++ ) {

		if ( mapping + 1 < stsc.length && stsc[ mapping + 1 ][ 0 ] === i + 1 ) mapping ++;
		let pos = chunks[ i ];
		for ( let j = 0; j < stsc[ mapping ][ 1 ]; j ++ ) {

			if ( positions.length >= count ) fail( 'stsc sample count mismatch' );
			const size = sizes[ positions.length ];
			if ( ! mdats.some( ( m ) => pos >= m.start && pos + size <= m.end ) ) fail( 'sample outside mdat' );
			positions.push( pos ); pos += size;

		}

	}
	if ( positions.length !== count ) fail( 'stsc sample count mismatch' );
	const ranges = positions.map( ( start, i ) => ( { start, end: start + sizes[ i ] } ) ).sort( ( a, b ) => a.start - b.start );
	if ( ranges.some( ( range, i ) => i && range.start < ranges[ i - 1 ].end ) ) fail( 'overlapping sample data' );
	let dts = 0;
	const samples = sizes.map( ( size, i ) => {

		const pts = dts + composition[ i ];
		if ( ! Number.isSafeInteger( pts ) ) fail( 'unsupported sample timestamp' );
		const timestamp = Math.round( pts * 1000000 / timescale );
		const duration = Math.round( ( dts + durations[ i ] ) * 1000000 / timescale ) - Math.round( dts * 1000000 / timescale );
		if ( ! Number.isSafeInteger( timestamp ) || ! Number.isSafeInteger( dts + durations[ i ] ) || duration <= 0 ) fail( 'unsupported sample timestamp or duration' );
		const sample = { timestamp, duration, key: keySet.has( i + 1 ), data: bytes.subarray( positions[ i ], positions[ i ] + size ) };
		if ( edit ) sample.inEdit = BigInt( pts ) >= edit.mediaTime && ( BigInt( pts ) - edit.mediaTime ) * edit.movieTimescale < edit.duration * BigInt( timescale );
		dts += durations[ i ];
		return sample;

	} );
	const presentationOrder = samples.map( ( _, i ) => i ).filter( ( i ) => ! edit || samples[ i ].inEdit ).sort( ( a, b ) => samples[ a ].timestamp - samples[ b ].timestamp );
	if ( ! presentationOrder.length ) fail( 'edit contains no video frames' );
	if ( presentationOrder.some( ( n, i ) => i && samples[ n ].timestamp === samples[ presentationOrder[ i - 1 ] ].timestamp ) ) fail( 'duplicate presentation timestamps' );
	return { config, samples, presentationOrder };

}

const asBytes = ( input, label ) => {

	if ( input instanceof ArrayBuffer ) return new Uint8Array( input );
	if ( ArrayBuffer.isView( input ) ) return new Uint8Array( input.buffer, input.byteOffset, input.byteLength );
	throw new TypeError( `${ label } must be an ArrayBuffer or byte view` );

};

/**
 * Parse a fragmented MP4 (an init segment plus its media segments, in order, as Strata's HLS packager writes them) into the same
 * shape as demuxMp4: AVC configuration, decode-order samples and presentation order. One AVC video track only. Sample data is
 * addressed relative to each segment, so every segment must be its own byte range.
 */
export function demuxFragmentedMp4( initInput, segmentInputs ) {

	const init = asBytes( initInput, 'init segment' );
	const initView = new DataView( init.buffer, init.byteOffset, init.byteLength );
	const initTop = boxes( init, 0, init.length );
	const moov = one( initTop, 'moov' );
	const movie = boxes( init, moov.start, moov.end );
	const mvex = one( movie, 'mvex' );
	let trackId = 0, media = null, editBox = null, stsd = null;
	for ( const trak of movie.filter( ( b ) => b.type === 'trak' ) ) {

		const tk = boxes( init, trak.start, trak.end );
		const md = boxes( init, one( tk, 'mdia' ).start, one( tk, 'mdia' ).end );
		const hdlr = one( md, 'hdlr' );
		need( hdlr, 0, 12 );
		if ( String.fromCharCode( ...init.subarray( hdlr.start + 8, hdlr.start + 12 ) ) !== 'vide' ) continue;
		if ( media ) fail( 'multiple video tracks are not supported' );
		const tkhd = one( tk, 'tkhd' );
		need( tkhd, 0, 4 );
		const tkhdVersion = init[ tkhd.start ];
		trackId = initView.getUint32( tkhd.start + ( tkhdVersion === 1 ? 20 : 12 ) );
		const edts = one( tk, 'edts', true );
		if ( edts ) editBox = one( boxes( init, edts.start, edts.end ), 'elst' );
		media = md;
		const minf = boxes( init, one( md, 'minf' ).start, one( md, 'minf' ).end );
		const stbl = one( minf, 'stbl' );
		stsd = one( boxes( init, stbl.start, stbl.end ), 'stsd' );

	}
	if ( ! media ) fail( 'no video track' );
	const mdhd = one( media, 'mdhd' );
	need( mdhd, 0, 4 );
	const timescale = initView.getUint32( mdhd.start + ( init[ mdhd.start ] === 1 ? 20 : 12 ) );
	if ( ! timescale ) fail( 'zero media timescale' );
	const config = readAvcSampleEntry( init, initView, stsd );

	let defaults = { duration: 0, size: 0, flags: 0 };
	const trex = boxes( init, mvex.start, mvex.end ).find( ( b ) => b.type === 'trex' && initView.getUint32( b.start + 4 ) === trackId );
	if ( trex ) {

		need( trex, 0, 24 );
		defaults = { duration: initView.getUint32( trex.start + 12 ), size: initView.getUint32( trex.start + 16 ), flags: initView.getUint32( trex.start + 20 ) };

	}
	let mediaTime = 0n;
	if ( editBox ) {

		need( editBox, 0, 8 );
		const version = init[ editBox.start ];
		if ( ( version !== 0 && version !== 1 ) || initView.getUint32( editBox.start + 4 ) !== 1 ) fail( 'only a single media edit is supported' );
		mediaTime = version === 1 ? initView.getBigInt64( editBox.start + 16 ) : BigInt( initView.getInt32( editBox.start + 12 ) );
		if ( mediaTime < 0n ) fail( 'empty edits are not supported' );

	}

	const samples = [];
	let expected = null;
	for ( const [ number, input ] of Array.from( segmentInputs ).entries() ) {

		const bytes = asBytes( input, `segment ${ number + 1 }` );
		const view = new DataView( bytes.buffer, bytes.byteOffset, bytes.byteLength );
		const top = boxes( bytes, 0, bytes.length );
		for ( const moof of top.filter( ( b ) => b.type === 'moof' ) ) {

			const trafs = boxes( bytes, moof.start, moof.end ).filter( ( b ) => b.type === 'traf' );
			if ( trafs.length !== 1 ) fail( 'each fragment must hold exactly one track fragment' );
			const parts = boxes( bytes, trafs[ 0 ].start, trafs[ 0 ].end );
			const tfhd = one( parts, 'tfhd' );
			need( tfhd, 0, 8 );
			const tfhdFlags = view.getUint32( tfhd.start ) & 0xffffff;
			if ( view.getUint32( tfhd.start + 4 ) !== trackId ) fail( 'fragment belongs to another track' );
			let p = tfhd.start + 8;
			let base = moof.offset;
			const field = ( flag, size ) => {

				if ( ! ( tfhdFlags & flag ) ) return undefined;
				need( tfhd, p - tfhd.start, size );
				const value = size === 8 ? Number( view.getBigUint64( p ) ) : view.getUint32( p );
				p += size;
				return value;

			};
			const baseOffset = field( 0x1, 8 );
			if ( baseOffset !== undefined ) base = baseOffset;
			field( 0x2, 4 );
			const fragmentDefaults = { duration: field( 0x8, 4 ) ?? defaults.duration, size: field( 0x10, 4 ) ?? defaults.size, flags: field( 0x20, 4 ) ?? defaults.flags };
			const tfdt = one( parts, 'tfdt', true );
			let dts;
			if ( tfdt ) {

				need( tfdt, 0, 8 );
				dts = bytes[ tfdt.start ] === 1 ? Number( view.getBigUint64( tfdt.start + 4 ) ) : view.getUint32( tfdt.start + 4 );

			} else dts = expected ?? fail( 'fragment has no tfdt and no preceding fragment' );
			for ( const trun of parts.filter( ( b ) => b.type === 'trun' ) ) {

				need( trun, 0, 8 );
				const version = bytes[ trun.start ];
				const flags = view.getUint32( trun.start ) & 0xffffff;
				const count = view.getUint32( trun.start + 4 );
				let q = trun.start + 8;
				const read = ( flag, signed = false ) => {

					if ( ! ( flags & flag ) ) return undefined;
					need( trun, q - trun.start, 4 );
					const value = signed ? view.getInt32( q ) : view.getUint32( q );
					q += 4;
					return value;

				};
				const dataOffset = read( 0x1, true );
				const firstFlags = read( 0x4 );
				let position = base + ( dataOffset ?? 0 );
				for ( let i = 0; i < count; i ++ ) {

					const duration = read( 0x100 ) ?? fragmentDefaults.duration;
					const size = read( 0x200 ) ?? fragmentDefaults.size;
					const sampleFlags = read( 0x400 ) ?? ( i === 0 && firstFlags !== undefined ? firstFlags : fragmentDefaults.flags );
					const offset = read( 0x800, version === 1 ) ?? 0;
					if ( ! duration || ! size ) fail( 'sample without a duration or size' );
					if ( position < 0 || position + size > bytes.length ) fail( 'sample outside its segment' );
					const pts = dts + offset;
					const timestamp = Math.round( pts * 1000000 / timescale );
					const next = Math.round( ( dts + duration ) * 1000000 / timescale ) - Math.round( dts * 1000000 / timescale );
					if ( ! Number.isSafeInteger( timestamp ) || next <= 0 ) fail( 'unsupported sample timestamp or duration' );
					const sample = { timestamp, duration: next, key: ! ( sampleFlags & 0x10000 ), data: bytes.subarray( position, position + size ) };
					if ( mediaTime > 0n ) sample.inEdit = BigInt( pts ) >= mediaTime;
					samples.push( sample );
					position += size;
					dts += duration;

				}

			}
			expected = dts;

		}

	}
	if ( ! samples.length ) fail( 'empty video track' );
	if ( ! samples[ 0 ].key ) fail( 'the first sample is not a sync sample' );
	const presentationOrder = samples.map( ( _, i ) => i ).filter( ( i ) => samples[ i ].inEdit !== false ).sort( ( a, b ) => samples[ a ].timestamp - samples[ b ].timestamp );
	if ( ! presentationOrder.length ) fail( 'edit contains no video frames' );
	if ( presentationOrder.some( ( n, i ) => i && samples[ n ].timestamp === samples[ presentationOrder[ i - 1 ] ].timestamp ) ) fail( 'duplicate presentation timestamps' );
	return { config, samples, presentationOrder };

}

const webmFail = ( message ) => { throw new Error( `Unsupported or malformed alpha WebM: ${ message }` ); };

function ebmlVint( bytes, position, end, keepMarker = false ) {

	if ( position >= end || bytes[ position ] === 0 ) webmFail( 'invalid EBML variable integer' );
	let mask = 0x80, length = 1;
	while ( ! ( bytes[ position ] & mask ) ) { mask >>= 1; length ++; }
	if ( length > ( keepMarker ? 4 : 8 ) || position + length > end ) webmFail( 'truncated EBML variable integer' );
	let value = BigInt( keepMarker ? bytes[ position ] : bytes[ position ] & ( mask - 1 ) );
	for ( let i = 1; i < length; i ++ ) value = ( value << 8n ) | BigInt( bytes[ position + i ] );
	const unknown = ! keepMarker && value === ( 1n << BigInt( 7 * length ) ) - 1n;
	if ( value > BigInt( Number.MAX_SAFE_INTEGER ) && ! unknown ) webmFail( 'EBML integer is too large' );
	return { value: Number( value ), length, unknown };

}

function ebmlElements( bytes, start, end, allowUnknownSegment = false ) {

	const result = [];
	for ( let p = start; p < end; ) {

		const id = ebmlVint( bytes, p, end, true ); p += id.length;
		const size = ebmlVint( bytes, p, end ); p += size.length;
		if ( size.unknown && ! ( allowUnknownSegment && id.value === 0x18538067 ) ) webmFail( 'unknown-sized EBML element' );
		const elementEnd = size.unknown ? end : p + size.value;
		if ( elementEnd > end ) webmFail( 'truncated EBML element' );
		result.push( { id: id.value, start: p, end: elementEnd } );
		p = elementEnd;

	}
	return result;

}

function ebmlOne( elements, id, label, optional = false ) {

	const matches = elements.filter( ( element ) => element.id === id );
	if ( matches.length > 1 || ( ! optional && ! matches.length ) ) webmFail( `expected ${ optional ? 'at most one' : 'one' } ${ label }` );
	return matches[ 0 ];

}

function ebmlUint( bytes, element ) {

	const length = element.end - element.start;
	if ( length < 1 || length > 8 ) webmFail( 'invalid EBML unsigned integer' );
	let value = 0n;
	for ( let i = element.start; i < element.end; i ++ ) value = ( value << 8n ) | BigInt( bytes[ i ] );
	if ( value > BigInt( Number.MAX_SAFE_INTEGER ) ) webmFail( 'EBML integer is too large' );
	return Number( value );

}

function vp9Key( data ) {

	if ( data.length < 1 || ( data[ 0 ] >> 6 ) !== 2 ) webmFail( 'invalid VP9 frame header' );
	// Only profile 0 (8-bit 4:2:0) is supported by this alpha path.
	if ( data[ 0 ] & 0x30 ) webmFail( 'only 8-bit VP9 profile 0 is supported' );
	return ! ( data[ 0 ] & 0x08 ) && ! ( data[ 0 ] & 0x04 );

}

function vp8Key( data ) {

	if ( data.length < 3 ) webmFail( 'truncated VP8 frame header' );
	const key = ! ( data[ 0 ] & 1 );
	if ( key && ( data.length < 10 || data[ 3 ] !== 0x9d || data[ 4 ] !== 0x01 || data[ 5 ] !== 0x2a ) ) webmFail( 'invalid VP8 keyframe' );
	return key;

}

/** Demux a single-track, unlaced, constant-rate VP8/VP9 WebM with BlockAdditional alpha. */
export function demuxWebMAlpha( input, { fps } = {} ) {

	if ( ! ( input instanceof ArrayBuffer ) && ! ArrayBuffer.isView( input ) ) throw new TypeError( 'WebM input must be an ArrayBuffer or byte view' );
	if ( ! Number.isFinite( fps ) || fps <= 0 ) throw new RangeError( 'fps must be positive and finite' );
	const bytes = input instanceof ArrayBuffer ? new Uint8Array( input ) : new Uint8Array( input.buffer, input.byteOffset, input.byteLength );
	const inside = ( element ) => ebmlElements( bytes, element.start, element.end );
	const root = ebmlElements( bytes, 0, bytes.length, true );
	const header = inside( ebmlOne( root, 0x1a45dfa3, 'EBML header' ) );
	const doc = ebmlOne( header, 0x4282, 'DocType' );
	if ( doc.end - doc.start !== 4 || String.fromCharCode( ...bytes.subarray( doc.start, doc.end ) ) !== 'webm' ) webmFail( 'DocType must be webm' );
	const segment = ebmlOne( root, 0x18538067, 'Segment' );
	const elements = inside( segment );
	const info = inside( ebmlOne( elements, 0x1549a966, 'Info' ) );
	const scaleElement = ebmlOne( info, 0x2ad7b1, 'TimestampScale', true );
	const scale = scaleElement ? ebmlUint( bytes, scaleElement ) : 1000000;
	if ( ! scale ) webmFail( 'zero TimestampScale' );
	const tracks = inside( ebmlOne( elements, 0x1654ae6b, 'Tracks' ) );
	let track = null;
	for ( const entry of tracks.filter( ( e ) => e.id === 0xae ) ) {

		const fields = inside( entry );
		const type = ebmlUint( bytes, ebmlOne( fields, 0x83, 'TrackType' ) );
		if ( type !== 1 ) continue;
		if ( track ) webmFail( 'multiple video tracks' );
		const number = ebmlUint( bytes, ebmlOne( fields, 0xd7, 'TrackNumber' ) );
		const codecElement = ebmlOne( fields, 0x86, 'CodecID' );
		if ( codecElement.end - codecElement.start !== 5 ) webmFail( 'a VP8 or VP9 video track is required' );
		const codec = String.fromCharCode( ...bytes.subarray( codecElement.start, codecElement.end ) );
		if ( ! number || ( codec !== 'V_VP9' && codec !== 'V_VP8' ) ) webmFail( 'a VP8 or VP9 video track is required' );
		if ( fields.some( ( e ) => e.id === 0x6d80 || e.id === 0x23314f || e.id === 0x63a2 ) ) webmFail( 'encoded content, codec private data, or track timestamp scaling is not supported' );
		for ( const id of [ 0x56aa, 0x56bb ] ) {

			const field = ebmlOne( fields, id, 'track timing adjustment', true );
			if ( field && ebmlUint( bytes, field ) !== 0 ) webmFail( 'track timing adjustments are not supported' );

		}
		const video = inside( ebmlOne( fields, 0xe0, 'Video' ) );
		const width = ebmlUint( bytes, ebmlOne( video, 0xb0, 'PixelWidth' ) );
		const height = ebmlUint( bytes, ebmlOne( video, 0xba, 'PixelHeight' ) );
		const alpha = ebmlOne( video, 0x53c0, 'AlphaMode', true );
		if ( ! width || ! height || ! alpha || ebmlUint( bytes, alpha ) !== 1 ) webmFail( 'AlphaMode 1 is required' );
		for ( const id of [ 0x54aa, 0x54bb, 0x54cc, 0x54dd ] ) {

			const crop = ebmlOne( video, id, 'pixel crop', true );
			if ( crop && ebmlUint( bytes, crop ) ) webmFail( 'cropped video is not supported' );

		}
		const interlaced = ebmlOne( video, 0x9a, 'FlagInterlaced', true );
		if ( interlaced && ebmlUint( bytes, interlaced ) === 1 ) webmFail( 'interlaced video is not supported' );
		track = { number, width, height, codec };

	}
	if ( ! track ) webmFail( 'no VP8 or VP9 video track' );
	const samples = [];
	for ( const cluster of elements.filter( ( e ) => e.id === 0x1f43b675 ) ) {

		const clusterFields = inside( cluster );
		const clusterTime = ebmlUint( bytes, ebmlOne( clusterFields, 0xe7, 'Cluster Timestamp' ) );
		for ( const group of clusterFields.filter( ( e ) => e.id === 0xa0 || e.id === 0xa3 ) ) {

			const groupFields = group.id === 0xa0 ? inside( group ) : null;
			const block = groupFields ? ebmlOne( groupFields, 0xa1, 'Block' ) : group;
			const number = ebmlVint( bytes, block.start, block.end );
			if ( number.unknown ) webmFail( 'invalid block track number' );
			if ( number.value !== track.number ) continue;
			if ( ! groupFields ) webmFail( 'alpha frames must use BlockGroup, not SimpleBlock' );
			let p = block.start + number.length;
			if ( p + 3 > block.end ) webmFail( 'truncated Block header' );
			let relative = ( bytes[ p ] << 8 ) | bytes[ p + 1 ];
			if ( relative & 0x8000 ) relative -= 0x10000;
			const flags = bytes[ p + 2 ]; p += 3;
			if ( flags & 0x06 ) webmFail( 'laced video blocks are not supported' );
			const data = bytes.subarray( p, block.end );
			const additions = inside( ebmlOne( groupFields, 0x75a1, 'BlockAdditions' ) );
			const more = inside( ebmlOne( additions, 0xa6, 'BlockMore' ) );
			const addId = ebmlOne( more, 0xee, 'BlockAddID', true );
			if ( addId && ebmlUint( bytes, addId ) !== 1 ) webmFail( 'only alpha BlockAddID 1 is supported' );
			const additional = ebmlOne( more, 0xa5, 'BlockAdditional' );
			const alphaData = bytes.subarray( additional.start, additional.end );
			const timestamp = Math.round( ( clusterTime + relative ) * scale / 1000 );
			if ( ! Number.isSafeInteger( timestamp ) ) webmFail( 'invalid block timestamp' );
			const keyFor = track.codec === 'V_VP9' ? vp9Key : vp8Key;
			samples.push( { timestamp, data, alphaData, key: keyFor( data ), alphaKey: keyFor( alphaData ) } );

		}

	}
	if ( ! samples.length || ! samples[ 0 ].key || ! samples[ 0 ].alphaKey ) webmFail( 'both video streams must start with keyframes' );
	const presentationOrder = samples.map( ( _, i ) => i ).sort( ( a, b ) => samples[ a ].timestamp - samples[ b ].timestamp );
	const first = samples[ presentationOrder[ 0 ] ].timestamp;
	for ( let i = 0; i < presentationOrder.length; i ++ ) {

		const time = samples[ presentationOrder[ i ] ].timestamp;
		if ( i && time === samples[ presentationOrder[ i - 1 ] ].timestamp ) webmFail( 'duplicate frame timestamps' );
		if ( Math.abs( time - first - i * 1000000 / fps ) > scale / 1000 + 1 ) webmFail( 'frame timestamps do not match the requested constant fps' );

	}
	const config = { codec: track.codec === 'V_VP9' ? 'vp09.00.10.08' : 'vp8', codedWidth: track.width, codedHeight: track.height };
	return { config, samples, presentationOrder };

}

/** Owns cached ImageBitmaps; callers must not close them. Requests are serialized. */
export class FrameDecoder {

	constructor( video, { cacheSize = 8 } = {} ) {

		if ( ! Number.isInteger( cacheSize ) || cacheSize < 1 ) throw new RangeError( 'cacheSize must be a positive integer' );
		this.video = video;
		this.cacheSize = cacheSize;
		this.cache = new Map();
		this.closed = false;
		this.queue = Promise.resolve();
		this.decoder = null;

	}

	get frameCount() { return this.video.presentationOrder.length; }

	getFrame( index ) {

		if ( ! Number.isInteger( index ) || index < 0 || index >= this.frameCount ) return Promise.reject( new RangeError( 'frame index out of range' ) );
		const task = this.queue.then( () => this._getFrame( index ) );
		this.queue = task.catch( () => {} );
		return task;

	}

	async _getFrame( index ) {

		if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
		if ( this.cache.has( index ) ) {

			const bitmap = this.cache.get( index ); this.cache.delete( index ); this.cache.set( index, bitmap ); return bitmap;

		}
		if ( typeof globalThis.VideoDecoder !== 'function' || typeof globalThis.EncodedVideoChunk !== 'function' || typeof globalThis.createImageBitmap !== 'function' || typeof globalThis.VideoDecoder.isConfigSupported !== 'function' ) throw new Error( 'WebCodecs and createImageBitmap are required for video decoding' );
		let support;
		try {

			support = await globalThis.VideoDecoder.isConfigSupported( this.video.config );

		} catch ( error ) {

			throw new Error( `Unsupported video decoder configuration: ${ this.video.config.codec }`, { cause: error } );

		}
		if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
		if ( ! support.supported ) throw new Error( `Unsupported video decoder configuration: ${ this.video.config.codec }` );
		const target = this.video.presentationOrder[ index ];
		const samples = this.video.samples;
		let start = target;
		while ( start > 0 && ! samples[ start ].key ) start --;
		let end = target + 1;
		while ( end < samples.length && ! samples[ end ].key ) end ++;
		// Playback asks for consecutive frames, so keep the frames just after the target and drop the rest of the interval
		// unconverted; decoding stops at the last one kept. (Keeping the interval's tail instead evicted every frame ahead.)
		const keep = new Set();
		let decodeEnd = target + 1;
		for ( let i = index; i < Math.min( this.frameCount, index + this.cacheSize ); i ++ ) {

			const n = this.video.presentationOrder[ i ];
			if ( n < start || n >= end ) continue;
			keep.add( i );
			decodeEnd = Math.max( decodeEnd, n + 1 );

		}
		end = decodeEnd;
		const indices = new Map( this.video.presentationOrder.map( ( n, i ) => [ samples[ n ].timestamp, i ] ) );
		const pending = [];
		let decoderError = null;
		let wanted = null;
		let completed = false;
		const decoder = new globalThis.VideoDecoder( {
			output: ( frame ) => {

				const frameIndex = indices.get( frame.timestamp );
				if ( frameIndex === undefined || this.closed || ! keep.has( frameIndex ) ) { frame.close(); return; }
				let conversion;
				try { conversion = globalThis.createImageBitmap( frame ); } catch ( error ) { conversion = Promise.reject( error ); }
				frame.close();
				const promise = Promise.resolve( conversion ).then( ( bitmap ) => {

					if ( this.closed ) { bitmap.close(); return; }
					if ( frameIndex === index ) { if ( wanted ) wanted.close(); wanted = bitmap; return; }
					this._cache( frameIndex, bitmap );

				} );
				promise.catch( () => {} );
				pending.push( promise );

			},
			error: ( error ) => { decoderError = error; }
		} );
		this.decoder = decoder;
		try {

			decoder.configure( this.video.config );
			for ( let i = start; i < end; i ++ ) {

				if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
				const sample = samples[ i ];
				decoder.decode( new globalThis.EncodedVideoChunk( { type: sample.key ? 'key' : 'delta', timestamp: sample.timestamp, duration: sample.duration, data: sample.data } ) );

			}
			await decoder.flush();
			const results = await Promise.allSettled( pending );
			if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
			if ( decoderError ) throw decoderError;
			const failed = results.find( ( result ) => result.status === 'rejected' );
			if ( failed ) throw failed.reason;
			if ( ! wanted ) throw new Error( `Decoder did not output frame ${ index }` );
			this._cache( index, wanted ); wanted = null;
			completed = true;
			return this.cache.get( index );

		} finally {

			if ( decoder.state !== 'closed' ) decoder.close();
			if ( this.decoder === decoder ) this.decoder = null;
			// Conversions may still finish after a failed flush.
			await Promise.allSettled( pending );
			if ( wanted ) wanted.close();
			if ( ! completed ) {

				for ( const bitmap of this.cache.values() ) bitmap.close();
				this.cache.clear();

			}

		}

	}

	_cache( index, bitmap ) {

		if ( this.cache.has( index ) ) { this.cache.get( index ).close(); this.cache.delete( index ); }
		this.cache.set( index, bitmap );
		while ( this.cache.size > this.cacheSize ) {

			const oldest = this.cache.keys().next().value;
			this.cache.get( oldest ).close(); this.cache.delete( oldest );

		}

	}

	close() {

		if ( this.closed ) return;
		this.closed = true;
		if ( this.decoder && this.decoder.state !== 'closed' ) this.decoder.close();
		for ( const bitmap of this.cache.values() ) bitmap.close();
		this.cache.clear();

	}

}

/** Decode the color and auxiliary alpha streams independently, then combine their pixels. */
export class AlphaFrameDecoder extends FrameDecoder {

	constructor( video, options = {} ) {

		super( video, options );
		this.decoders = [];
		this.pixelCache = new Map();

	}

	async _getFrame( index ) {

		if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
		if ( this.cache.has( index ) ) {

			const bitmap = this.cache.get( index ); this.cache.delete( index ); this.cache.set( index, bitmap ); return bitmap;

		}
		if ( typeof globalThis.VideoDecoder !== 'function' || typeof globalThis.EncodedVideoChunk !== 'function' || typeof globalThis.createImageBitmap !== 'function' || typeof globalThis.VideoDecoder.isConfigSupported !== 'function' ) throw new Error( 'WebCodecs and createImageBitmap are required for alpha video decoding' );
		let supported;
		try {

			supported = await globalThis.VideoDecoder.isConfigSupported( this.video.config );

		} catch ( error ) {

			throw new Error( `Unsupported alpha video decoder configuration: ${ this.video.config.codec }`, { cause: error } );

		}
		if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
		if ( ! supported.supported ) throw new Error( `Unsupported alpha video decoder configuration: ${ this.video.config.codec }` );
		const samples = this.video.samples;
		const target = this.video.presentationOrder[ index ];
		const timestamp = samples[ target ].timestamp;
		let color = null, alpha = null, output = null, decoderError = null;
		const pending = [];
		const trackPromise = ( promise ) => {

			promise.catch( () => {} );
			pending.push( promise );

		};
		const receiveColor = ( frame ) => {

			if ( this.closed || frame.timestamp !== timestamp ) { frame.close(); return; }
			if ( ! frame.visibleRect || frame.visibleRect.width !== this.video.config.codedWidth || frame.visibleRect.height !== this.video.config.codedHeight ) {

				frame.close();
				trackPromise( Promise.reject( new Error( 'Unsupported color frame dimensions' ) ) );
				return;

			}
			let promise;
			try { promise = globalThis.createImageBitmap( frame ); } catch ( error ) { promise = Promise.reject( error ); }
			frame.close();
			trackPromise( Promise.resolve( promise ).then( ( bitmap ) => {

				if ( color ) { bitmap.close(); throw new Error( 'Duplicate color frame output' ); }
				if ( this.closed ) bitmap.close(); else color = bitmap;

			} ) );

		};
		const receiveAlpha = ( frame ) => {

			if ( this.closed || frame.timestamp !== timestamp ) { frame.close(); return; }
			const promise = ( async () => {

				try {

					const rect = frame.visibleRect;
					if ( ! rect || rect.width !== this.video.config.codedWidth || rect.height !== this.video.config.codedHeight ) throw new Error( 'Unsupported alpha frame dimensions' );
					if ( ! [ 'I420', 'I420A', 'I422', 'I444', 'NV12' ].includes( frame.format ) || typeof frame.copyTo !== 'function' || typeof frame.allocationSize !== 'function' ) throw new Error( `Unsupported alpha frame pixel format: ${ frame.format }` );
					const data = new Uint8Array( frame.allocationSize() );
					const layout = await frame.copyTo( data );
					const plane = layout[ 0 ];
					if ( ! plane || ! Number.isInteger( plane.offset ) || ! Number.isInteger( plane.stride ) || plane.offset < 0 || plane.stride < rect.width || plane.offset + ( rect.height - 1 ) * plane.stride + rect.width > data.length ) throw new Error( 'Invalid alpha plane layout' );
					if ( alpha ) throw new Error( 'Duplicate alpha frame output' );
					if ( ! this.closed ) alpha = { data, plane };

				} finally {

					frame.close();

				}

			} )();
			trackPromise( promise );

		};
		let completed = false;
		try {

			const onError = ( error ) => { decoderError = error; };
			const colorDecoder = new globalThis.VideoDecoder( { output: receiveColor, error: onError } );
			this.decoders.push( colorDecoder );
			const alphaDecoder = new globalThis.VideoDecoder( { output: receiveAlpha, error: onError } );
			this.decoders.push( alphaDecoder );
			colorDecoder.configure( this.video.config ); alphaDecoder.configure( this.video.config );
			for ( const [ decoder, dataKey, keyKey ] of [ [ colorDecoder, 'data', 'key' ], [ alphaDecoder, 'alphaData', 'alphaKey' ] ] ) {

				let start = target;
				while ( start > 0 && ! samples[ start ][ keyKey ] ) start --;
				if ( ! samples[ start ][ keyKey ] ) throw new Error( 'Alpha video has no preceding keyframe' );
				for ( let i = start; i <= target; i ++ ) {

					const sample = samples[ i ];
					decoder.decode( new globalThis.EncodedVideoChunk( { type: sample[ keyKey ] ? 'key' : 'delta', timestamp: sample.timestamp, data: sample[ dataKey ] } ) );

				}

			}
			await Promise.all( [ colorDecoder.flush(), alphaDecoder.flush() ] );
			const results = await Promise.allSettled( pending );
			if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
			if ( decoderError ) throw new Error( 'Alpha video decode failed', { cause: decoderError } );
			const failed = results.find( ( result ) => result.status === 'rejected' );
			if ( failed ) throw failed.reason;
			if ( ! color || ! alpha ) throw new Error( `Decoder did not output both color and alpha for frame ${ index }` );
			const canvas = document.createElement( 'canvas' );
			const width = this.video.config.codedWidth, height = this.video.config.codedHeight;
			canvas.width = width; canvas.height = height;
			const context = canvas.getContext( '2d', { willReadFrequently: true } );
			if ( ! context || typeof context.getImageData !== 'function' || typeof context.putImageData !== 'function' ) throw new Error( 'A readable 2D canvas is required for alpha video' );
			context.drawImage( color, 0, 0, width, height );
			const pixels = context.getImageData( 0, 0, width, height );
			for ( let y = 0; y < height; y ++ ) {

				for ( let x = 0; x < width; x ++ ) pixels.data[ ( y * width + x ) * 4 + 3 ] = alpha.data[ alpha.plane.offset + y * alpha.plane.stride + x ];

			}
			context.putImageData( pixels, 0, 0 );
			output = await globalThis.createImageBitmap( canvas );
			if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
			this._cache( index, output ); this.pixelCache.set( index, pixels ); output = null; completed = true;
			return this.cache.get( index );

		} finally {

			for ( const decoder of this.decoders ) if ( decoder.state !== 'closed' ) decoder.close();
			this.decoders = [];
			await Promise.allSettled( pending );
			if ( color ) color.close();
			if ( output ) output.close();
			if ( ! completed ) {

				for ( const bitmap of this.cache.values() ) bitmap.close();
				this.cache.clear();
				this.pixelCache.clear();

			}

		}

	}

	_cache( index, bitmap ) {

		super._cache( index, bitmap );
		for ( const key of this.pixelCache.keys() ) if ( key === index || ! this.cache.has( key ) ) this.pixelCache.delete( key );

	}

	close() {

		for ( const decoder of this.decoders ) if ( decoder.state !== 'closed' ) decoder.close();
		super.close();
		this.pixelCache.clear();

	}

}

const MATTE_NOISE_FLOOR = 5;

/**
 * H.264 cannot carry alpha, so transparent video is published as one opaque stream with the picture on top and its matte
 * (grey, limited range) below: layout = { width, height, matteY }. Frames decode through the ordinary AVC path, then the matte
 * becomes the alpha channel of the picture. The result is cached exactly like AlphaFrameDecoder's.
 */
export class StackedAlphaFrameDecoder extends AlphaFrameDecoder {

	constructor( video, { layout, ...options } = {} ) {

		super( video, options );
		const { width, height, matteX = 0, matteY = 0 } = layout || {};
		if ( ! [ width, height, matteX, matteY ].every( Number.isInteger ) || width <= 0 || height <= 0 || matteX < 0 || matteY < 0 ) throw new RangeError( 'stacked alpha layout needs integer width, height and non-negative matteX, matteY' );
		if ( matteX < width && matteY < height ) throw new RangeError( 'stacked alpha layout: the matte must not overlap the picture (matteX >= width or matteY >= height)' );
		if ( video.config.codedWidth < matteX + width || video.config.codedHeight < matteY + height ) throw new RangeError( 'stacked alpha layout does not fit the video' );
		this.layout = { width, height, matteX, matteY };
		this.stacked = new FrameDecoder( video, options );
		this.scratch = null;

	}

	async _getFrame( index ) {

		if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
		if ( this.cache.has( index ) ) {

			const bitmap = this.cache.get( index ); this.cache.delete( index ); this.cache.set( index, bitmap ); return bitmap;

		}
		const { width, height, matteX, matteY } = this.layout;
		const stacked = await this.stacked.getFrame( index );
		if ( this.closed ) throw new Error( 'FrameDecoder is closed' );
		if ( stacked.width < matteX + width || stacked.height < matteY + height ) throw new Error( 'Decoded stacked frame is smaller than its layout' );
		if ( ! this.scratch ) {

			this.scratch = document.createElement( 'canvas' );
			this.scratch.width = matteX + width; this.scratch.height = matteY + height;

		}
		const read = this.scratch.getContext( '2d', { willReadFrequently: true } );
		if ( ! read || typeof read.getImageData !== 'function' || typeof read.putImageData !== 'function' ) throw new Error( 'A readable 2D canvas is required for alpha video' );
		read.drawImage( stacked, 0, 0 );
		const pixels = read.getImageData( 0, 0, width, height );
		const matte = read.getImageData( matteX, matteY, width, height ).data;
		// Lossy H.264 leaves the matte's black a step or two above zero, which shows the whole picture as a faint ghost on a dark background.
		for ( let i = 3; i < pixels.data.length; i += 4 ) pixels.data[ i ] = matte[ i - 3 ] < MATTE_NOISE_FLOOR ? 0 : matte[ i - 3 ];
		const canvas = document.createElement( 'canvas' );
		canvas.width = width; canvas.height = height;
		const write = canvas.getContext( '2d', { willReadFrequently: true } );
		write.putImageData( pixels, 0, 0 );
		const output = await globalThis.createImageBitmap( canvas );
		if ( this.closed ) { output.close(); throw new Error( 'FrameDecoder is closed' ); }
		this._cache( index, output ); this.pixelCache.set( index, pixels );
		return this.cache.get( index );

	}

	close() {

		this.stacked.close();
		this.scratch = null;
		super.close();

	}

}

/** Canvas-backed texture. Await selectFrame(time) before rendering an offline frame. */
export class FrameSequenceTexture extends CanvasTexture {

	/** frameCount, when provided, validates the source metadata against the MP4. */
	static fromMP4( bytes, { fps, frameCount, maxCacheFrames } = {} ) {

		const video = demuxMp4( bytes );
		if ( frameCount !== undefined && frameCount !== video.presentationOrder.length ) throw new RangeError( `frameCount does not match MP4 (${ video.presentationOrder.length } frames)` );
		return new FrameSequenceTexture( video, fps, { cacheSize: maxCacheFrames } );

	}

	/** Preflights codec support and the first alpha frame; rejects instead of returning opaque video. */
	static async fromWebMAlpha( bytes, { fps, frameCount, maxCacheFrames } = {} ) {

		const video = demuxWebMAlpha( bytes, { fps } );
		if ( frameCount !== undefined && frameCount !== video.presentationOrder.length ) throw new RangeError( `frameCount does not match WebM (${ video.presentationOrder.length } frames)` );
		const texture = new FrameSequenceTexture( video, fps, { cacheSize: maxCacheFrames, alpha: true } );
		try {

			await texture.setTime( 0 );
			return texture;

		} catch ( error ) {

			texture.dispose();
			throw error;

		}

	}

	/** Transparent video published as one opaque H.264 stream with the matte stacked under the picture (see StackedAlphaFrameDecoder). */
	static async fromStackedAlpha( video, { layout, fps, frameCount, maxCacheFrames } = {} ) {

		if ( frameCount !== undefined && frameCount !== video.presentationOrder.length ) throw new RangeError( `frameCount does not match the stream (${ video.presentationOrder.length } frames)` );
		const texture = new FrameSequenceTexture( video, fps, { cacheSize: maxCacheFrames, alpha: true, layout } );
		try {

			await texture.setTime( 0 );
			return texture;

		} catch ( error ) {

			texture.dispose();
			throw error;

		}

	}

	constructor( video, sourceFps, options = {} ) {

		if ( ! Number.isFinite( sourceFps ) || sourceFps <= 0 ) throw new RangeError( 'sourceFps must be positive and finite' );
		if ( typeof document === 'undefined' || typeof document.createElement !== 'function' ) throw new Error( 'A browser canvas is required for video textures' );
		const canvas = document.createElement( 'canvas' );
		canvas.width = options.layout?.width ?? video.config.codedWidth; canvas.height = options.layout?.height ?? video.config.codedHeight;
		const context = options.alpha ? canvas.getContext( '2d', { willReadFrequently: true } ) : canvas.getContext( '2d' );
		if ( ! context ) throw new Error( 'A 2D canvas context is required for video textures' );
		super( canvas );
		this.sourceFps = sourceFps;
		this.frameDecoder = options.layout ? new StackedAlphaFrameDecoder( video, options ) : options.alpha ? new AlphaFrameDecoder( video, options ) : new FrameDecoder( video, options );
		this.totalFrames = this.frameDecoder.frameCount;
		this.context = context;
		this.selectionQueue = Promise.resolve();
		this.requests = 0;
		this.disposed = false;

	}

	_indexAt( time ) {

		if ( ! Number.isFinite( time ) ) throw new RangeError( 'time must be finite' );
		return Math.max( 0, Math.min( this.totalFrames - 1, Math.floor( time * this.sourceFps + 1e-7 ) ) );

	}

	/** The returned bitmap is owned by the bounded cache and can be evicted on later requests. */
	frameAt( time ) {

		let index;
		try { index = this._indexAt( time ); } catch ( error ) { return Promise.reject( error ); }
		const task = this.selectionQueue.then( () => {

			if ( this.disposed ) throw new Error( 'FrameSequenceTexture is disposed' );
			return this.frameDecoder.getFrame( index );

		} );
		this.selectionQueue = task.catch( () => {} );
		return task;

	}

	async setTime( time ) {

		await this.selectFrame( time );

	}

	selectFrame( time ) {

		let index;
		try { index = this._indexAt( time ); } catch ( error ) { return Promise.reject( error ); }
		const request = ++ this.requests;
		const task = this.selectionQueue.then( async () => {

			if ( this.disposed ) throw new Error( 'FrameSequenceTexture is disposed' );
			// Playback can ask faster than frames decode; a request that a newer one has already replaced is not worth decoding.
			if ( request !== this.requests && ! this.frameDecoder.cache.has( index ) ) return index;
			const bitmap = await this.frameDecoder.getFrame( index );
			if ( this.disposed ) throw new Error( 'FrameSequenceTexture is disposed' );
			if ( this.frameDecoder instanceof AlphaFrameDecoder ) {

				this.context.putImageData( this.frameDecoder.pixelCache.get( index ), 0, 0 );

			} else {

				this.context.clearRect( 0, 0, this.image.width, this.image.height );
				this.context.drawImage( bitmap, 0, 0, this.image.width, this.image.height );

			}
			this.needsUpdate = true;
			return index;

		} );
		this.selectionQueue = task.catch( () => {} );
		return task;

	}

	dispose() {

		if ( this.disposed ) return;
		this.disposed = true;
		this.frameDecoder.close();
		super.dispose();

	}

}
