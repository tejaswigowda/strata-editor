import * as THREE from 'three';

import { TGALoader } from 'three/addons/loaders/TGALoader.js';

import { AddObjectCommand } from './commands/AddObjectCommand.js';
import { SetSceneCommand } from './commands/SetSceneCommand.js';
import { SetValueCommand } from './commands/SetValueCommand.js';

import { LoaderUtils } from './LoaderUtils.js';

import { GLTFImportDialog } from './GLTFImportDialog.js';
import { isVRMSource } from './toon/toonSpec.js';
import { upgradeGLTF1 } from './GLTF1Upgrader.js';
import { normalizeSkinIndices } from './mesh/skinIndices.js';

import { runImportPipeline } from './import/pipeline.js';
import { labelClipRoots } from './intelligence/clipControl.js';
import { importSibyl, restoreSibylScene } from './intelligence/sibylImport.js';

import { optimizeObject, formatBytes, createProgressBanner } from './mesh/GeometryOptimizer.js';

import { unzipSync, strFromU8 } from 'three/addons/libs/fflate.module.js';

// glTF animation tracks address nodes by NAME (e.g. "inner_box.quaternion"); the rest of
// Strata's animation stack addresses nodes by UUID instead (timelineController.js,
// RemoveObjectCommand.js), so imported clips are rewritten here to match that convention
// before they're merged onto editor.scene.animations.
function retargetClipToUuid( clip, root ) {

	const tracks = clip.tracks.map( function ( track ) {

		const parsed = THREE.PropertyBinding.parseTrackName( track.name );
		const node = THREE.PropertyBinding.findNode( root, parsed.nodeName ) || root;

		let name = node.uuid;
		if ( parsed.objectName !== undefined ) name += '.' + parsed.objectName;
		if ( parsed.objectIndex !== undefined ) name += '[' + parsed.objectIndex + ']';
		name += '.' + parsed.propertyName;
		if ( parsed.propertyIndex !== undefined ) name += '[' + parsed.propertyIndex + ']';

		const TrackType = track.constructor;
		return new TrackType( name, track.times, track.values, track.getInterpolation() );

	} );

	return new THREE.AnimationClip( clip.name, clip.duration, tracks, clip.blendMode );

}

// Active import progress banners, stacked vertically so concurrent imports don't overlap.
const importBanners = [];

function layoutImportBanners() {

	importBanners.forEach( ( banner, i ) => {

		banner.el.style.top = ( 32 + i * 64 ) + 'px';

	} );

}

function Loader( editor ) {

	const scope = this;

	this.texturePath = '';

	// Shared finish step for glTF/GLB imports: shows the import wizard (as-scene +
	// optional geometry compression), applies compression when requested, then
	// adds the result to the editor. Rejects when the user cancels the dialog.
	this.finishGLTFImport = async function ( result, filename, release, auto = false ) {

		const scene = result.scene;
		scene.name = filename;
		normalizeSkinIndices( scene );

		// VRM 0.x avatars face -Z; flip them to face +Z like VRM 1.0 / the editor camera.
		if ( result.parser && result.parser.json.extensions && result.parser.json.extensions.VRM ) {

			scene.rotation.y = Math.PI;

		}

		// A VRM bound to a face-blendshape GLB (guides/FACE_BIND.md) carries its weight map; keep it on the scene
		// so driveFace() can use it.
		const faceBind = result.parser && result.parser.json.extensions && result.parser.json.extensions.STRATA_face_bind;
		if ( faceBind ) scene.userData.faceBind = faceBind;

		scene.animations.push( ...result.animations );

		// The dialog is interactive, so the import progress bar must not linger behind it.
		if ( release ) release();

		// `auto` is a programmatic import (a record being regenerated from its source, export/regenerate.js): the wizard's defaults, no dialog
		const options = auto ? { asScene: false } : await new GLTFImportDialog( editor.strings, scene ).show(); // throws if cancelled

		if ( options.compress && options.compressionOptions ) {

			const banner = createProgressBanner( 'Compressing geometry…' );

			try {

				const { before, after } = await optimizeObject(
					scene,
					options.compressionOptions,
					( done, total ) => banner.update( done, total, `Compressing geometry… ${ done }/${ total }` )
				);
				const pct = before.bytes > 0 ? Math.round( ( 1 - after.bytes / before.bytes ) * 100 ) : 0;

				if ( editor.importLog ) {

					editor.importLog(
						`🗜 Compressed "${ filename }": ` +
						`${ before.triangles.toLocaleString() }→${ after.triangles.toLocaleString() } tris, ` +
						`${ formatBytes( before.bytes ) }→${ formatBytes( after.bytes ) } (−${ pct }%)`
					);

				}

			} finally {

				banner.remove();

			}

		}

		// Retarget glTF's name-keyed track bindings to uuid-keyed ones, matching
		// the convention the rest of the animation stack relies on (see
		// timelineController.js / RemoveObjectCommand.js). Node names/structure
		// are final at this point (post-compression), so resolving against
		// `scene` now is safe for both import modes below.
		if ( scene.animations.length > 0 ) {

			scene.animations = scene.animations.map( clip => retargetClipToUuid( clip, scene ) );

		}

		if ( options.asScene ) {

			editor.execute( new SetSceneCommand( editor, scene ) );
			labelClipRoots( editor, editor.scene.animations || [] );

		} else {

			// what the file brought (its names, its hierarchy) is the file's, not a decision of whoever imported it (export/oplog.js origin)
			const addImported = () => editor.execute( new AddObjectCommand( editor, scene ) );
			if ( editor.oplog ) editor.oplog.withOrigin( { kind: 'import', file: filename }, addImported ); else addImported();

			// Imported as a child (not the root scene) — scene.animations would
			// otherwise be stranded on this subtree, invisible to the Animations
			// tab/Render tab/exporter, which only ever read editor.scene.animations.
			if ( scene.animations.length > 0 ) {

				const retargeted = scene.animations;
				scene.animations = [];
				editor.execute( new SetValueCommand( editor, editor.scene, 'animations', [ ...editor.scene.animations, ...retargeted ] ) );
				editor.signals.animationsChanged.dispatch();
				labelClipRoots( editor, retargeted );

			}

			if ( auto ) await runImportPipeline( editor, scene, { log: editor.importLog } ); else runImportPipeline( editor, scene, { log: editor.importLog } );

		}

		return scene;

	};

	/**
	 * Imports a .glb that is already in memory, with the wizard's defaults and no dialog, and resolves to the imported root once it is in the scene and the import
	 * pipeline (normalize, descriptors) has run. Rejects when the file does not parse. Used to regenerate a record from its source (export/regenerate.js).
	 */
	this.loadGLBBytes = async function ( buffer, filename ) {

		const loader = await createGLTFLoader();
		return parseGLTF( loader, buffer, filename, null, true );

	};

	this.loadItemList = function ( items ) {

		LoaderUtils.getFilesFromItemList( items, function ( files, filesMap ) {

			scope.loadFiles( files, filesMap );

		} );

	};

	this.loadFiles = async function ( files, filesMap ) {

		if ( files.length > 0 ) {

			filesMap = filesMap || LoaderUtils.createFilesMap( files );
			const folderFiles = Object.entries( filesMap ).map( ( [ path, file ] ) => ( { name: file.name, webkitRelativePath: path, arrayBuffer: () => file.arrayBuffer(), text: () => file.text() } ) );
			const manifest = folderFiles.find( file => file.name === 'manifest.json' );
			if ( manifest ) {

				try {

					const schema = JSON.parse( await manifest.text() ).schema;
					if ( typeof schema === 'string' && schema.startsWith( 'manteia.sibyl.layers/' ) ) {

						return await importSibyl( editor, folderFiles, { name: manifest.webkitRelativePath.split( '/' ).at( - 2 ) || 'import' } );

					}
				} catch ( error ) { console.error( error ); alert( error.message ); return; }

			}

			const normalizeLookupPath = function ( path ) {

				let normalized = String( path || '' ).replace( /\\/g, '/' );
				const queryIndex = normalized.indexOf( '?' );
				if ( queryIndex !== - 1 ) normalized = normalized.slice( 0, queryIndex );
				const hashIndex = normalized.indexOf( '#' );
				if ( hashIndex !== - 1 ) normalized = normalized.slice( 0, hashIndex );

				while ( normalized.startsWith( './' ) ) normalized = normalized.slice( 2 );
				while ( normalized.startsWith( '../' ) ) normalized = normalized.slice( 3 );
				while ( normalized.startsWith( '/' ) ) normalized = normalized.slice( 1 );

				try {

					normalized = decodeURIComponent( normalized );

				} catch ( e ) { /* malformed URI — keep as-is */ }

				normalized = normalized.normalize( 'NFC' );

				return normalized;

			};

			const createFileFinder = function ( map ) {

				const suffixMap = {};
				const warnedAmbiguous = new Set();

				const addCandidate = function ( suffix, candidate ) {

					if ( ! suffixMap[ suffix ] ) suffixMap[ suffix ] = [];
					suffixMap[ suffix ].push( candidate );

				};

				for ( const rawKey in map ) {

					const key = normalizeLookupPath( rawKey );
					const file = map[ rawKey ];
					if ( key === '' || ! file ) continue;

					const parts = key.split( '/' );

					for ( let i = 0; i < parts.length; i ++ ) {

						const suffix = parts.slice( i ).join( '/' );
						if ( suffix !== '' ) addCandidate( suffix, { key, file } );

					}

				}

				for ( const suffix in suffixMap ) {

					suffixMap[ suffix ].sort( function ( a, b ) {

						if ( a.key.length !== b.key.length ) return a.key.length - b.key.length;
						if ( a.key < b.key ) return - 1;
						if ( a.key > b.key ) return 1;
						return 0;

					} );

				}

				return function findFile( url ) {

					const lookup = normalizeLookupPath( url );
					if ( lookup === '' ) return null;

					const candidates = suffixMap[ lookup ];
					if ( ! candidates || candidates.length === 0 ) return null;
					if ( candidates.length === 1 ) return candidates[ 0 ];

					for ( let i = 0; i < candidates.length; i ++ ) {

						if ( candidates[ i ].key === lookup ) return candidates[ i ];

					}

					if ( ! warnedAmbiguous.has( lookup ) ) {

						console.warn( 'Loader: Ambiguous file reference "' + lookup + '". Using "' + candidates[ 0 ].key + '".' );
						warnedAmbiguous.add( lookup );

					}

					return candidates[ 0 ];

				};

			};

			const findFile = createFileFinder( filesMap );

			const manager = new THREE.LoadingManager();
			manager.setURLModifier( function ( url ) {

				const resolved = findFile( url );

				if ( resolved ) {

					console.log( 'Loading', url );

					return URL.createObjectURL( resolved.file );

				}

				return url;

			} );

			manager.addHandler( /\.tga$/i, new TGALoader() );

			for ( let i = 0; i < files.length; i ++ ) {

				scope.loadFile( files[ i ], manager );

			}

		}

	};

	this.loadFile = function ( file, manager ) {

		const filename = file.name;
		const extension = filename.split( '.' ).pop().toLowerCase();

		const banner = createProgressBanner( 'Reading ' + filename + '…' );
		importBanners.push( banner );
		layoutImportBanners();

		const release = function () {

			const index = importBanners.indexOf( banner );
			if ( index !== - 1 ) importBanners.splice( index, 1 );
			banner.remove();
			layoutImportBanners();

		};

		const reader = new FileReader();

		// Every format handler below registers a 'load' listener; wrap it so the
		// banner switches to "Parsing…" and is released once the handler settles.
		const addListener = reader.addEventListener.bind( reader );
		reader.addEventListener = function ( type, listener, options ) {

			if ( type !== 'load' ) return addListener( type, listener, options );

			return addListener( type, async function ( event ) {

				banner.indeterminate( 'Parsing ' + filename + '…' );

				try {

					await listener.call( this, event );

				} catch ( e ) {

					console.error( 'Loader: Failed to import "' + filename + '"', e );

				} finally {

					release();

				}

			}, options );

		};

		addListener( 'error', release );
		addListener( 'abort', release );

		addListener( 'progress', function ( event ) {

			const size = '(' + editor.utils.formatNumber( Math.floor( event.total / 1000 ) ) + ' KB)';
			const progress = Math.floor( ( event.loaded / event.total ) * 100 ) + '%';

			banner.update( event.loaded, event.total, 'Reading ' + filename + ' ' + size + ' — ' + progress );

			console.log( 'Loading', filename, size, progress );

		} );

		switch ( extension ) {

			case '3dm':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { Rhino3dmLoader } = await import( 'three/addons/loaders/3DMLoader.js' );

					const loader = new Rhino3dmLoader();
					loader.setLibraryPath( '../examples/jsm/libs/rhino3dm/' );
					loader.parse( contents, function ( object ) {

						object.name = filename;

						editor.execute( new AddObjectCommand( editor, object ) );

					}, function ( error ) {

						console.error( error );

					} );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case '3ds':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const { TDSLoader } = await import( 'three/addons/loaders/TDSLoader.js' );

					const loader = new TDSLoader();
					const object = loader.parse( event.target.result );

					editor.execute( new AddObjectCommand( editor, object ) );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case '3mf':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const { ThreeMFLoader } = await import( 'three/addons/loaders/3MFLoader.js' );

					const loader = new ThreeMFLoader();
					const object = loader.parse( event.target.result );

					editor.execute( new AddObjectCommand( editor, object ) );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'amf':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const { AMFLoader } = await import( 'three/addons/loaders/AMFLoader.js' );

					const loader = new AMFLoader();
					const amfobject = loader.parse( event.target.result );

					editor.execute( new AddObjectCommand( editor, amfobject ) );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'dae':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { ColladaLoader } = await import( 'three/addons/loaders/ColladaLoader.js' );

					const loader = new ColladaLoader( manager );
					const collada = loader.parse( contents );

					collada.scene.name = filename;

					editor.execute( new AddObjectCommand( editor, collada.scene ) );

				}, false );
				reader.readAsText( file );

				break;

			}

			case 'drc':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { DRACOLoader } = await import( 'three/addons/loaders/DRACOLoader.js' );

					const loader = new DRACOLoader();
					loader.setDecoderPath( './examples/jsm/libs/draco/' );
					loader.parse( contents, function ( geometry ) {

						let object;

						if ( geometry.index !== null ) {

							const material = new THREE.MeshStandardMaterial();

							object = new THREE.Mesh( geometry, material );
							object.name = filename;

						} else {

							const material = new THREE.PointsMaterial( { size: 0.01 } );
							material.vertexColors = geometry.hasAttribute( 'color' );

							object = new THREE.Points( geometry, material );
							object.name = filename;

						}

						loader.dispose();
						editor.execute( new AddObjectCommand( editor, object ) );

					} );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'fbx':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { FBXLoader } = await import( 'three/addons/loaders/FBXLoader.js' );

					const loader = new FBXLoader( manager );
					const object = loader.parse( contents );

					editor.execute( new AddObjectCommand( editor, object ) );
					runImportPipeline( editor, object, { log: editor.importLog } );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'glb':
			case 'vrm':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const loader = await createGLTFLoader();

					await parseGLTF( loader, contents, filename, release );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'gltf':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const loader = await createGLTFLoader( manager );

					await parseGLTF( loader, contents, filename, release );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'js':
			case 'json':

			{

				reader.addEventListener( 'load', function ( event ) {

					const contents = event.target.result;

					// >= 3.0

					let data;

					try {

						data = JSON.parse( contents );

					} catch ( error ) {

						alert( error );
						return;

					}

					handleJSON( data );

				}, false );
				reader.readAsText( file );

				break;

			}

			case 'kmz':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const { KMZLoader } = await import( 'three/addons/loaders/KMZLoader.js' );

					const loader = new KMZLoader();
					const collada = loader.parse( event.target.result );

					collada.scene.name = filename;

					editor.execute( new AddObjectCommand( editor, collada.scene ) );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'ldr':
			case 'mpd':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const { LDrawLoader } = await import( 'three/addons/loaders/LDrawLoader.js' );

					const loader = new LDrawLoader();
					loader.setPath( '../../examples/models/ldraw/officialLibrary/' );
					loader.parse( event.target.result, function ( group ) {

						group.name = filename;
						// Convert from LDraw coordinates: rotate 180 degrees around OX
						group.rotation.x = Math.PI;

						editor.execute( new AddObjectCommand( editor, group ) );

					} );

				}, false );
				reader.readAsText( file );

				break;

			}

			case 'md2':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { MD2Loader } = await import( 'three/addons/loaders/MD2Loader.js' );

					const geometry = new MD2Loader().parse( contents );
					const material = new THREE.MeshStandardMaterial();

					const mesh = new THREE.Mesh( geometry, material );
					mesh.mixer = new THREE.AnimationMixer( mesh );
					mesh.name = filename;

					mesh.animations.push( ...geometry.animations );
					editor.execute( new AddObjectCommand( editor, mesh ) );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'obj':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { OBJLoader } = await import( 'three/addons/loaders/OBJLoader.js' );

					const object = new OBJLoader().parse( contents );
					object.name = filename;

					editor.execute( new AddObjectCommand( editor, object ) );
					runImportPipeline( editor, object, { log: editor.importLog } );

				}, false );
				reader.readAsText( file );

				break;

			}

			case 'pcd':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { PCDLoader } = await import( 'three/addons/loaders/PCDLoader.js' );

					const points = new PCDLoader().parse( contents );
					points.name = filename;

					editor.execute( new AddObjectCommand( editor, points ) );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'ply':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { PLYLoader } = await import( 'three/addons/loaders/PLYLoader.js' );

					const geometry = new PLYLoader().parse( contents );
					let object;

					if ( geometry.index !== null ) {

						const material = new THREE.MeshStandardMaterial();

						object = new THREE.Mesh( geometry, material );
						object.name = filename;

					} else {

						const material = new THREE.PointsMaterial( { size: 0.01 } );
						material.vertexColors = geometry.hasAttribute( 'color' );

						object = new THREE.Points( geometry, material );
						object.name = filename;

					}

					editor.execute( new AddObjectCommand( editor, object ) );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'stl':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { STLLoader } = await import( 'three/addons/loaders/STLLoader.js' );

					const geometry = new STLLoader().parse( contents );
					const material = new THREE.MeshStandardMaterial();

					const mesh = new THREE.Mesh( geometry, material );
					mesh.name = filename;

					editor.execute( new AddObjectCommand( editor, mesh ) );

				}, false );

				if ( reader.readAsBinaryString !== undefined ) {

					reader.readAsBinaryString( file );

				} else {

					reader.readAsArrayBuffer( file );

				}

				break;

			}

			case 'svg':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { SVGLoader } = await import( 'three/addons/loaders/SVGLoader.js' );

					const loader = new SVGLoader();
					const paths = loader.parse( contents ).paths;

					//

					const group = new THREE.Group();
					group.name = filename;
					group.scale.multiplyScalar( 0.1 );
					group.scale.y *= - 1;

					let renderOrder = 0;

					for ( let i = 0; i < paths.length; i ++ ) {

						const path = paths[ i ];

						// fill

						const fillMaterial = SVGLoader.createFillMaterial( path );

						if ( fillMaterial ) {

							const shapes = path.toShapes();

							for ( let j = 0; j < shapes.length; j ++ ) {

								const shape = shapes[ j ];

								const geometry = new THREE.ShapeGeometry( shape );
								const mesh = new THREE.Mesh( geometry, fillMaterial );
								mesh.renderOrder = renderOrder ++;

								group.add( mesh );

							}

						}

						// stroke

						const strokeMaterial = SVGLoader.createStrokeMaterial( path );

						if ( strokeMaterial ) {

							for ( const subPath of path.subPaths ) {

								const geometry = SVGLoader.pointsToStroke( subPath.getPoints(), path.userData.style );

								if ( geometry ) {

									const mesh = new THREE.Mesh( geometry, strokeMaterial );
									mesh.renderOrder = renderOrder ++;

									group.add( mesh );

								}

							}

						}

					}

					editor.execute( new AddObjectCommand( editor, group ) );

				}, false );
				reader.readAsText( file );

				break;

			}

			case 'usd':
			case 'usda':
			case 'usdc':
			case 'usdz':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { USDLoader } = await import( 'three/addons/loaders/USDLoader.js' );

					const loader = new USDLoader( manager );
					loader.parse( contents, '', function ( group ) {

						group.name = filename;
						editor.execute( new AddObjectCommand( editor, group ) );

					} );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'vox':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { VOXLoader } = await import( 'three/addons/loaders/VOXLoader.js' );

					const { scene } = new VOXLoader().parse( contents );

					scene.name = filename;

					editor.execute( new AddObjectCommand( editor, scene ) );

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'wrl':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { VRMLLoader } = await import( 'three/addons/loaders/VRMLLoader.js' );

					const result = new VRMLLoader().parse( contents );

					editor.execute( new AddObjectCommand( editor, result ) );

				}, false );
				reader.readAsText( file );

				break;

			}

			case 'xyz':

			{

				reader.addEventListener( 'load', async function ( event ) {

					const contents = event.target.result;

					const { XYZLoader } = await import( 'three/addons/loaders/XYZLoader.js' );

					const geometry = new XYZLoader().parse( contents );

					const material = new THREE.PointsMaterial();
					material.vertexColors = geometry.hasAttribute( 'color' );

					const points = new THREE.Points( geometry, material );
					points.name = filename;

					editor.execute( new AddObjectCommand( editor, points ) );

				}, false );
				reader.readAsText( file );

				break;

			}

			case 'zip':

			{

				reader.addEventListener( 'load', async function ( event ) {

					try { await handleZIP( event.target.result, release ); }
					catch ( error ) { console.error( error ); alert( error.message ); }

				}, false );
				reader.readAsArrayBuffer( file );

				break;

			}

			case 'bmp':
			case 'gif':
			case 'jpg':
			case 'jpeg':
			case 'png':
			case 'tga':

				break; // Image files are handled as textures by other loaders

			default:

				console.error( 'Unsupported file format (' + extension + ').' );

				break;

		}

		// Nothing was read for this file (textures, unsupported formats): drop the banner.
		if ( reader.readyState === FileReader.EMPTY ) release();

	};

	function handleJSON( data ) {

		if ( data.metadata === undefined ) { // 2.0

			data.metadata = { type: 'Geometry' };

		}

		if ( data.metadata.type === undefined ) { // 3.0

			data.metadata.type = 'Geometry';

		}

		if ( data.metadata.formatVersion !== undefined ) {

			data.metadata.version = data.metadata.formatVersion;

		}

		switch ( data.metadata.type.toLowerCase() ) {

			case 'buffergeometry':

			{

				const loader = new THREE.BufferGeometryLoader();
				const result = loader.parse( data );

				const mesh = new THREE.Mesh( result );

				editor.execute( new AddObjectCommand( editor, mesh ) );

				break;

			}

			case 'geometry':

				console.error( 'Loader: "Geometry" is no longer supported.' );

				break;

			case 'object':

			{

				const loader = new THREE.ObjectLoader();
				loader.setResourcePath( scope.texturePath );

				loader.parse( data, async function ( result ) {

					try {

						await restoreSibylScene( result, () => { editor.needsContentRender = true; } );
						editor.execute( new AddObjectCommand( editor, result ) );

					} catch ( error ) { console.error( error ); alert( error.message ); }

				} );

				break;

			}

			case 'app':

				editor.fromJSON( data ).catch( error => {

					console.error( error );
					alert( error.message );

				} );

				break;

		}

	}

	async function handleZIP( contents, release ) {

		const zip = unzipSync( new Uint8Array( contents ) );
		const sibylManifest = Object.keys( zip ).find( path => /(^|\/)manifest\.json$/.test( path ) && ! path.startsWith( '__MACOSX/' ) );
		if ( sibylManifest ) {

			const manifest = JSON.parse( strFromU8( zip[ sibylManifest ] ) );
			if ( typeof manifest.schema === 'string' && manifest.schema.startsWith( 'manteia.sibyl.layers/' ) ) {

				await importSibyl( editor, new Uint8Array( contents ), { name: sibylManifest.split( '/' ).at( - 2 ) || 'import' } );
				return;

			}

		}

		// Build a lookup map with NFC-normalized keys to handle
		// unicode normalization differences (e.g. NFD vs NFC)

		const zipLookup = {};

		for ( const path in zip ) {

			zipLookup[ path.normalize( 'NFC' ) ] = zip[ path ];

		}

		const manager = new THREE.LoadingManager();
		manager.setURLModifier( function ( url ) {

			const normalized = decodeURIComponent( url ).normalize( 'NFC' );
			const file = zipLookup[ normalized ];

			if ( file ) {

				console.log( 'Loading', url );

				const blob = new Blob( [ file.buffer ], { type: 'application/octet-stream' } );
				return URL.createObjectURL( blob );

			}

			return url;

		} );

		// Poly

		if ( zip[ 'model.obj' ] && zip[ 'materials.mtl' ] ) {

			const { MTLLoader } = await import( 'three/addons/loaders/MTLLoader.js' );
			const { OBJLoader } = await import( 'three/addons/loaders/OBJLoader.js' );

			const materials = new MTLLoader( manager ).parse( strFromU8( zip[ 'materials.mtl' ] ) );
			const object = new OBJLoader().setMaterials( materials ).parse( strFromU8( zip[ 'model.obj' ] ) );

			editor.execute( new AddObjectCommand( editor, object ) );
			return;

		}

		//

		for ( const path in zip ) {

			const file = zip[ path ];

			const extension = path.split( '.' ).pop().toLowerCase();

			switch ( extension ) {

				case 'fbx':

				{

					const { FBXLoader } = await import( 'three/addons/loaders/FBXLoader.js' );

					const loader = new FBXLoader( manager );
					const object = loader.parse( file.buffer );

					editor.execute( new AddObjectCommand( editor, object ) );

					break;

				}

				case 'glb':
				case 'vrm':

				{

					const loader = await createGLTFLoader();

					await parseGLTF( loader, file.buffer, path, release );

					break;

				}

				case 'gltf':

				{

					const loader = await createGLTFLoader( manager );

					await parseGLTF( loader, strFromU8( file ), path, release );

					break;

				}

			}

		}

	}

	// Parses glTF/GLB data and runs the import wizard; resolves once the import
	// finished, was cancelled, or failed. A VRM gets the MToon material plugins so
	// the file's toon parameters render (WebGPU node material) instead of being
	// dropped for unlit MeshBasicMaterial — materials only, nothing rig-related.
	async function parseGLTF( loader, data, filename, release, auto = false ) {

		try {

			data = await upgradeGLTF1( data, ( uri ) => loader.manager.resolveURL( uri ) );

		} catch ( e ) {

			console.error( 'Loader: Failed to upgrade glTF 1.0 file "' + filename + '"', e );
			loader.dracoLoader.dispose();
			loader.ktx2Loader.dispose();
			if ( auto ) throw e;
			return;

		}

		let toon = null;

		if ( isVRMSource( data ) ) {

			try {

				toon = await import( './toon/ToonLook.js' );
				toon.registerToonPlugins( loader );

			} catch ( e ) {

				console.warn( 'Loader: MToon materials unavailable, loading "' + filename + '" with stock materials', e );
				toon = null;

			}

		}

		return new Promise( function ( resolve, reject ) {

			loader.parse( data, '', async function ( result ) {

				let imported = null;

				try {

					if ( toon ) toon.adoptLoadedToon( result.scene );
					imported = await scope.finishGLTFImport( result, filename, release, auto );

				} catch ( e ) {

					// Import cancelled (a programmatic import has no dialog to cancel, so there it is a failure)
					if ( auto ) { loader.dracoLoader.dispose(); loader.ktx2Loader.dispose(); reject( e ); return; }

				} finally {

					loader.dracoLoader.dispose();
					loader.ktx2Loader.dispose();

				}

				resolve( imported );

			}, function ( error ) {

				console.error( 'Loader: Failed to parse "' + filename + '"', error );
				loader.dracoLoader.dispose();
				loader.ktx2Loader.dispose();
				if ( auto ) reject( error ); else resolve();

			} );

		} );

	}

	async function createGLTFLoader( manager ) {

		const { GLTFLoader } = await import( 'three/addons/loaders/GLTFLoader.js' );
		const { DRACOLoader } = await import( 'three/addons/loaders/DRACOLoader.js' );
		const { KTX2Loader } = await import( 'three/addons/loaders/KTX2Loader.js' );
		const { MeshoptDecoder } = await import( 'three/addons/libs/meshopt_decoder.module.js' );

		const dracoLoader = new DRACOLoader();
		dracoLoader.setDecoderPath( './examples/jsm/libs/draco/gltf/' );

		const ktx2Loader = new KTX2Loader( manager );
		ktx2Loader.setTranscoderPath( './examples/jsm/libs/basis/' );

		editor.signals.rendererDetectKTX2Support.dispatch( ktx2Loader );

		const loader = new GLTFLoader( manager );
		loader.setDRACOLoader( dracoLoader );
		loader.setKTX2Loader( ktx2Loader );
		loader.setMeshoptDecoder( MeshoptDecoder );

		return loader;

	}

}

export { Loader };
