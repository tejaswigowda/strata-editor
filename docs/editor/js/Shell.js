import { UIPanel } from './libs/ui.js';
import { listShaders } from './shaders/shaderSpec.js';
import { helpTopic, helpMissing, helpIndex } from './shaders/shaderDocs.js';
import { AddObjectCommand } from './commands/AddObjectCommand.js';
import { RemoveObjectCommand } from './commands/RemoveObjectCommand.js';
import { SetPositionCommand } from './commands/SetPositionCommand.js';
import { SetRotationCommand } from './commands/SetRotationCommand.js';
import { SetScaleCommand } from './commands/SetScaleCommand.js';
import { SetMaterialColorCommand } from './commands/SetMaterialColorCommand.js';
import { SetMaterialCommand } from './commands/SetMaterialCommand.js';
import { SetValueCommand } from './commands/SetValueCommand.js';
import { SetSubtitlesCommand } from './commands/SetSubtitlesCommand.js';
import { parseSrt, cuesToSrt, normalizeCues } from './intelligence/subtitles.js';
import { reconcileIds, slugCueId, CUE_ID_PATTERN } from './export/captions.js';
import { GroupObjectsCommand } from './commands/GroupObjectsCommand.js';
import { UngroupObjectsCommand } from './commands/UngroupObjectsCommand.js';
import { SetLabelCommand } from './commands/SetLabelCommand.js';
import { SetClassCommand } from './commands/SetClassCommand.js';
import { MultiCmdsCommand } from './commands/MultiCmdsCommand.js';
import { lintScene, assertLabelled, formatViolations, isDefaultName } from './intelligence/sceneLint.js';
import { createVerifyPanel } from './import/VerifyPanel.js';
import { AI_MODELS, SYSTEM_PROMPT, SCENE_QA_PROMPT, buildSystemPrompt } from './AIPrompt.js';
import { extractCode, buildMessages, buildQAMessages, sceneContextString, addressablePartsBlock } from './AIUtils.js';
import { AIEngine, getModelList } from './AIEngine.js';
import { objectToJS, sceneToJS } from './scene/codegen.js';
import { simplifyAllCameras } from './intelligence/cameraMoveEdit.js';
import { importSibyl, publishSibyl, installSibylShellTwins } from './intelligence/sibylImport.js';
import { sceneEqual } from './scene/sceneEqual.js';
import { stampExport } from './export/glbStamp.js';
import { exportWarnings } from './export/records.js';
import { summarizeScene as summarizeSceneFull, getSize, getTopY, getWorldCenter, searchableLabel } from './scene/summarize.js';
import { booleanUnion, booleanSubtract, booleanIntersect } from './mesh/ops/boolean.js';
import { mirrorMesh } from './mesh/ops/mirror.js';
import { arrayDuplicate } from './mesh/ops/array.js';
import { subdivide } from './mesh/ops/subdivide.js';
import { serializeForAI as opsSchema } from './mesh/ops/index.js';
import { EditModeController } from './mesh/EditModeController.js';
import { extrude }     from './mesh/ops/extrude.js';
import { inset }       from './mesh/ops/inset.js';
import { bevel }       from './mesh/ops/bevel.js';
import { deleteFaces } from './mesh/ops/delete.js';
import { weld }        from './mesh/ops/weld.js';
import { planarUV, boxUV } from './mesh/ops/uv.js';
import { soften }      from './mesh/ops/soften.js';
import { sculpt }      from './mesh/ops/sculpt.js';
import { SceneIntelligence, findByDescription, describeObject, listCandidates, resolvePartAI } from './intelligence/sceneIndex.js';
import { findParts } from './intelligence/sceneIndex.js';
import * as selectorEngine from './intelligence/selectorEngine.js';
import { selectorCounts } from './intelligence/vocabInjection.js';
import { buildConstrainedOpsSchema, buildReasonConstrainedOpsSchema, buildCandidateConstrainedOpsSchema, findSharedMaterials } from './intelligence/editOps.js';
import { holdTimelineAt, syncTimeline } from './intelligence/timelineController.js';
import { rankSelectorCandidates, buildCandidateInjection, candidateIds, resolveEmittedSelector, tryHostResolve, ESCAPE_ID, makeDisambiguationMemory, buildSelectorIndex, segmentRequest, dedupeResolvedOps } from './intelligence/selectorIndex.js';
import { classifyOpVerb } from './intelligence/opResolve.js';
import { canonicalizeColorOnlySetMaterial } from './intelligence/argNormalize.js';
import { runEditMatrix, newMatrix, recordRun, formatMatrix, validateCondition } from './ai/editMatrix.js';
import { createRecorder, createIdbStore, makeRunId, chooseRepeat, mergeProvenance, toJsonl, sha256Hex, pathFor, effectiveMaxTokens, temperatureForwarded, readOllamaProvenance, readOllamaEffectiveContext } from './ai/evalCapture.js';
import { colorBase as editColorBase } from './ai/editEval.js';
import { listClientModels, getClientConfig, isClientModel, makeClientEngine, openClientAPIDialog, isLocalOllama } from './ai/clientAPI.js';
import { diagnoseImport, diagnosticMessages } from './import/diagnostics.js';
import { labelImportedAsset } from './import/labelPass.js';
import { executeRecipeOp } from './intelligence/animationRecipes.js';
import { op as runOp, ops as runOps, makeQuery, OP_VOCABULARY, REFUSAL_CODES } from './intelligence/opPrimitive.js';
import { makeMotion } from './intelligence/motionEditOps.js';
import { makeSegment } from './intelligence/meshSegment.js';
import { indexSubtree } from './intelligence/descriptors.js';
import { rankItems, historyBoosts, enclosingCall, memberContext, argumentChoices, membersOf, signatureFor, buildStarters, hintOf } from './shellComplete.js';
import { colorToName } from './intelligence/colorName.js';
import { whatsVisible, whatsAt } from './intelligence/gpuPick.js';
import { lassoSelect } from './intelligence/lassoSelect.js';
import { snapshotScene, sceneDiff, confirmChange, diffSummary, inspectScene } from './intelligence/observe.js';
import { buildIndex, retrieveForPrompt, findAPI } from './ai/apiIndex.js';
import { validateCode } from './ai/validate.js';
import { runAgentic } from './ai/agentLoop.js';
import { EVAL_PROMPTS, runEval, formatTable, shouldSuggestPower } from './ai/eval.js';
import { exportNameFor } from './export/exportNames.js';
import { PACKAGING, RECORD_SCHEMA, validateRecordJson } from './export/records.js';

// Map common shape words to the substring found in geometry.type, so findObject
// can resolve "red sphere" even when the object's name carries neither word.
const TYPE_WORDS = {
	sphere: 'sphere', ball: 'sphere',
	box: 'box', cube: 'box',
	cylinder: 'cylinder', tube: 'cylinder',
	cone: 'cone',
	plane: 'plane',
	torus: 'torus', donut: 'torus', ring: 'ring',
	capsule: 'capsule', circle: 'circle',
};



function Shell( editor ) {

	installSibylShellTwins();
	const signals = editor.signals;

	// The toon module (WebGPU MToon) is loaded in the background so toon() / toonMaterial() are
	// synchronous for the shell; a failure leaves the rest of the shell untouched.
	let toonLook = null;
	import( './toon/ToonLook.js' ).then( m => { toonLook = m; } ).catch( e => console.warn( 'Shell: toon look unavailable', e ) );

	// Same for the shader library (guides/SHADERS.md): shader() / mtoon() / unshader() stay synchronous.
	let shaderLib = null;
	import( './shaders/ShaderLibrary.js' ).then( m => { shaderLib = m; } ).catch( e => console.warn( 'Shell: shader library unavailable', e ) );
	const shaderTargets = ( target, verb = 'shader' ) => {

		if ( target && Array.isArray( target.nodes ) ) return target.nodes;
		if ( Array.isArray( target ) ) return target.filter( Boolean );
		if ( typeof target === 'string' ) {

			// a name first ("LittlestTokyo.glb" is not a selector), then a selector
			const byName = editor.scene.getObjectByName( target );
			const found = byName ? [ byName ] : selectorEngine.query( editor.scene, target );
			if ( ! found.length ) throw new Error( `${ verb }: nothing matches "${ target }"` );
			return found;

		}
		if ( target && target.isObject3D ) return [ target ];
		throw new Error( `${ verb }: the target must be an object, an array of objects, or a name / selector string` );

	};
	const shaderOpts = ( roots, opts = {} ) => ( {
		skipOutlines: opts.skipOutlines !== false,
		filter: opts.scope === 'self' ? ( m => roots.includes( m ) ) : opts.filter,
	} );
	const needShaderLib = verb => {

		if ( ! shaderLib ) throw new Error( `${ verb }: the shader library is still loading (or failed to load; see the console); try again in a moment` );
		return shaderLib;

	};

	let faceBind = null;
	import( './facebind/runtime.js' ).then( m => { faceBind = m; } ).catch( e => console.warn( 'Shell: face bind runtime unavailable', e ) );
	let faceRefine = null;
	import( './face/FaceRefine.js' ).then( m => { faceRefine = m; } ).catch( e => console.warn( 'Shell: face refine unavailable', e ) );

	const container = new UIPanel();
	container.setId( 'shell' );
	container.setDisplay( '' );

	// ── Header bar ────────────────────────────────────────────────────────────

	const header = document.createElement( 'div' );
	header.id = 'shell-header';

	const headerTitle = document.createElement( 'span' );
	headerTitle.id = 'shell-header-title';
	headerTitle.textContent = 'JS Shell';

	const modelSelect = document.createElement( 'select' );
	modelSelect.id = 'shell-model-select';

	// ── Vetted Models for Production Mode ──────────────────────────────────────
	// In production (not DEV=1), only these models are shown in the dropdown.
	// Each model specifies the model_id that must be matched exactly.
	const vettedModels = [
		{
			model_id: 'Qwen2.5-Coder-1.5B-Instruct-q4f32_1-MLC',
			description: 'Fast code generation (Qwen 1.5B, 1.8 GB RAM required)',
		},
		{
			model_id: 'Qwen2.5-Coder-3B-Instruct-q4f32_1-MLC',
			description: 'Powerful code generation (Qwen 3B, 2.8 GB RAM required)',
		},
		{
			model_id: 'Qwen2.5-Coder-7B-Instruct-q4f32_1-MLC',
			description: 'High-quality code generation (Qwen 7B, 5.8 GB RAM required)',
		}
	];

	// Populate from WebLLM's full built-in model registry (same pattern as webllm-eg).
	// Each option shows: model_id -- X.X GB  (or MB for small models)
	function fmtVram( mb ) {

		if ( mb == null ) return '';
		if ( mb >= 1024 ) return '  \u2014  ' + ( mb / 1024 ).toFixed( 1 ) + ' GB';
		return '  \u2014  ' + Math.round( mb ) + ' MB';

	}

	// Keywords that identify code-generation models
	const CODE_KEYWORDS = [ 'coder', 'code', 'deepseek', 'starcoder', 'codellama', 'codestral' ];

	// General-purpose model families to surface alongside the coder models so the
	// user can switch between them: Phi, Gemma, Mistral, Llama.
	const MODEL_KEYWORDS = [ 'phi', 'gemma', 'mistral', 'llama' ];

	const DROPDOWN_KEYWORDS = [ ...CODE_KEYWORDS, ...MODEL_KEYWORDS ];

	// Surface the fast half-precision builds and the full-precision q4f32 builds.
	// On WebGPU the q4f32_1 variants run ~half the speed and use ~2x the memory of
	// the q4f16_1 build, so they're tagged "(slower)" in the dropdown to set
	// expectations; unquantized q0f* variants are still excluded as impractical.
	const quantTag = ( id ) => {

		const lower = id.toLowerCase();
		if ( lower.includes( 'q4f16' ) ) return '';
		if ( lower.includes( 'q4f32' ) ) return '  \u2014  (slower)';
		return null; // not an offered quantization

	};

	// The dev server (server.js) advertises its /api routes with a Server-Timing header. A static host has none, so skip
	// the probes there instead of logging two 404s on every load.
	const hasDevApi = ( performance.getEntriesByType( 'navigation' )[ 0 ]?.serverTiming || [] ).some( t => t.name === 'strata-api' );

	// Populate WebLLM models with proper filtering based on DEV mode
	( async () => {
		let productionMode = true;
		if ( hasDevApi ) try {
			const res = await fetch( '/api/config' );
			const config = await res.json();
			productionMode = ! config.dev;
		} catch ( e ) {
			console.debug( 'Config endpoint unavailable, assuming production mode' );
		}

		getModelList()
			.filter( m => {
				// In production mode, only show vetted models
				if ( productionMode ) {
					return vettedModels.some( v => v.model_id === m.model_id );
				}
				// In DEV mode, show all local models with valid quantizations
				return quantTag( m.model_id ) !== null;
			} )
			.forEach( m => {

				const opt = document.createElement( 'option' );
				opt.value = m.model_id;
				
				// In production mode, use vetted model description as label; in DEV mode use model_id
				if ( productionMode ) {
					const vetted = vettedModels.find( v => v.model_id === m.model_id );
					opt.textContent = vetted.description;
				} else {
					opt.textContent = m.model_id + fmtVram( m.vram_required_MB ) + quantTag( m.model_id );
				}
				
				modelSelect.appendChild( opt );

			} );

		// Set default preferred model
		const PREFERRED = [
			'Qwen2.5-Coder-1.5B-Instruct-q4f16_1-MLC',
			'Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC',
			'Llama-3.2-1B-Instruct-q4f32_1-MLC',
			'Llama-3.2-1B-Instruct-q4f16_1-MLC',
		];
		for ( const p of PREFERRED ) {
			const found = [ ...modelSelect.options ].find( o => o.value === p );
			if ( found ) { modelSelect.value = p; break; }
		}

		// Load external API models (Ollama, OpenAI, Claude) if available
		if ( hasDevApi ) try {

			const res = await fetch( '/api/models' );
			const data = await res.json();

			if ( data.models && data.models.length > 0 ) {

				// Add separator for external models
				const webllmCount = modelSelect.options.length;
				if ( webllmCount > 0 ) {

					const sep = document.createElement( 'option' );
					sep.disabled = true;
					sep.textContent = '─── External APIs ───';
					modelSelect.appendChild( sep );

				}

				// Add each external model
				data.models.forEach( m => {

					// Skip WebLLM models (already in dropdown)
					if ( m.source === 'webllm' ) return;

					const opt = document.createElement( 'option' );
					opt.value = m.id;
					opt.dataset.source = m.source;  // Store the source for later
					opt.textContent = m.label;
					modelSelect.appendChild( opt );

				} );

			}

		} catch ( e ) {

			// External API check failed, silently continue with WebLLM only
			console.debug( 'External models not available', e.message );

		}

	} )()

	// ── Client-side external API models (browser → provider) ──────────────────
	// Coexists with the DEV-mode server proxy above. Adds a separator + one option
	// per configured client provider. Re-run after the config dialog saves so new
	// providers appear without a page reload.
	function refreshClientModels() {

		[ ...modelSelect.options ].forEach( o => {

			if ( o.dataset.source === 'client' || o.dataset.clientSep === '1' ) o.remove();

		} );

		const clientModels = listClientModels();
		if ( clientModels.length === 0 ) return;

		const sep = document.createElement( 'option' );
		sep.disabled = true;
		sep.dataset.clientSep = '1';
		sep.textContent = '─── Client APIs (browser) ───';
		modelSelect.appendChild( sep );

		clientModels.forEach( m => {

			const opt = document.createElement( 'option' );
			opt.value = m.value;
			opt.dataset.source = 'client';
			opt.textContent = m.label;
			modelSelect.appendChild( opt );

		} );

	}

	refreshClientModels();

	// Restore previously used model (weights already cached in browser)
	const _savedModel = localStorage.getItem( 'shell-ai-model' );
	if ( _savedModel ) modelSelect.value = _savedModel;

	const loadBtn = document.createElement( 'button' );
	loadBtn.id = 'shell-load-btn';
	loadBtn.textContent = 'Load AI';

	// Unload the current model so a different one can be loaded (switch models).
	// Hidden until a model is ready.
	const unloadBtn = document.createElement( 'button' );
	unloadBtn.id = 'shell-unload-btn';
	unloadBtn.textContent = 'Unload';
	unloadBtn.title = 'Unload the current model so you can switch to a different one';
	unloadBtn.style.display = 'none';

	// Configure a client-side external API (browser → provider). Opens a dialog to
	// add OpenAI / Anthropic / Ollama / custom endpoints; saved ones appear in the
	// model dropdown. This is independent of (and coexists with) the DEV proxy.
	const configApiBtn = document.createElement( 'button' );
	configApiBtn.id = 'shell-config-api-btn';
	configApiBtn.textContent = 'API';
	configApiBtn.title = 'Configure a client-side external API (browser → provider). Coexists with the DEV-mode server proxy.';
	configApiBtn.addEventListener( 'click', () => {

		openClientAPIDialog( { onSaved: () => refreshClientModels() } );

	} );

	// ── Mutable toggle ─────────────────────────────────────────────────────────
	// When CHECKED the AI may generate + EXECUTE code and mutate the scene (the full
	// agentic path). When UNCHECKED the panel is READ-ONLY: every prompt is answered
	// Read-only mode only: AI answers questions about the scene but never executes code.
	// Generated code is shown with a "Run" button — user controls execution.
	// This eliminates the 45s mutable mode prefill delay while keeping 2s read-only speed.
	const mutableWrap = document.createElement( 'label' );
	mutableWrap.id = 'shell-mutable-wrap';
	mutableWrap.style.display = 'none';  // Hide: read-only only now

	const mutableCheckbox = document.createElement( 'input' );
	mutableCheckbox.type = 'checkbox';
	mutableCheckbox.id = 'shell-mutable-checkbox';
	mutableCheckbox.checked = false;  // Always off

	const mutableText = document.createElement( 'span' );
	mutableText.textContent = 'Mutable';

	mutableWrap.appendChild( mutableCheckbox );
	mutableWrap.appendChild( mutableText );

	const isMutable = () => false;  // Always read-only

	function updateAIPlaceholder() {

		if ( aiInput.disabled ) return;
		aiInput.placeholder = 'Ask about the scene… (Enter)';

	}

	const stopBtn = document.createElement( 'button' );
	stopBtn.id = 'shell-stop-btn';
	stopBtn.innerHTML = '<svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true"><rect width="11" height="11" rx="1.5" fill="currentColor"/></svg>';
	stopBtn.setAttribute( 'aria-label', 'Stop AI' );
	stopBtn.title = 'Stop the current AI generation';
	stopBtn.style.display = 'none';

	const clearBtn = document.createElement( 'button' );
	clearBtn.textContent = 'Clear';
	clearBtn.title = 'Clear console output';
	clearBtn.style.padding = '4px 8px';
	clearBtn.style.fontSize = '12px';
	clearBtn.style.backgroundColor = 'transparent';
	clearBtn.style.border = '1px solid #555';
	clearBtn.style.color = '#999';
	clearBtn.style.borderRadius = '3px';
	clearBtn.style.cursor = 'pointer';
	clearBtn.style.marginLeft = '8px';

	const aiStatus = document.createElement( 'span' );
	aiStatus.id = 'shell-ai-status';

	header.appendChild( headerTitle );
	header.appendChild( modelSelect );
	header.appendChild( loadBtn );
	header.appendChild( unloadBtn );
	header.appendChild( configApiBtn );
	header.appendChild( mutableWrap );
	header.appendChild( clearBtn );
	container.dom.appendChild( header );

	// ── First-run hint ────────────────────────────────────────────────────────
	// JavaScript needs nothing; the AI helper is an opt-in download. Says so, with the size.

	const hint = document.createElement( 'div' );
	hint.id = 'shell-hint';
	container.dom.appendChild( hint );

	// ── Progress bar (shown during model load) ────────────────────────────────

	const progressWrap = document.createElement( 'div' );
	progressWrap.id = 'shell-progress-wrap';
	progressWrap.style.display = 'none';

	const progressBar = document.createElement( 'div' );
	progressBar.id = 'shell-progress-bar';
	progressWrap.appendChild( progressBar );
	container.dom.appendChild( progressWrap );

	// ── Output area ───────────────────────────────────────────────────────────

	const output = document.createElement( 'div' );
	output.id = 'shell-output';
	container.dom.appendChild( output );

	// Clear button handler
	clearBtn.addEventListener( 'click', function () {
		output.innerHTML = '';
	} );

	// ── AI input row ──────────────────────────────────────────────────────────

	const aiRow = document.createElement( 'div' );
	aiRow.id = 'shell-ai-row';

	const aiPromptLabel = document.createElement( 'span' );
	aiPromptLabel.className = 'shell-prompt shell-ai-label';
	aiPromptLabel.textContent = 'AI';

	const aiInput = document.createElement( 'input' );
	aiInput.id = 'shell-ai-input';
	aiInput.type = 'text';
	aiInput.spellcheck = false;
	aiInput.autocomplete = 'off';
	aiInput.placeholder = 'Optional AI: click Load AI first (~1.8 GB)';
	aiInput.disabled = true;

	aiRow.appendChild( aiPromptLabel );
	aiRow.appendChild( aiInput );
	aiRow.appendChild( aiStatus );
	aiRow.appendChild( stopBtn );
	container.dom.appendChild( aiRow );

	// ── JS input row ──────────────────────────────────────────────────────────

	const inputRow = document.createElement( 'div' );
	inputRow.id = 'shell-input-row';

	const prompt = document.createElement( 'span' );
	prompt.className = 'shell-prompt';
	prompt.textContent = '> ';

	const input = document.createElement( 'textarea' );
	input.id = 'shell-input';
	input.spellcheck = false;
	input.autocomplete = 'off';
	input.rows = 1;
	input.placeholder = 'JavaScript, no AI needed. Tab completes, ↑↓ history (try help)';

	inputRow.appendChild( prompt );
	inputRow.appendChild( input );
	container.dom.appendChild( inputRow );

	// ── Autocomplete ──────────────────────────────────────────────────────────

	const acDropdown = document.createElement( 'div' );
	acDropdown.className = 'shell-autocomplete';
	inputRow.appendChild( acDropdown );

	// Static word list: 3DOM shell globals + common JS built-ins
	const AC_WORDS = [
		// ── Core globals ──
		{ w: 'editor', k: 'var' }, { w: 'THREE', k: 'var' }, { w: 'scene', k: 'var' },
		{ w: 'camera', k: 'var' }, { w: 'renderer', k: 'var' },

		// ── Commands ──
		{ w: 'AddObjectCommand', k: 'class' }, { w: 'RemoveObjectCommand', k: 'class' },
		{ w: 'SetPositionCommand', k: 'class' }, { w: 'SetRotationCommand', k: 'class' },
		{ w: 'SetScaleCommand', k: 'class' }, { w: 'SetMaterialColorCommand', k: 'class' },
		{ w: 'SetMaterialCommand', k: 'class' }, { w: 'SetValueCommand', k: 'class' },

		// ── Geometry ──
		{ w: 'BoxGeometry', k: 'class' }, { w: 'SphereGeometry', k: 'class' },
		{ w: 'CylinderGeometry', k: 'class' }, { w: 'ConeGeometry', k: 'class' },
		{ w: 'PlaneGeometry', k: 'class' }, { w: 'TorusGeometry', k: 'class' },
		{ w: 'TorusKnotGeometry', k: 'class' }, { w: 'CircleGeometry', k: 'class' },
		{ w: 'CapsuleGeometry', k: 'class' }, { w: 'LatheGeometry', k: 'class' },
		{ w: 'TubeGeometry', k: 'class' }, { w: 'ExtrudeGeometry', k: 'class' },
		{ w: 'ShapeGeometry', k: 'class' }, { w: 'Shape', k: 'class' },
		{ w: 'Path', k: 'class' }, { w: 'CatmullRomCurve3', k: 'class' },
		{ w: 'QuadraticBezierCurve3', k: 'class' }, { w: 'CubicBezierCurve3', k: 'class' },

		// ── Materials ──
		{ w: 'MeshStandardMaterial', k: 'class' }, { w: 'MeshBasicMaterial', k: 'class' },
		{ w: 'MeshPhongMaterial', k: 'class' }, { w: 'MeshLambertMaterial', k: 'class' },
		{ w: 'MeshPhysicalMaterial', k: 'class' }, { w: 'LineBasicMaterial', k: 'class' },

		// ── Objects ──
		{ w: 'Mesh', k: 'class' }, { w: 'Group', k: 'class' }, { w: 'Line', k: 'class' },
		{ w: 'Points', k: 'class' },

		// ── Lights ──
		{ w: 'DirectionalLight', k: 'class' }, { w: 'PointLight', k: 'class' },
		{ w: 'AmbientLight', k: 'class' }, { w: 'SpotLight', k: 'class' },

		// ── Math ──
		{ w: 'Color', k: 'class' }, { w: 'Vector3', k: 'class' },
		{ w: 'Vector2', k: 'class' }, { w: 'Euler', k: 'class' },
		{ w: 'Quaternion', k: 'class' },

		// ── Animation ──
		{ w: 'AnimationClip', k: 'class' }, { w: 'VectorKeyframeTrack', k: 'class' },
		{ w: 'QuaternionKeyframeTrack', k: 'class' }, { w: 'NumberKeyframeTrack', k: 'class' },
		{ w: 'ColorKeyframeTrack', k: 'class' }, { w: 'BooleanKeyframeTrack', k: 'class' },

		// ── Texture helpers ──
		{ w: 'makeTexture', k: 'fn' }, { w: 'makeCheckerTex', k: 'fn' }, { w: 'makeGridTex', k: 'fn' },

		// ── Codegen ──
		{ w: 'showJS', k: 'fn' }, { w: 'objectToJS', k: 'fn' }, { w: 'sceneToJS', k: 'fn' },
		{ w: 'sceneEqual', k: 'fn' }, { w: 'summarize', k: 'fn' },

		// ── Object lookup ──
		{ w: 'findObject', k: 'fn' }, { w: 'findAll', k: 'fn' },
		{ w: 'findOfType', k: 'fn' }, { w: 'findNear', k: 'fn' },

		// ── Scene intelligence ──
		{ w: 'findByDescription', k: 'fn' }, { w: 'describeObject', k: 'fn' },
		{ w: 'listCandidates', k: 'fn' }, { w: 'resolvePartAI', k: 'fn' },
		{ w: 'findParts', k: 'fn' }, { w: 'diagnoseImport', k: 'fn' },
		{ w: 'relabelAsset', k: 'fn' }, { w: 'verifyImport', k: 'fn' },

		// ── Labels / classes ──
		{ w: 'relabel', k: 'fn' }, { w: 'setActor', k: 'fn' }, { w: 'saveAttribution', k: 'fn' }, { w: 'tagClass', k: 'fn' }, { w: 'untagClass', k: 'fn' },

		// ── Selectors ──
		{ w: '$S', k: 'fn' }, { w: '$M', k: 'fn' }, { w: 'SEG', k: 'var' }, { w: 'Pick', k: 'fn' }, { w: 'pick', k: 'fn' },
		{ w: 'query', k: 'fn' }, { w: 'queryOne', k: 'fn' },
		{ w: 'isValidSelector', k: 'fn' }, { w: 'listSelectors', k: 'fn' },
		{ w: 'subtitles', k: 'fn' }, { w: 'setSubtitles', k: 'fn' }, { w: 'importSrt', k: 'fn' }, { w: 'exportSrt', k: 'fn' },
		{ w: 'holdTimelineAt', k: 'fn' },
		{ w: 'importSibyl', k: 'fn' }, { w: 'publishSibyl', k: 'fn' },
		{ w: 'sibylFov', k: 'fn' }, { w: 'sibylDepth', k: 'fn' }, { w: 'sibylWorld', k: 'fn' }, { w: 'sibylPlate', k: 'fn' },

		// ── Ops ──
		{ w: 'op', k: 'fn' }, { w: 'ops', k: 'fn' }, { w: 'listOps', k: 'fn' },
		{ w: 'OP_VOCABULARY', k: 'var' },

		// ── Agentic tools ──
		{ w: 'findAPI', k: 'fn' }, { w: 'whatsVisible', k: 'fn' },
		{ w: 'whatsAt', k: 'fn' }, { w: 'lasso', k: 'fn' },

		// ── Modeling ──
		{ w: 'booleanUnion', k: 'fn' }, { w: 'booleanSubtract', k: 'fn' },
		{ w: 'booleanIntersect', k: 'fn' }, { w: 'mirrorMesh', k: 'fn' },
		{ w: 'arrayDuplicate', k: 'fn' }, { w: 'subdivide', k: 'fn' },

		// ── Scene / UI parity ──
		{ w: 'addLight', k: 'fn' }, { w: 'setBackground', k: 'fn' },
		{ w: 'setFog', k: 'fn' }, { w: 'clearFog', k: 'fn' },
		{ w: 'setEnvironment', k: 'fn' }, { w: 'groupSelection', k: 'fn' },
		{ w: 'ungroupSelection', k: 'fn' }, { w: 'isolate', k: 'fn' },
		{ w: 'soloClass', k: 'fn' }, { w: 'showAll', k: 'fn' },
		{ w: 'undo', k: 'fn' }, { w: 'redo', k: 'fn' }, { w: 'clearScene', k: 'fn' },

		// ── Exporters ──
		{ w: 'exportGLB', k: 'fn' }, { w: 'exportGLTF', k: 'fn' },
		{ w: 'exportOBJ', k: 'fn' }, { w: 'exportSTL', k: 'fn' },
		{ w: 'exportPLY', k: 'fn' },

		// ── Spatial helpers ──
		{ w: 'getSize', k: 'fn' }, { w: 'getTopY', k: 'fn' },
		{ w: 'getCenter', k: 'fn' }, { w: 'placeOnTop', k: 'fn' },
		{ w: 'lineFromPoints', k: 'fn' },

		// ── Animation helpers ──
		{ w: 'addClip', k: 'fn' }, { w: 'addSpinClip', k: 'fn' },

		// ── Furniture builders ──
		{ w: 'makeTable', k: 'fn' }, { w: 'makeChair', k: 'fn' },

		// ── Edit mode ──
		{ w: 'enterEditMode', k: 'fn' }, { w: 'exitEditMode', k: 'fn' },
		{ w: 'extrude', k: 'fn' }, { w: 'inset', k: 'fn' }, { w: 'bevel', k: 'fn' },
		{ w: 'deleteFaces', k: 'fn' }, { w: 'weld', k: 'fn' },
		{ w: 'planarUV', k: 'fn' }, { w: 'boxUV', k: 'fn' },
		{ w: 'selectFaces', k: 'fn' }, { w: 'selectVertices', k: 'fn' },
		{ w: 'selectEdges', k: 'fn' }, { w: 'clearSelection', k: 'fn' },
		{ w: 'selectTopFaces', k: 'fn' }, { w: 'selectFacingUp', k: 'fn' },
		{ w: 'selectBoundaryEdges', k: 'fn' },

		// ── Misc ──
		{ w: 'fetchAPI', k: 'fn' }, { w: 'askScene', k: 'fn' },
		{ w: 'toon', k: 'fn' }, { w: 'toonMaterial', k: 'fn' }, { w: 'shader', k: 'fn' }, { w: 'shaders', k: 'fn' }, { w: 'unshader', k: 'fn' }, { w: 'mtoon', k: 'fn' }, { w: 'refineFace', k: 'fn' }, { w: 'driveFace', k: 'fn' }, { w: 'simplifyCameras', k: 'fn' },
		{ w: 'evalAI', k: 'fn' }, { w: 'evalEditMatrix', k: 'fn' },
		{ w: 'saveEvalRows', k: 'fn' }, { w: 'exportEvalData', k: 'fn' }, { w: 'listEvalRuns', k: 'fn' }, { w: 'setEvalMeta', k: 'fn' }, { w: 'getAvailableModels', k: 'fn' },
		{ w: 'askExternal', k: 'fn' }, { w: 'checkApiHealth', k: 'fn' },

		// ── JS built-ins ──
		{ w: 'Math', k: 'obj' }, { w: 'console', k: 'obj' }, { w: 'JSON', k: 'obj' },
		{ w: 'Array', k: 'obj' }, { w: 'Object', k: 'obj' }, { w: 'String', k: 'obj' },
		{ w: 'Number', k: 'obj' }, { w: 'Boolean', k: 'obj' }, { w: 'Date', k: 'obj' },
		{ w: 'RegExp', k: 'obj' }, { w: 'Map', k: 'obj' }, { w: 'Set', k: 'obj' },
		{ w: 'Promise', k: 'obj' }, { w: 'parseInt', k: 'fn' }, { w: 'parseFloat', k: 'fn' },
		{ w: 'isNaN', k: 'fn' }, { w: 'isFinite', k: 'fn' }, { w: 'setTimeout', k: 'fn' },
		{ w: 'setInterval', k: 'fn' }, { w: 'clearTimeout', k: 'fn' },
		{ w: 'clearInterval', k: 'fn' }, { w: 'requestAnimationFrame', k: 'fn' },

		// ── JS keywords ──
		{ w: 'const', k: 'kw' }, { w: 'let', k: 'kw' }, { w: 'var', k: 'kw' },
		{ w: 'function', k: 'kw' }, { w: 'return', k: 'kw' }, { w: 'if', k: 'kw' },
		{ w: 'else', k: 'kw' }, { w: 'for', k: 'kw' }, { w: 'while', k: 'kw' },
		{ w: 'switch', k: 'kw' }, { w: 'case', k: 'kw' }, { w: 'break', k: 'kw' },
		{ w: 'continue', k: 'kw' }, { w: 'new', k: 'kw' }, { w: 'this', k: 'kw' },
		{ w: 'typeof', k: 'kw' }, { w: 'instanceof', k: 'kw' }, { w: 'delete', k: 'kw' },
		{ w: 'void', k: 'kw' }, { w: 'throw', k: 'kw' }, { w: 'try', k: 'kw' },
		{ w: 'catch', k: 'kw' }, { w: 'finally', k: 'kw' }, { w: 'async', k: 'kw' },
		{ w: 'await', k: 'kw' }, { w: 'true', k: 'kw' }, { w: 'false', k: 'kw' },
		{ w: 'null', k: 'kw' }, { w: 'undefined', k: 'kw' },
	];

	// ── $S() chainable method completions ─────────────────────────────────────
	const AC_CHAIN_METHODS = [
		// Edit ops
		{ w: 'recolor', k: 'method', h: "(color)" },
		{ w: 'move', k: 'method', h: "(dx, dy, dz)" },
		{ w: 'rotate', k: 'method', h: "(axis, degrees)" },
		{ w: 'scale', k: 'method', h: "(factor, axis?)" },
		{ w: 'delete', k: 'method', h: "()" },
		{ w: 'duplicate', k: 'method', h: "(dx, dy, dz)" },
		{ w: 'retexture', k: 'method', h: "(texture)" },
		{ w: 'setMaterial', k: 'method', h: "(props)" },
		{ w: 'setOpacity', k: 'method', h: "(0–1)" },
		{ w: 'setVisible', k: 'method', h: "(bool)" },
		{ w: 'show', k: 'method', h: "()" },
		{ w: 'hide', k: 'method', h: "()" },
		{ w: 'wireframe', k: 'method', h: "(bool)" },
		{ w: 'moveTo', k: 'method', h: "(x, y, z)" },
		{ w: 'rotateTo', k: 'method', h: "(x, y, z)" },
		{ w: 'scaleTo', k: 'method', h: "(factor)" },
		{ w: 'reset', k: 'method', h: "()" },
		{ w: 'lookAt', k: 'method', h: "(target)" },
		// Camera moves (guides/CAMERA_PATHS.md): the same keyed track the viewport edits
		{ w: 'keys', k: 'method', h: "()  list the camera's keys" },
		{ w: 'keyAt', k: 'method', h: "(t, { pos, lookAt, fov })" },
		{ w: 'cameraMove', k: 'method', h: "('push'|'pull'|'orbit'|'truck'|'crane'|'drift', { start, end, amount })  one-click move for a shot camera" },
		{ w: 'keyFromView', k: 'method', h: "(t?)  from the Edit Camera" },
		{ w: 'moveKey', k: 'method', h: "(i, { pos, lookAt, fov, time })" },
		{ w: 'deleteKey', k: 'method', h: "(i)" },
		{ w: 'smooth', k: 'method', h: "(true|false)" },
		{ w: 'simplify', k: 'method', h: "(tolerance | 'tight'|'normal'|'loose' | { tolerance, rotation, fov, maxKeys, keepBeats })" },
		{ w: 'simplifyPreview', k: 'method', h: "(opts?)  { before, after } without changing anything" },
		{ w: 'setKeys', k: 'method', h: "([{ t, pos, lookAt, fov }], { smooth })" },
		{ w: 'selectKey', k: 'method', h: "(i, 'key'|'look')" },
		{ w: 'asCommand', k: 'method', h: "()  the command that rebuilds this move" },
		// Material props
		{ w: 'metalness', k: 'prop', h: "(0–1)" },
		{ w: 'roughness', k: 'prop', h: "(0–1)" },
		{ w: 'emissive', k: 'prop', h: "(color)" },
		{ w: 'emissiveIntensity', k: 'prop', h: "(value)" },
		{ w: 'flatShading', k: 'prop', h: "(bool)" },
		{ w: 'doubleSided', k: 'prop', h: "(bool)" },
		{ w: 'setColor', k: 'method', h: "(color)" },
		// Shadow / render
		{ w: 'castShadow', k: 'prop', h: "(bool)" },
		{ w: 'receiveShadow', k: 'prop', h: "(bool)" },
		{ w: 'frustumCulled', k: 'prop', h: "(bool)" },
		{ w: 'renderOrder', k: 'prop', h: "(n)" },
		// Light props
		{ w: 'intensity', k: 'prop', h: "(value)" },
		{ w: 'lightColor', k: 'prop', h: "(color)" },
		{ w: 'groundColor', k: 'prop', h: "(color)" },
		{ w: 'distance', k: 'prop', h: "(value)" },
		{ w: 'angle', k: 'prop', h: "(radians)" },
		{ w: 'penumbra', k: 'prop', h: "(0–1)" },
		{ w: 'decay', k: 'prop', h: "(value)" },
		// Camera props
		{ w: 'fov', k: 'prop', h: "(degrees)" },
		{ w: 'near', k: 'prop', h: "(value)" },
		{ w: 'far', k: 'prop', h: "(value)" },
		// Animation recipes
		{ w: 'bounce', k: 'anim', h: "(height, duration)" },
		{ w: 'pulse', k: 'anim', h: "(scale, duration)" },
		{ w: 'fade', k: 'anim', h: "(from, to, duration)" },
		{ w: 'orbit', k: 'anim', h: "(center, radius, duration)" },
		{ w: 'shake', k: 'anim', h: "(intensity, duration)" },
		{ w: 'flyTo', k: 'anim', h: "(x, y, z, duration)" },
		{ w: 'turnTo', k: 'anim', h: "(x, y, z, duration)" },
		{ w: 'spin', k: 'anim', h: "(axis, speed)" },
		{ w: 'fadeIn', k: 'anim', h: "(duration)" },
		{ w: 'fadeOut', k: 'anim', h: "(duration)" },
		{ w: 'zoomIn', k: 'anim', h: "(scale, duration)" },
		{ w: 'zoomOut', k: 'anim', h: "(scale, duration)" },
		{ w: 'slideInUp', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideInDown', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideInLeft', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideInRight', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideInForward', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideInBack', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideOutUp', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideOutDown', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideOutLeft', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideOutRight', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideOutForward', k: 'anim', h: "(distance, duration)" },
		{ w: 'slideOutBack', k: 'anim', h: "(distance, duration)" },
		{ w: 'bounceIn', k: 'anim', h: "(duration)" },
		{ w: 'bounceOut', k: 'anim', h: "(duration)" },
		{ w: 'flipInX', k: 'anim', h: "(duration)" },
		{ w: 'flipInY', k: 'anim', h: "(duration)" },
		{ w: 'flipInZ', k: 'anim', h: "(duration)" },
		{ w: 'flipOutX', k: 'anim', h: "(duration)" },
		{ w: 'flipOutY', k: 'anim', h: "(duration)" },
		{ w: 'flipOutZ', k: 'anim', h: "(duration)" },
		{ w: 'rotateIn', k: 'anim', h: "(angle, duration)" },
		{ w: 'rotateOut', k: 'anim', h: "(angle, duration)" },
		{ w: 'flash', k: 'anim', h: "(times, duration)" },
		{ w: 'rubberBand', k: 'anim', h: "(scale, duration)" },
		{ w: 'jello', k: 'anim', h: "(intensity, duration)" },
		{ w: 'heartBeat', k: 'anim', h: "(scale, duration)" },
		{ w: 'tada', k: 'anim', h: "(rotations, scale, duration)" },
		{ w: 'wobble', k: 'anim', h: "(angle, duration)" },
		{ w: 'animate', k: 'anim', h: "(props, ms, easing)" },
		{ w: 'raw', k: 'anim', h: "(code)" },
		// Timeline
		{ w: 'at', k: 'method', h: "(time)" },
		// Class/ID authoring
		{ w: 'addClass', k: 'method', h: "(cls)" },
		{ w: 'removeClass', k: 'method', h: "(cls)" },
		{ w: 'toggleClass', k: 'method', h: "(cls, force?)" },
		{ w: 'editID', k: 'method', h: "(newId)" },
		// Query / read
		{ w: 'count', k: 'query', h: "() → number" },
		{ w: 'exists', k: 'query', h: "() → bool" },
		{ w: 'isEmpty', k: 'query', h: "() → bool" },
		{ w: 'names', k: 'query', h: "() → string[]" },
		{ w: 'ids', k: 'query', h: "() → string[]" },
		{ w: 'classes', k: 'query', h: "() → string[]" },
		{ w: 'isClass', k: 'query', h: "(cls) → bool" },
		{ w: 'id', k: 'query', h: "() → string" },
		{ w: 'bounds', k: 'query', h: "() → {min,max,size}" },
		{ w: 'size', k: 'query', h: "() → Vector3" },
		{ w: 'color', k: 'query', h: "() → hex" },
		{ w: 'material', k: 'query', h: "() → {type,color,…}" },
		{ w: 'opacity', k: 'query', h: "() → number" },
		{ w: 'visible', k: 'query', h: "() → bool" },
		// Transform accessors
		{ w: 'position', k: 'prop', h: ".x .y .z" },
		{ w: 'rotation', k: 'prop', h: ".x .y .z" },
		{ w: 'quaternion', k: 'prop', h: ".x .y .z .w" },
		// Traversal
		{ w: 'not', k: 'method', h: "(selector)" },
		{ w: 'first', k: 'method', h: "()" },
		{ w: 'last', k: 'method', h: "()" },
		{ w: 'eq', k: 'method', h: "(index)" },
		{ w: 'parent', k: 'method', h: "()" },
		{ w: 'children', k: 'method', h: "()" },
		{ w: 'closest', k: 'method', h: "(selector)" },
		{ w: 'add', k: 'method', h: "(selector)" },
		{ w: 'filter', k: 'method', h: "(selector)" },
		{ w: 'each', k: 'method', h: "(fn)" },
		{ w: 'result', k: 'method', h: "()" },
		{ w: 'op', k: 'method', h: "(opJSON)" },
		{ w: 'bulkSet', k: 'method', h: "(factory, pred?)" },
	];

	// ── Selector type literals (for use inside selector string arguments) ─────
	const AC_SELECTOR_TYPES = [
		{ w: 'mesh', k: 'type' }, { w: 'group', k: 'type' },
		{ w: 'light', k: 'type' }, { w: 'camera', k: 'type' },
		{ w: 'sprite', k: 'type' }, { w: 'line', k: 'type' },
		{ w: 'points', k: 'type' }, { w: 'bone', k: 'type' },
		{ w: 'object3d', k: 'type' },
		{ w: '*', k: 'type' }, { w: ':selected', k: 'pseudo' }, { w: ':lasso', k: 'pseudo' },
	];

	// Functions whose first string arg is a selector
	const SELECTOR_FN_NAMES = '\\$S|Pick|pick|query|queryOne|isolate|soloClass|groupSelection|isValidSelector|SEG\\.(?:describe|data|components|attach|split|byMaterial|replay|preview)';

	let acItems = [];     // current filtered list
	let acIndex = - 1;    // highlighted index (- 1 = none)
	let acPrefix = '';    // the token being completed
	let acStart = - 1;    // cursor position where the token starts
	let acMode = 'general'; // 'general' | 'selector' | 'chain' | 'member' | 'arg' | 'starter'
	let acSig = null;     // { name, sig }: the signature of the call the cursor is in

	// ── Context detection ─────────────────────────────────────────────────────

	function acDetectContext () {

		const pos = input.selectionStart;
		const before = input.value.slice( 0, pos );

		// 1) Inside a selector string? e.g. $S('  or Pick("
		// Find the last unmatched opening quote preceded by a selector function
		const selectorMatch = before.match( new RegExp( '\\b(' + SELECTOR_FN_NAMES + ')\\s*\\(\\s*([\'"])([^\'"]*?)$' ) );
		if ( selectorMatch ) {

			const selectorText = selectorMatch[ 3 ];
			// Determine the current token inside the selector (after last space or combinator)
			const parts = selectorText.split( /(\s+|>)/ );
			const lastPart = parts[ parts.length - 1 ] || '';
			return { mode: 'selector', prefix: lastPart, start: pos - lastPart.length };

		}

		// 1b) Inside a string argument with a fixed set of values: a colour for recolor(', an axis for spin(', a light kind for addLight('
		const call = enclosingCall( before );
		if ( call && call.quote ) {

			const choices = argumentChoices( call, [] );
			if ( choices.kind ) return { mode: 'arg', prefix: call.text, start: pos - call.text.length, items: choices.items };

		}

		// 2) After a dot on a chainable expression? e.g. $S('.x').  or ).method().
		// Look for a chain context: )<whitespace?>. or .<identifier>
		const chainMatch = before.match( /\)\s*\.(\w*)$/ );
		if ( chainMatch ) {

			return { mode: 'chain', prefix: chainMatch[ 1 ], start: pos - chainMatch[ 1 ].length };

		}

		// Also match chaining after a method with args: .recolor('#f00').
		const chainMatch2 = before.match( /\.(\w+)\([^)]*\)\s*\.(\w*)$/ );
		if ( chainMatch2 ) {

			return { mode: 'chain', prefix: chainMatch2[ 2 ], start: pos - chainMatch2[ 2 ].length };

		}

		// 2b) After `name.` for a real object: SEG., Math., editor.scene., THREE., … (read from the object itself)
		const member = memberContext( before );
		if ( member ) return { mode: 'member', prefix: member.prefix, start: pos - member.prefix.length, path: member.path };

		// 3) General mode — the default identifier completion
		let i = before.length - 1;
		while ( i >= 0 && /[\w$]/.test( before[ i ] ) ) i --;
		const start = i + 1;
		return { mode: 'general', prefix: before.slice( start ), start };

	}

	// ── Live scene selectors ──────────────────────────────────────────────────

	function acGetSceneSelectors () {

		try {

			// Same SELECTOR INDEX the AI candidate injection reads (Part 0) — one
			// ranked+capped source so the dropdown and the model never disagree about
			// what's addressable. Each entry already carries its resolved node count.
			const index = buildSelectorIndex( editor.scene );
			const out = index.map( ( { selector, count } ) => ( {
				w: selector,
				k: 'selector',
				h: count > 1 ? '×' + count : '',
			} ) );
			// the names an author gave (what SEG, the tutorials and the outliner say): #Duck_Beak, not only the classes
			const have = new Set( out.map( o => o.w.toLowerCase() ) ), names = new Map();
			editor.scene.traverse( n => {

				if ( n === editor.scene || ! n.name || n.name.startsWith( '__' ) || isDefaultName( n.name ) || ! /^[\w-]+$/.test( n.name ) ) return;
				const key = n.name.toLowerCase();
				names.set( key, names.has( key ) ? { name: n.name, count: names.get( key ).count + 1 } : { name: n.name, count: 1 } );

			} );
			for ( const [ key, { name, count } ] of names ) if ( ! have.has( '#' + key ) ) out.push( { w: '#' + name, k: 'selector', h: count > 1 ? '×' + count : '', rank: - 1 } );
			return out;

		} catch ( e ) {

			return [];

		}

	}

	// ── Filtering ─────────────────────────────────────────────────────────────

	let acBoostsFor = - 1, acBoosts = new Map();

	function acFilter ( prefix, wordList ) {

		// what the user types often ranks first among equals
		if ( acBoostsFor !== history.length ) { acBoosts = historyBoosts( history ); acBoostsFor = history.length; }
		return rankItems( prefix, wordList, { boosts: acBoosts, limit: 24 } );

	}

	// the signature of a word, from the tables the Shell already has (word lists, chain methods, and the real globals once a command has run)
	let acHintTable = null;
	function acHintFor ( word ) {

		if ( ! acHintTable || acHintTable.globals !== editor.shellGlobals ) {

			acHintTable = { globals: editor.shellGlobals, map: new Map() };
			for ( const it of [ ...AC_WORDS, ...AC_CHAIN_METHODS ] ) if ( it.h && ! acHintTable.map.has( it.w ) ) acHintTable.map.set( it.w, it.h );
			for ( const [ w, g ] of Object.entries( editor.shellGlobals || {} ) ) if ( g.h && ! acHintTable.map.has( w ) ) acHintTable.map.set( w, g.h );

		}
		return acHintTable.map.get( word ) || null;

	}

	// globals the real scope has that the static list does not (known after the first command has run)
	function acExtraGlobals () {

		const known = new Set( AC_WORDS.map( x => x.w ) );
		return Object.entries( editor.shellGlobals || {} ).filter( ( [ w ] ) => ! known.has( w ) && ! w.startsWith( '_' ) ).map( ( [ w, g ] ) => ( { w, k: g.k, h: g.h } ) );

	}

	// the selected object, the scene's classes and the recent commands, as starters for an empty line
	function acStarters () {

		const o = editor.selected;
		let selected = null;
		if ( o && o.name && ! isDefaultName( o.name ) && /^[\w-]+$/.test( o.name ) ) {

			const mat = o.isMesh ? ( Array.isArray( o.material ) ? o.material[ 0 ] : o.material ) : null;
			selected = { name: o.name, isMesh: !! o.isMesh, textured: !! ( mat && mat.map && o.geometry && o.geometry.attributes && o.geometry.attributes.uv ), hasRecord: !! ( o.userData && o.userData.segmentation ), childCount: o.children.length };

		}
		// what an author gave the scene: the classes written on objects, most used first, else the names of its top-level objects. (The classes the editor
		// derives itself, like .blocky or .center, are real but are not what someone reaching for a part is looking for.)
		const counts = new Map();
		let objectCount = 0;
		editor.scene.traverse( n => {

			if ( n === editor.scene ) return;
			objectCount ++;
			for ( const c of ( n.userData && n.userData.customClasses ) || [] ) if ( c ) counts.set( '.' + c, ( counts.get( '.' + c ) || 0 ) + 1 );

		} );
		let classes = [ ...counts ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] || a[ 0 ].localeCompare( b[ 0 ] ) ).map( ( [ selector, count ] ) => ( { selector, count } ) );
		if ( classes.length === 0 ) classes = editor.scene.children.filter( n => n.name && /^[\w-]+$/.test( n.name ) && ! isDefaultName( n.name ) && ! n.name.startsWith( '__' ) ).map( n => ( { selector: '#' + n.name, count: 1 } ) );
		return buildStarters( { selected, classes, objectCount, history } );

	}

	// ── Rendering ─────────────────────────────────────────────────────────────

	function acRender () {

		acDropdown.innerHTML = '';

		if ( acItems.length === 0 && ! acSig ) {

			acDropdown.classList.remove( 'visible' );
			return;

		}

		// where the cursor is in a call: its signature, always on top, not selectable
		if ( acSig ) {

			const sig = document.createElement( 'div' );
			sig.className = 'shell-ac-sig';
			const nm = document.createElement( 'span' ); nm.className = 'shell-ac-signame'; nm.textContent = acSig.name;
			sig.appendChild( nm ); sig.appendChild( document.createTextNode( acSig.sig ) );
			acDropdown.appendChild( sig );

		}

		const kindLabels = {
			fn: 'function', class: 'class', var: 'variable', obj: 'object', kw: 'keyword',
			method: 'method', prop: 'property', anim: 'animation', query: 'query',
			selector: 'selector', type: 'type', pseudo: 'pseudo', color: 'colour', value: 'value', starter: '',
		};

		let lastGroup = null;
		for ( let i = 0; i < acItems.length; i ++ ) {

			if ( acItems[ i ].group && acItems[ i ].group !== lastGroup ) {

				lastGroup = acItems[ i ].group;
				const head = document.createElement( 'div' );
				head.className = 'shell-ac-group';
				head.textContent = lastGroup;
				acDropdown.appendChild( head );

			}

			const div = document.createElement( 'div' );
			div.className = 'shell-ac-item' + ( i === acIndex ? ' active' : '' );

			const nameSpan = document.createElement( 'span' );
			nameSpan.textContent = acItems[ i ].w;
			div.appendChild( nameSpan );

			// Show hint (signature) for chain methods
			if ( acItems[ i ].h ) {

				const hintSpan = document.createElement( 'span' );
				hintSpan.className = 'shell-ac-hint';
				hintSpan.textContent = acItems[ i ].h;
				div.appendChild( hintSpan );

			}

			const kindSpan = document.createElement( 'span' );
			kindSpan.className = 'shell-ac-kind';
			kindSpan.textContent = acItems[ i ].k in kindLabels ? kindLabels[ acItems[ i ].k ] : acItems[ i ].k;
			div.appendChild( kindSpan );

			div.addEventListener( 'mousedown', ( e ) => {

				e.preventDefault();
				acAccept( i );

			} );
			acDropdown.appendChild( div );

		}

		acDropdown.classList.add( 'visible' );

		const active = acDropdown.querySelector( '.active' );
		if ( active ) active.scrollIntoView( { block: 'nearest' } );
		else acDropdown.scrollTop = 0;

	}

	// ── Accept completion ─────────────────────────────────────────────────────

	function acAccept ( idx ) {

		const item = acItems[ idx !== undefined ? idx : ( acIndex >= 0 ? acIndex : 0 ) ];
		if ( ! item ) return;

		// a starter replaces the whole (empty) line; anything else replaces the word being typed
		let text = item.w, caret = null;
		const callable = ( item.k === 'fn' || item.k === 'method' || item.k === 'anim' || item.k === 'query' ) && ! /^\s*\(/.test( input.value.slice( input.selectionStart ) );
		if ( item.k === 'starter' ) caret = item.caret !== undefined ? item.caret : null;
		else if ( callable && item.h !== undefined && /^\(/.test( item.h ) ) { text = item.w + ( /^\(\s*\)/.test( item.h ) ? '()' : '(' ); caret = text.length; }
		const start = item.k === 'starter' ? 0 : acStart;
		const before = input.value.slice( 0, start );
		const after  = item.k === 'starter' ? '' : input.value.slice( input.selectionStart );
		input.value  = before + text + after;

		let newPos = caret !== null ? start + caret : start + text.length;
		// a value chosen inside a string (a colour, an axis): step over the closing quote, and the choice is done
		if ( acMode === 'arg' && /^['"`]/.test( after ) ) newPos ++;
		input.selectionStart = input.selectionEnd = newPos;
		input.style.height = 'auto';
		input.style.height = Math.min( 120, input.scrollHeight ) + 'px';

		acHide();

		// keep going: after a selector, an argument or a call opened with its parenthesis, offer what comes next
		if ( acMode === 'selector' || ( callable && /\($/.test( text ) ) || ( item.k === 'starter' && caret !== null ) ) setTimeout( acUpdate, 0 );

	}

	function acHide () {

		acItems = [];
		acIndex = - 1;
		acPrefix = '';
		acStart = - 1;
		acSig = null;
		acDropdown.classList.remove( 'visible' );
		acDropdown.innerHTML = '';

	}

	// ── Update (main entry point) ─────────────────────────────────────────────

	function acUpdate () {

		const ctx = acDetectContext();
		acMode = ctx.mode;
		acPrefix = ctx.prefix;
		acStart = ctx.start;
		const before = input.value.slice( 0, input.selectionStart );

		// the signature of the call the cursor is in, unless it is inside a string (then the choices are the help)
		const call = enclosingCall( before );
		acSig = call && ! call.quote ? signatureFor( call, acHintFor ) : null;

		let wordList;

		if ( ctx.mode === 'selector' ) {

			// Merge live scene selectors + static type selectors
			wordList = [ ...acGetSceneSelectors(), ...AC_SELECTOR_TYPES ];

		} else if ( ctx.mode === 'arg' ) {

			wordList = ctx.items;

		} else if ( ctx.mode === 'chain' ) {

			wordList = AC_CHAIN_METHODS;

		} else if ( ctx.mode === 'member' ) {

			const roots = { editor, scene: editor.scene, THREE: window.THREE, camera: editor.camera, document: undefined };
			delete roots.document;
			wordList = membersOf( ctx.path, roots ) || [];

		} else {

			wordList = [ ...AC_WORDS, ...acExtraGlobals() ];

		}

		acItems = acFilter( ctx.prefix, wordList );

		// General mode with nothing typed. An empty line gets starters made from the selection, the scene and what was typed lately, not the head of a
		// word list; in the middle of a line nothing is offered until a letter is typed (the signature, if there is one, is still shown).
		if ( ctx.mode === 'general' && ! ctx.prefix ) {

			if ( before.trim().length === 0 && input.value.trim().length === 0 ) {

				acMode = 'starter';
				acItems = acStarters();

			} else acItems = [];

		}

		// a starter list waits to be chosen (arrow down, or Tab for the first); a typed prefix has its best match highlighted
		acIndex = acItems.length > 0 && acMode !== 'starter' ? 0 : - 1;
		acRender();

	}

	input.addEventListener( 'input', acUpdate );
	input.addEventListener( 'blur', () => setTimeout( acHide, 150 ) );
	input.addEventListener( 'click', acUpdate );
	input.addEventListener( 'focus', () => setTimeout( acUpdate, 0 ) );

	// ── State ─────────────────────────────────────────────────────────────────

	const history = [];
	let historyIndex = - 1;
	let savedInput = '';

	// Set true when the user clicks "Stop AI"; checked by the agentic loop so it
	// halts after the current (interrupted) generation rather than retrying.
	let aiAborted = false;

	const aiEngine = new AIEngine();

	// Expose on editor so other modules (e.g. Menubar.Git) can use the loaded engine
	editor.aiEngine = aiEngine;

	// Edit Mode controller — shared across toolbar, shell, and AI
	editor.editModeController = new EditModeController( editor );

	// Scene intelligence — derives descriptors on import, resolves NL part queries
	editor.sceneIntelligence = new SceneIntelligence( editor );

	// Route asset-import pipeline messages (normalize / diagnose / label) to the shell.
	editor.importLog = ( msg ) => appendOutput( msg, 'info' );

	// Build the local API index (Technique 2 RAG) so generation references real signatures
	buildIndex();

	// ── Helpers ───────────────────────────────────────────────────────────────

	function appendOutput( text, type ) {

		const line = document.createElement( 'div' );
		line.className = 'shell-line shell-' + type;
		line.style.width = '100%';
		line.style.boxSizing = 'border-box';

		// Add visual separator before command lines (groups results together)
		if ( type === 'cmd' && output.children.length > 0 ) {
			line.style.marginTop = '12px';
			line.style.paddingTop = '12px';
			line.style.borderTop = '1px solid #333';
			line.style.position = 'relative';
		}
		
		// Helper to decode HTML entities
		function decodeHTML( html ) {
			const txt = document.createElement( 'textarea' );
			txt.innerHTML = html;
			return txt.value;
		}
		
		// Check if this is a code result with a fenced block — format it specially
		const codeBlockMatch = String( text ).match( /```(?:js|javascript)?\n([\s\S]*?)\n```/ );
		if ( type === 'result' && codeBlockMatch && codeBlockMatch[ 1 ] ) {

			let code = decodeHTML( codeBlockMatch[ 1 ].trim() );
			const fullText = String( text );
			const beforeCode = fullText.substring( 0, fullText.indexOf( '```' ) );
			const afterCode = fullText.substring( fullText.lastIndexOf( '```' ) + 3 );

			// Render text before code block
			if ( beforeCode.trim() ) {

				const beforeDiv = document.createElement( 'div' );
				beforeDiv.innerHTML = beforeCode
					.replace( /&/g, '&amp;' )
					.replace( /</g, '&lt;' )
					.replace( />/g, '&gt;' )
					.replace( /\n/g, '<br>' );
				beforeDiv.style.marginBottom = '8px';
				line.appendChild( beforeDiv );

			}

			// Create container for code block with position: relative
			const container = document.createElement( 'div' );
			container.className = 'shell-code-block';
			container.style.width = '100%';
		container.style.boxSizing = 'border-box';
		container.style.backgroundColor = '#1e1e1e';
		container.style.border = '1px solid #333';
		container.style.borderRadius = '4px';
		container.style.padding = '12px';
		container.style.fontFamily = 'Consolas, monospace';
		container.style.fontSize = '13px';
		container.style.lineHeight = '1.5';
		container.style.color = '#d4d4d4';
		container.style.marginBottom = '8px';
		container.style.display = 'flex';
		container.style.flexDirection = 'column';
		container.style.gap = '8px';
		container.style.pointerEvents = 'auto';
		container.style.position = 'relative';

		// Create Monaco editor container with auto-height and word wrap
		const editorDiv = document.createElement( 'div' );
		editorDiv.style.width = '100%';
		editorDiv.style.height = 'auto';
		editorDiv.style.minHeight = '80px';
		editorDiv.style.maxHeight = '40vh';
		editorDiv.style.flex = '0 0 auto';
		editorDiv.style.display = 'block';
		editorDiv.style.boxSizing = 'border-box';
		editorDiv.style.border = '1px solid #3e3e42';
		editorDiv.style.borderRadius = '2px';
		editorDiv.style.overflow = 'hidden';
		editorDiv.style.pointerEvents = 'auto';
		editorDiv.style.backgroundColor = '#1e1e1e';
		editorDiv.style.position = 'relative';

		// Append to container FIRST, before Monaco initialization
		container.appendChild( editorDiv );
		
		// Store reference to the shell-line that will contain this editor for cleanup
		container.__shellLine = line;

		// Initialize Monaco Editor with syntax highlighting
		let monacoEditorInstance = null;
		const editorReady = new Promise( ( resolve ) => {

			require( [ 'vs/editor/editor.main' ], function () {

				monacoEditorInstance = monaco.editor.create( editorDiv, {
					value: code,
					language: 'javascript',
					lineNumbers: 'off',
					minimap: { enabled: false },
					theme: 'vs-dark',
					tabSize: 2,
					indentSize: 2,
					insertSpaces: true,
					readOnly: false,
					scrollBeyondLastLine: false,
					fontSize: 12,
					fontFamily: 'Consolas, "Courier New", monospace',
					wordWrap: 'on',
					automaticLayout: true
				} );

					// Store for later layout call after DOM insertion
					editorDiv.__monacoInstance = monacoEditorInstance;
					
					// Auto-height based on content
					function updateEditorHeight() {
						const contentHeight = Math.min( monacoEditorInstance.getContentHeight(), window.innerHeight * 0.4 );
						editorDiv.style.height = contentHeight + 'px';
						monacoEditorInstance.layout( { width: editorDiv.offsetWidth, height: contentHeight } );
					}
					
					// Expose so the post-DOM-insertion layout pass can recompute the
					// height once the element actually has a width (word-wrap, and thus
					// contentHeight, is only correct after the editor is on-DOM).
					editorDiv.__updateHeight = updateEditorHeight;
					monacoEditorInstance.onDidChangeModelContent( updateEditorHeight );
					updateEditorHeight();
					resolve();

				} );

		} );

		// Button container for Run button - positioned on bottom-right of editor
		const btnContainer = document.createElement( 'div' );
		btnContainer.style.display = 'flex';
		btnContainer.style.gap = '8px';
		btnContainer.style.alignItems = 'flex-end';
		btnContainer.style.position = 'absolute';
		btnContainer.style.bottom = '8px';
		btnContainer.style.right = '8px';
		btnContainer.style.zIndex = '100';
		btnContainer.style.pointerEvents = 'auto';

		// Add "Run" button
		const runBtn = document.createElement( 'button' );
		runBtn.textContent = '▶';
		runBtn.style.width = '32px';
		runBtn.style.height = '32px';
		runBtn.style.padding = '0';
		runBtn.style.backgroundColor = '#ff5555';
		runBtn.style.color = 'white';
		runBtn.style.border = 'none';
		runBtn.style.borderRadius = '50%';
		runBtn.style.cursor = 'pointer';
		runBtn.style.fontSize = '16px';
		runBtn.style.fontWeight = '600';
		runBtn.style.display = 'flex';
		runBtn.style.alignItems = 'center';
		runBtn.style.justifyContent = 'center';
		runBtn.style.zIndex = '101';
		runBtn.style.pointerEvents = 'auto';
		runBtn.addEventListener( 'click', async function () {

			runBtn.disabled = true;
			runBtn.textContent = '⟳';

			try {

				await editorReady;
				await execute( monacoEditorInstance.getValue() );
				runBtn.textContent = '✓';
				
				// Destroy the editor and remove the shell-line immediately after execution
				if ( monacoEditorInstance ) {
					monacoEditorInstance.dispose();
					editorDiv.innerHTML = '';
					
					// Remove the shell-line (and the shell-result that contains the code block)
					if ( container.__shellLine && container.__shellLine.parentNode ) {
						container.__shellLine.remove();
					}
					container.remove();
				}
				runBtn.textContent = '▶ Run';
				runBtn.disabled = false;

			} catch ( err ) {

				appendOutput( '⚠ Execution error: ' + ( err.message || err ), 'error' );
				runBtn.textContent = '▶ Run';
				runBtn.disabled = false;

			}

		} );
		btnContainer.appendChild( runBtn );
		editorDiv.appendChild( btnContainer );
		container.appendChild( editorDiv );
		line.appendChild( container );
		
		// Layout Monaco AFTER adding to DOM
			requestAnimationFrame( () => {
				if ( editorDiv.__monacoInstance ) {
					editorDiv.__monacoInstance.layout();
					// Now that the editor has a real width, recompute the fit-to-content
					// height (shrinks to the content, capped at 40vh as the max).
					if ( editorDiv.__updateHeight ) editorDiv.__updateHeight();
				}
			} );

			// Render text after code block
			if ( afterCode.trim() ) {

				const afterDiv = document.createElement( 'div' );
				afterDiv.innerHTML = afterCode
					.replace( /&/g, '&amp;' )
					.replace( /</g, '&lt;' )
					.replace( />/g, '&gt;' )
					.replace( /\n/g, '<br>' );
				afterDiv.style.marginTop = '8px';
				line.appendChild( afterDiv );

			}

		} else {

			// Non-code result — display normally
			line.innerHTML = String( text )
				.replace( /&/g, '&amp;' )
				.replace( /</g, '&lt;' )
				.replace( />/g, '&gt;' )
				.replace( /\n/g, '<br>' );

			// For cmd lines: click to fill input, or copy for other types
			line.addEventListener( 'click', function ( e ) {

				// Don't trigger on emoji click for cmd lines
				if ( type === 'cmd' && ! e.target.matches( '.shell-cmd-copy-btn' ) ) {
					// Extract command text (remove "> " prefix)
					const cmdText = text.replace( /^>\s+/, '' );
					input.value = cmdText;
					input.focus();
					input.select();
				} else if ( type !== 'cmd' ) {
					// For non-cmd, copy to clipboard
					navigator.clipboard.writeText( text ).then( function () {

						line.classList.add( 'shell-copied' );
						setTimeout( () => line.classList.remove( 'shell-copied' ), 600 );

					} );
				}

			} );

		}

		// Add copy button for cmd lines
		if ( type === 'cmd' ) {
			const copyBtn = document.createElement( 'span' );
			copyBtn.className = 'shell-cmd-copy-btn';
			copyBtn.innerHTML = '⎘';
			copyBtn.addEventListener( 'click', ( e ) => {
				e.stopPropagation();
				const cmdText = text.replace( /^>\s+/, '' ).trim();
				// Copy to clipboard
				if ( navigator.clipboard && navigator.clipboard.writeText ) {
					navigator.clipboard.writeText( cmdText ).then( () => {
						copyBtn.innerHTML = '✓';
						// On successful copy, fill input and move focus
						input.value = cmdText;
						input.focus();
						input.select();
						// Simulate down arrow key press
						input.dispatchEvent( new KeyboardEvent( 'keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true } ) );
						setTimeout( () => { copyBtn.innerHTML = '⎘'; }, 1000 );
					} ).catch( ( err ) => {
						console.error( 'Clipboard write failed:', err );
					} );
				}
			} );
			line.appendChild( copyBtn );
		}

		output.appendChild( line );
		scrollToBottom();

	}

	// Pin the console to the latest output. Runs after layout so the freshly
	// appended line is measured before we scroll.
	function scrollToBottom() {

		output.scrollTop = output.scrollHeight;
		requestAnimationFrame( () => { output.scrollTop = output.scrollHeight; } );

	}

	// Display cost as a styled chip (red for external API, green for local)
	// Only wraps the $ value (and optional (est)) in the chip
	function appendCostChip() {

		const line = document.createElement( 'div' );
		line.className = 'shell-line';
		line.style.width = '100%';
		line.style.boxSizing = 'border-box';

		const fullMessage = aiEngine.formatUsage();
		const usage = aiEngine.getUsage();
		// Split message: "1 request • 150 tokens ($0.00)" or "1 request • 150 tokens ($0.0025) (est)"
		const costMatch = fullMessage.match( /^(.*?)\s+\((\$.+?)\)\s*(\(est\))?$/ );
		
		if ( costMatch ) {
			const statsText = costMatch[ 1 ];              // "1 request • 150 tokens"
			const costValue = costMatch[ 2 ];              // "$0.00" or "$0.0025"
			const estLabel = costMatch[ 3 ] || '';         // "(est)" or ""
			
			const statsSpan = document.createElement( 'span' );
			statsSpan.style.color = 'inherit';
			statsSpan.textContent = statsText + ' ';
			line.appendChild( statsSpan );
			
			const chip = document.createElement( 'span' );
			chip.className = 'shell-cost ' + ( aiEngine.isExternal() ? 'shell-cost-external' : 'shell-cost-local' );
			chip.textContent = costValue + ( estLabel ? ' ' + estLabel : '' );
			
			// Make chip clickable to show details
			chip.addEventListener( 'click', () => {
				showCostToast( usage );
			} );
			
			line.appendChild( chip );
		} else {
			// Fallback: show entire message as chip
			const chip = document.createElement( 'span' );
			chip.className = 'shell-cost ' + ( aiEngine.isExternal() ? 'shell-cost-external' : 'shell-cost-local' );
			chip.textContent = fullMessage;
			line.appendChild( chip );
		}

		output.appendChild( line );
		scrollToBottom();

	}

	// Show toast notification with request cost details
	function showCostToast( usage ) {

		const isExternal = aiEngine.isExternal();
		const toast = document.createElement( 'div' );
		toast.className = 'shell-toast' + ( isExternal ? '' : ' local' );
		
		const modelName = aiEngine.modelId || 'Unknown';
		const cost = usage.estimatedCost || 0;
		const costDisplay = isExternal ? `$${cost.toFixed(4)}` : '$0.00';
		const provider = isExternal ? 'your AI API provider' : 'local (no cost)';
		
		toast.innerHTML = `
			<strong>Request Cost Details</strong><br>
			<small>Model: ${modelName}</small><br>
			<small>Tokens: ${usage.totalTokens}</small><br>
			<small>Cost: ${costDisplay}</small><br>
			<br>
			<small style="opacity: 0.8;">This cost was billed to ${provider}, not Strata.</small>
		`;
		
		document.body.appendChild( toast );
		
		// Auto-remove toast after 5 seconds
		setTimeout( () => {
			toast.style.animation = 'slideOut 0.3s ease-in';
			setTimeout( () => toast.remove(), 300 );
		}, 5000 );

	}

	// Registers a finished AnimationClip on an object (default: scene). Shared by
	// the addClip / addSpinClip sandbox helpers — defined here (closure scope) so
	// neither relies on `this`, which is unbound when helpers are called bare.
	function registerAnimationClip( object, clip ) {

		const target = ( object && object.isObject3D ) ? object : editor.scene;
		// THREE.AnimationClip has no `isAnimationClip` flag, so validate by SHAPE:
		// a valid AnimationClip must have tracks[] and a numeric duration property.
		// This duck-type check works across all THREE versions and edge cases.
		const isClip = clip && Array.isArray( clip.tracks ) && typeof clip.duration === 'number';
		if ( ! isClip ) throw new Error( 'addClip: second arg must be an AnimationClip' );
		if ( ! Array.isArray( target.animations ) ) target.animations = [];
		target.animations.push( clip );
		if ( editor.mixer ) editor.mixer.uncacheRoot( target );

		if ( target !== editor.scene ) {

			editor.select( target );

		} else {

			editor.signals.objectSelected.dispatch( editor.scene );

		}

		appendOutput( 'Added clip "' + ( clip.name || 'Clip' ) + '" (' + clip.tracks.length + ' track' + ( clip.tracks.length === 1 ? '' : 's' ) + ', ' + ( clip.duration >= 0 ? clip.duration.toFixed( 2 ) + 's' : 'auto' ) + ') — open the Animations tab to play it.', 'result' );
		return clip;

	}

	function formatValue( val ) {

		if ( val === null ) return 'null';
		if ( val === undefined ) return 'undefined';
		if ( typeof val === 'function' ) return val.toString().split( '\n' )[ 0 ] + ' … }';
		if ( typeof val === 'object' ) {

			try { return JSON.stringify( val, null, 2 ); } catch { return String( val ); }

		}
		return String( val );

	}

	// ── Single execution surface ──────────────────────────────────────────────
	// Both human keystrokes and AI output call this function.
	// Binding: new Function('__s__','__c__','with(__s__){return eval(__c__)}')(scope, code)

	function execute( code, opts = {} ) {

		const quiet = opts.quiet === true; // eval fixtures run silently (no echo/history/result)

		code = code.trim();
		if ( ! code ) return;

		// `help` (typed bare or called) prints the command reference.
		if ( code === 'help' || code === 'help()' ) {

			appendOutput( '> ' + code, 'cmd' );
			printHelp();
			return;

		}

		if ( ! quiet ) {

			history.unshift( code );
			const tryHint = hint.querySelector( '.shell-hint-try' );
			if ( tryHint ) tryHint.remove(); // first-run examples are done once something has been run
			if ( history.length > 500 ) history.pop();
			historyIndex = - 1;
			savedInput = '';

			appendOutput( '> ' + code, 'cmd' );

		}

		try {

			// Scope vars become named parameters of a new Function; direct eval()
			// inside that function reliably sees all parameters as local variables.
			const baseQuery = makeQuery( editor );
			const query = Object.assign( value => baseQuery( value?.isObject3D ? [ value ] : value ), baseQuery );
			const motion = makeMotion( editor ); // $M — motion edit lists (cut captured clips as data)
			const segment = makeSegment( editor, { THREE: window.THREE, commands: { AddObjectCommand, RemoveObjectCommand, SetMaterialCommand, MultiCmdsCommand }, query, index: indexSubtree } ); // SEG — cut a textured mesh into named parts

			// ── Parity helpers (shared by the UI-to-shell globals below) ──
			// isolate/solo: one undoable batch flipping mesh.visible so only the matched
			// subtree stays shown — the shell twin of the outliner's eye toggles.
			const _isolateTo = ( selector ) => {

				const keep = new Set();
				for ( const r of selectorEngine.query( editor.scene, selector ) ) r.traverse( n => { if ( n.isMesh ) keep.add( n ); } );
				const cmds = [];
				editor.scene.traverse( n => { if ( n.isMesh && n.visible !== keep.has( n ) ) cmds.push( new SetValueCommand( editor, n, 'visible', keep.has( n ) ) ); } );
				if ( cmds.length ) editor.execute( cmds.length === 1 ? cmds[ 0 ] : new MultiCmdsCommand( editor, cmds ) );
				return query( selector );

			};
			// Download an exporter result (ArrayBuffer/typed-array/string) as a file.
			const _saveBlob = ( data, filename, mime ) => {

				const blob = data instanceof Blob ? data : new Blob( [ data ], { type: mime || 'application/octet-stream' } );
				const a = document.createElement( 'a' );
				a.href = URL.createObjectURL( blob );
				a.download = filename;
				a.click();
				URL.revokeObjectURL( a.href );
				return `exported ${ filename }`;

			};

			// Capture scene state before execution
			const childrenCountBefore = editor.scene.children.length;
			const historyCmdCountBefore = editor.history.undos.length;
			
			const scope = {
				editor,
				importSibyl: ( urlOrFiles, options ) => importSibyl( editor, urlOrFiles, options ),
				publishSibyl: shot => publishSibyl( editor, shot ),
				THREE:   window.THREE,
				get scene()    { return editor.scene; },
				get camera()   { return editor.camera; },
				get renderer() { return editor.renderer; },
				AddObjectCommand,
				RemoveObjectCommand,
				SetPositionCommand,
				SetRotationCommand,
				SetScaleCommand,
				SetMaterialColorCommand,
				SetMaterialCommand,
				SetValueCommand,
				// three.js primitives — available without THREE. prefix
				BoxGeometry:          window.THREE.BoxGeometry,
				SphereGeometry:       window.THREE.SphereGeometry,
				CylinderGeometry:     window.THREE.CylinderGeometry,
				ConeGeometry:         window.THREE.ConeGeometry,
				PlaneGeometry:        window.THREE.PlaneGeometry,
				TorusGeometry:        window.THREE.TorusGeometry,
				TorusKnotGeometry:    window.THREE.TorusKnotGeometry,
				CircleGeometry:       window.THREE.CircleGeometry,
				MeshStandardMaterial: window.THREE.MeshStandardMaterial,
				MeshBasicMaterial:    window.THREE.MeshBasicMaterial,
				MeshPhongMaterial:    window.THREE.MeshPhongMaterial,
				MeshLambertMaterial:  window.THREE.MeshLambertMaterial,
				LineBasicMaterial:    window.THREE.LineBasicMaterial,
				Mesh:                 window.THREE.Mesh,
				Group:                window.THREE.Group,
				Line:                 window.THREE.Line,
				Points:               window.THREE.Points,
				DirectionalLight:     window.THREE.DirectionalLight,
				PointLight:           window.THREE.PointLight,
				AmbientLight:         window.THREE.AmbientLight,
				SpotLight:            window.THREE.SpotLight,
				Color:                window.THREE.Color,
				Vector3:              window.THREE.Vector3,
				Vector2:              window.THREE.Vector2,
				Euler:                window.THREE.Euler,

				// ── Extended geometry ──────────────────────────────────────────────────
				LatheGeometry:        window.THREE.LatheGeometry,
				TubeGeometry:         window.THREE.TubeGeometry,
				CapsuleGeometry:      window.THREE.CapsuleGeometry,
				ExtrudeGeometry:      window.THREE.ExtrudeGeometry,
				ShapeGeometry:        window.THREE.ShapeGeometry,
				Shape:                window.THREE.Shape,
				Path:                 window.THREE.Path,
				CatmullRomCurve3:     window.THREE.CatmullRomCurve3,
				QuadraticBezierCurve3: window.THREE.QuadraticBezierCurve3,
				CubicBezierCurve3:    window.THREE.CubicBezierCurve3,

				// ── Keyframe animation ─────────────────────────────────────────────────
				// Build clips with these tracks, then register with addClip(object, clip).
				AnimationClip:           window.THREE.AnimationClip,
				VectorKeyframeTrack:     window.THREE.VectorKeyframeTrack,
				QuaternionKeyframeTrack: window.THREE.QuaternionKeyframeTrack,
				NumberKeyframeTrack:     window.THREE.NumberKeyframeTrack,
				ColorKeyframeTrack:      window.THREE.ColorKeyframeTrack,
				BooleanKeyframeTrack:    window.THREE.BooleanKeyframeTrack,
				Quaternion:              window.THREE.Quaternion,

				// ── PBR materials ──────────────────────────────────────────────────────
				MeshPhysicalMaterial: window.THREE.MeshPhysicalMaterial,

				// ── Procedural texture helpers ─────────────────────────────────────────
				// makeTexture(fn, size) — fn(ctx, size) draws on a 2D canvas; returns CanvasTexture
				makeTexture: ( fn, size = 256 ) => {

					const c = document.createElement( 'canvas' );
					c.width = c.height = size;
					fn( c.getContext( '2d' ), size );
					const tex = new window.THREE.CanvasTexture( c );
					tex.wrapS = tex.wrapT = window.THREE.RepeatWrapping;
					return tex;

				},

				// makeCheckerTex(size, dark, light, tiles) — checker board texture
				// color args accept 0xRRGGBB numbers or CSS strings
				makeCheckerTex: ( size = 256, dark = 0x111111, light = 0xeeeeee, tiles = 8 ) => {

					const toCSS = v => typeof v === 'number' ? '#' + v.toString( 16 ).padStart( 6, '0' ) : v;
					const c = document.createElement( 'canvas' );
					c.width = c.height = size;
					const ctx = c.getContext( '2d' );
					const s = size / tiles;

					for ( let y = 0; y < tiles; y ++ ) {

						for ( let x = 0; x < tiles; x ++ ) {

							ctx.fillStyle = ( x + y ) % 2 === 0 ? toCSS( dark ) : toCSS( light );
							ctx.fillRect( x * s, y * s, s, s );

						}

					}

					const tex = new window.THREE.CanvasTexture( c );
					tex.wrapS = tex.wrapT = window.THREE.RepeatWrapping;
					return tex;

				},

				// makeGridTex(size, lineColor, divisions, bgColor) — grid lines texture
				makeGridTex: ( size = 256, lineColor = 0xffffff, divisions = 8, bgColor = 0x111111 ) => {

					const toCSS = v => typeof v === 'number' ? '#' + v.toString( 16 ).padStart( 6, '0' ) : v;
					const c = document.createElement( 'canvas' );
					c.width = c.height = size;
					const ctx = c.getContext( '2d' );
					ctx.fillStyle = toCSS( bgColor );
					ctx.fillRect( 0, 0, size, size );
					ctx.strokeStyle = toCSS( lineColor );
					ctx.lineWidth = 1;
					const step = size / divisions;

					ctx.beginPath();
					for ( let i = 0; i <= divisions; i ++ ) {
						const pos = i * step;
						ctx.moveTo( pos, 0 );
						ctx.lineTo( pos, size );
						ctx.moveTo( 0, pos );
						ctx.lineTo( size, pos );
					}
					ctx.stroke();

					const tex = new window.THREE.CanvasTexture( c );
					tex.wrapS = tex.wrapT = window.THREE.RepeatWrapping;
					return tex;

				},

				// ── Codegen / round-trip helpers ───────────────────────────────────────
				// showJS()  — generate + print JS for the selected object (or full scene)
				showJS: function ( target ) {

					const obj = target ?? editor.selected;

					if ( ! obj ) {

						const result = sceneToJS( editor );
						appendOutput( result.code, 'result' );
						if ( result.lossy ) appendOutput( '⚠ Lossy fallback used: ' + result.lossyReasons.join( '; ' ), 'error' );
						return result;

					}

					const result = objectToJS( obj );
					appendOutput( result.code, 'result' );
					if ( result.lossy ) appendOutput( '⚠ Lossy fallback used: ' + result.lossyReasons.join( '; ' ), 'error' );
					return result;

				},
				objectToJS,
				sceneToJS:  () => sceneToJS( editor ),
				sceneEqual,
				summarize:  () => summarizeSceneFull( editor ),

				// ── Scene object lookup ────────────────────────────────────────────────
				// findObject(query) — best-matching object, scored across NAME, material
				// COLOR, and geometry TYPE in one pass. So "green cube" picks the right
				// cube AND "red sphere" resolves even when the name carries neither word
				// (color is on the material, shape is in geometry.type).
				// Weights: exact name ≫ whole-phrase name > geometry type > color > name word.
				findObject: function ( query ) {

					if ( ! query ) return editor.selected;
					const q = String( query ).toLowerCase().trim();
					const words = q.split( /\s+/ ).filter( Boolean );

					let exact = null;
					let best = null, bestScore = 0;

					editor.scene.traverse( function ( obj ) {

						// Decoded node name + material name(s) — matches GLB parts whose
						// only meaningful label is the material ("Tail Light" on "Object_12").
						const name = searchableLabel( obj );
						let score = 0;

						if ( name ) {

							if ( ! exact && name === q ) exact = obj;
							if ( name.includes( q ) ) score += 100 + q.length;   // whole phrase
							else for ( const w of words ) if ( name.includes( w ) ) score += 8;

						}

						if ( obj.isMesh ) {

							// Geometry type ("sphere" → SphereGeometry)
							const gtype = ( obj.geometry && obj.geometry.type || '' ).toLowerCase();
							for ( const w of words ) {

								const hint = TYPE_WORDS[ w ];
								if ( hint && gtype.includes( hint ) ) score += 12;

							}

							// Material color name ("red" → red material)
							const mat = Array.isArray( obj.material ) ? obj.material[ 0 ] : obj.material;
							if ( mat && mat.color ) {

								const base = colorToName( mat.color ).base;
								for ( const w of words ) {

									if ( w === base || ( w === 'grey' && base === 'gray' ) ) score += 6;

								}

							}

						}

						if ( score > bestScore ) { bestScore = score; best = obj; }

					} );

					return exact || ( bestScore > 0 ? best : null );

				},

				// findAll(query) — every object whose name contains query
				findAll: function ( query ) {

					const q   = String( query ).toLowerCase().trim();
					const out = [];

					editor.scene.traverse( function ( obj ) {

						if ( ( obj.name || '' ).toLowerCase().includes( q ) ) out.push( obj );

					} );

					return out;

				},

				// findOfType(type) — first object of a given three.js type string
				// e.g. findOfType('Mesh'), findOfType('DirectionalLight'), findOfType('Group')
				findOfType: function ( type ) {

					const t = String( type ).toLowerCase();
					let found = null;

					editor.scene.traverse( function ( obj ) {

						if ( ! found && obj.type.toLowerCase() === t ) found = obj;

					} );

					return found;

				},

				// findNear(mesh, radius) — all scene objects within radius of mesh's world position
				findNear: function ( mesh, radius ) {

					if ( ! mesh || ! mesh.position ) throw new Error( 'findNear: first arg must be an Object3D' );
					const r2 = radius * radius;
					const out = [];

					editor.scene.traverse( function ( obj ) {

						if ( obj === mesh ) return;
						if ( obj.position.distanceToSquared( mesh.position ) <= r2 ) out.push( obj );

					} );

					return out;

				},

				// ── Scene intelligence — natural-language part resolution ─────────────
				// Deterministic geometry+color+symmetry descriptors; ambiguous cases
				// can be disambiguated by the loaded LLM via resolvePartAI (async).

				// findByDescription(text) — best node for a NL part reference (sync, free).
				// Returns the node directly when confident, else logs candidates and
				// returns the top node (check .userData for confidence via describeObject).
				findByDescription: function ( text ) {

					const r = findByDescription( editor, text );

					if ( r.labeling ) { appendOutput( '🏷 No part labels yet — labeling this asset now. Re-run your command in a few seconds.', 'info' ); return null; }
					if ( r.method === 'merged' ) { appendOutput( 'ℹ ' + r.message, 'info' ); return null; }
					if ( r.method === 'none' )   { appendOutput( 'ℹ No node matched: "' + text + '"', 'info' ); return null; }

					if ( r.method === 'ambiguous' ) {

						appendOutput( '⚠ Ambiguous — candidates: ' + r.candidates.map( c => ( c.node.name || c.node.uuid.slice( 0, 6 ) ) + ' (' + c.reasons.join( '+' ) + ')' ).join( ', ' ), 'info' );

					}

					return r.node;

				},

				// describeObject(node) — derived descriptor bundle (region/shape/color/pair)
				describeObject: ( node ) => describeObject( editor, node ?? editor.selected ),

				// listCandidates(text) — ranked candidates [{node, score, reasons}]
				listCandidates: ( text ) => listCandidates( editor, text ),

				// resolvePartAI(text) — async Path A + LLM disambiguation → {node, confidence, method}
				resolvePartAI: ( text ) => resolvePartAI( editor, text ),

				// findParts(text) — PLURAL part resolution → ARRAY of meshes for a
				// subset of an imported asset ("the wheels"). Use this to edit only the
				// named parts instead of traversing/recoloring the whole object.
				findParts: function ( text ) {

					const r = findParts( editor, text );
					if ( r.labeling ) { appendOutput( '🏷 No part labels yet — labeling this asset now. Re-run your command in a few seconds.', 'info' ); return []; }
					if ( r.method === 'merged' ) { appendOutput( 'ℹ ' + r.message, 'info' ); return []; }
					if ( r.nodes.length === 0 ) { appendOutput( 'ℹ No parts matched: "' + text + '"', 'info' ); return []; }
					if ( r.method === 'descriptors' && r.ambiguous ) { appendOutput( '⚠ No labels for this asset — best-guessing one part for "' + text + '".', 'info' ); }
					return r.nodes;

				},

				// diagnoseImport(obj) — structural facts about an imported asset
				// (merged-mesh? opaque names? textured?), with safe user-facing notes.
				diagnoseImport: function ( obj ) {

					const root = obj ?? editor.selected;
					if ( ! root ) { appendOutput( 'ℹ Select or pass an imported object.', 'info' ); return null; }
					const d = diagnoseImport( root );
					for ( const m of diagnosticMessages( d, root.name || 'asset' ) ) appendOutput( 'ℹ ' + m, 'info' );
					return d;

				},

				// relabelAsset(obj) — re-run the LLM labeling pass (Stage 4) on demand.
				relabelAsset: ( obj ) => labelImportedAsset( editor, obj ?? editor.selected, { force: true } ),

				// verifyImport(obj?) — open the Import+Verify panel (M7): symmetric
				// families collapsed to one row ("Wheel ×4"), low-confidence first,
				// Apply writes family labels in ONE undo. Also opens automatically
				// after an asset is imported+labeled. Reflected in the next AI request.
				verifyImport: ( obj ) => openVerifyPanel( obj ?? editor.selected, { resolve: true } ),

				// ── User-curated labels/classes (verify-edit path) ────────────────────
				// These write the fields BOTH the selector engine AND the injected
				// ADDRESSABLE PARTS list read (userData.label / userData.customClasses),
				// command-backed (undoable). Because the prompt recomputes per request,
				// edits are reflected in the next AI request automatically.

				// relabel(obj?, 'wheel') — rename a part's semantic label (→ #wheel).
				relabel: ( obj, label ) => {

					if ( label === undefined && typeof obj === 'string' ) { label = obj; obj = undefined; }
					const node = obj ?? editor.selected;
					if ( ! node ) { appendOutput( 'relabel: select or pass an object.', 'info' ); return null; }
					if ( typeof label !== 'string' || ! label.trim() ) { appendOutput( 'relabel: pass a label string.', 'info' ); return null; }
					editor.execute( new SetLabelCommand( editor, node, label.trim() ) );
					appendOutput( `Labeled "${ node.name || node.uuid.slice( 0, 6 ) }" → "${ label.trim() }" (now addressable; reflected in the next AI request).`, 'result' );
					return node;

				},

				// tagClass(obj?, 'wheel') / untagClass(obj?, 'wheel') — add/remove a
				// semantic class (→ .wheel). obj defaults to the selection.
				// setActor('name', 'agent') — say who is driving this tab (kind: 'agent' or 'user'). Self-reported: the operation log (guides/ATTRIBUTION.md) records
				// it beside the channel, and an agent that does not say so is logged as the user.
				setActor: ( id, kind = 'agent' ) => {

					const a = editor.setActor( { id: String( id ), kind } );
					appendOutput( `Operations from this tab are logged as ${ a.kind } "${ a.id }".`, 'result' );
					return { id: a.id, kind: a.kind };

				},
				// saveAttribution(name?) — download the two artifacts attribution is computed from, apart from the scene: <name>.oplog.json and <name>.state.json
				saveAttribution: ( name = 'scene' ) => {

					const { oplog, state } = editor.attributionArtifacts();
					const base = String( name ).replace( /[^\w.+-]+/g, '_' );
					editor.utils.saveString( JSON.stringify( oplog ), base + '.oplog.json' );
					editor.utils.saveString( JSON.stringify( state ), base + '.state.json' );
					return { operations: oplog.ops.length, objects: state.counts.objects, files: [ base + '.oplog.json', base + '.state.json' ] };

				},
				tagClass: ( obj, cls ) => {

					if ( cls === undefined && typeof obj === 'string' ) { cls = obj; obj = undefined; }
					const node = obj ?? editor.selected;
					if ( ! node || typeof cls !== 'string' || ! cls.trim() ) { appendOutput( 'tagClass(obj?, "class")', 'info' ); return null; }
					editor.execute( new SetClassCommand( editor, node, cls.trim(), true ) );
					appendOutput( `Tagged "${ node.name || 'node' }" .${ cls.trim() }`, 'result' );
					return node;

				},
				untagClass: ( obj, cls ) => {

					if ( cls === undefined && typeof obj === 'string' ) { cls = obj; obj = undefined; }
					const node = obj ?? editor.selected;
					if ( ! node || typeof cls !== 'string' || ! cls.trim() ) { appendOutput( 'untagClass(obj?, "class")', 'info' ); return null; }
					editor.execute( new SetClassCommand( editor, node, cls.trim(), false ) );
					appendOutput( `Untagged "${ node.name || 'node' }" .${ cls.trim() }`, 'result' );
					return node;

				},

				// ── Selector-based part addressing (CSS-like grammar over scene graph) ──
				// Selectors: #id (unique label), .class, type, .a.b (compound),
				// A B (descendant), A > B (child), * (wildcard).
				// Example: query(scene, '.wheel.front') → all front wheels
				query: ( selector ) => {

					if ( typeof selector !== 'string' ) throw new Error( 'query: arg must be a selector string' );
					return selectorEngine.query( editor.scene, selector );

				},

				// queryOne(selector) — return first match or null
				queryOne: ( selector ) => {

					if ( typeof selector !== 'string' ) throw new Error( 'queryOne: arg must be a selector string' );
					const results = selectorEngine.query( editor.scene, selector );
					return results.length > 0 ? results[ 0 ] : null;

				},

				// isValidSelector(selector) — check syntax without matching
				isValidSelector: ( selector ) => selectorEngine.isValid( selector ),

				// listSelectors() — the ACTUAL addressable selectors in the current
				// scene, with counts (e.g. ".tire(×4)  #dump-bed  .red(×3)"). Use this
				// to discover what parts are called instead of guessing ".wheel". A
				// selector matching nothing means that label/class isn't in the scene —
				// run relabelAsset() if the import labeling pass hasn't tagged parts yet.
				listSelectors: () => {

					const counts = selectorCounts( editor.scene );
					if ( counts.length === 0 ) {

						appendOutput( 'No addressable selectors yet. Import an asset, or run relabelAsset() to label parts.', 'info' );
						return [];

					}
					const line = counts.map( ( { selector, count } ) => count > 1 ? `${ selector }(×${ count })` : selector ).join( '  ' );
					appendOutput( 'Addressable parts: ' + line, 'result' );
					return counts;

				},

				// ── op-JSON primitive + $S chainable API (the unified edit surface) ──
				// op({type, selector, ...args}) — execute ONE structured op (command-backed,
				// guarded, undoable). Closed set: recolor scale move rotate delete duplicate
				// retexture setMaterial spin bounce pulse fade orbit shake raw.
				op: ( opJSON ) => runOp( editor, opJSON ),
				// ops([...]) — execute a list of ops in sequence (multi-op decomposition).
				ops: ( opList ) => runOps( editor, opList ),
				// $S(selector) — jQuery-style chainable set; named methods are 3D ops.
				// Example: $S('.wheel').recolor('#111').spin('y', 1)
				// Aliases: Pick, pick — the same selector-picking function.
				$S: query,
				// make(name, geometry|null, material, { classes, parent, position, rotation, scale }) — the
				// labelled way to create an object: the name is required, not a default (Mesh, Group, Box…)
				// and unique in the scene, and at least one class is required; it throws otherwise.
				// geometry === null makes a Group. With `parent` the object is added under it.
				make: ( name, geometry, material, opts = {} ) => {

					const THREE = window.THREE;
					const classes = [].concat( opts.classes || opts.class || [] ).map( c => String( c ).trim() ).filter( Boolean );
					if ( isDefaultName( name ) ) throw new Error( 'make: a name is required, and "' + name + '" is a default, not an author name' );
					if ( classes.length === 0 ) throw new Error( 'make("' + name + '"): at least one class is required (opts.classes)' );
					const key = String( name ).trim().toLowerCase();
					let taken = false;
					editor.scene.traverse( o => { if ( ( o.name || '' ).trim().toLowerCase() === key ) taken = true; } );
					if ( taken ) throw new Error( 'make: the name "' + name + '" is already used in this scene' );
					const object = geometry === null ? new THREE.Group() : new THREE.Mesh( geometry, material );
					object.name = String( name ).trim();
					object.userData.customClasses = Array.from( new Set( classes ) );
					if ( object.isMesh ) object.castShadow = object.receiveShadow = opts.shadows !== false;
					if ( opts.position ) object.position.set( ...opts.position );
					if ( opts.rotation ) object.rotation.set( ...opts.rotation );
					if ( opts.scale !== undefined ) { if ( Array.isArray( opts.scale ) ) object.scale.set( ...opts.scale ); else object.scale.setScalar( opts.scale ); }
					if ( opts.parent ) opts.parent.add( object ); else editor.execute( new AddObjectCommand( editor, object ) );
					return object;

				},
				// setRenderAudio('audio/narration.wav', { language: 'en', label: 'English' }) — the narration track a published render carries:
				// a path relative to the scene file's folder in the repo (setRenderAudio(null) removes it). renderAudio() reads it.
				renderAudio: () => ( editor.scene.userData && editor.scene.userData.renderAudio ) || null,
				setRenderAudio: ( src, opts = {} ) => {

					if ( src === null || src === undefined || src === '' ) {

						delete editor.scene.userData.renderAudio;

					} else {

						if ( typeof src !== 'string' || /^[a-z]+:\/\//i.test( src ) || src.startsWith( '/' ) || src.includes( '..' ) ) throw new Error( 'setRenderAudio: pass a path inside the scene\'s repo folder, like "audio/narration.wav"' );
						editor.scene.userData.renderAudio = { src, language: opts.language || 'en', label: opts.label || 'English' };

					}
					if ( editor.work ) editor.work.touch();
					return editor.scene.userData.renderAudio || null;

				},
				// lint() → the objects that are not addressable, as text (empty string when all are).
				lint: () => formatViolations( lintScene( editor.scene ), 40 ),
				// requireLabels(true) — mark the scene so a commit is refused while any object is unnamed,
				// duplicated or classless; it throws now if there already are some. requireLabels(false) lifts it.
				requireLabels: ( on = true ) => {

					if ( on ) assertLabelled( editor.scene );
					editor.scene.userData.requireLabels = !! on;
					if ( editor.work ) editor.work.touch();
					return 'requireLabels ' + ( on ? 'on: every object is named and classed' : 'off' );

				},
				// asRecord() — mark the scene as a dataset record: it is then saved without the camera, the controls, the renderer settings or the undo
				// history, so opening it, orbiting and saving changes nothing; its view is derived from the scene on open. `packaging` says how the geometry
				// travels: 'pack' (saved beside the record) or 'plan' (only the labels, the source and the plan are saved, and the cut is regenerated from the hashed
				// source when the record is opened; not for skinned meshes). `parents` (default false) keeps SEG's one-integer-per-triangle provenance in the saved
				// record, which only the scoring path reads and which buries a name change in a diff. asRecord(false) lifts it. See guides/MESH_SEGMENT.md.
				asRecord: ( on = true, { packaging = 'pack', parents = false } = {} ) => {

					if ( on ) {

						if ( ! PACKAGING.declared.includes( packaging ) ) throw new Error( 'asRecord: packaging is "pack" or "plan"' );
						if ( ! PACKAGING.implemented.includes( packaging ) ) throw new Error( 'asRecord: packaging "' + packaging + '" is not implemented' );
						if ( packaging === 'plan' ) {

							let groups = 0, skinned = null;
							editor.scene.traverse( o => { if ( o.userData && o.userData.segmentation ) { groups ++; o.traverse( m => { if ( m.isSkinnedMesh && ! skinned ) skinned = m; } ); } } );
							if ( ! groups ) throw new Error( 'asRecord: packaging "plan" regenerates a cut from its source, and this scene has none (SEG.split a model first)' );
							if ( skinned ) throw new Error( 'asRecord: packaging "plan" does not cover skinned meshes ("' + skinned.name + '"): the skeleton, the weights and the clips are the source\'s, so a record of one has to keep them. Use packaging "pack"' );

						}
						editor.scene.userData.record = { schema: RECORD_SCHEMA, packaging, ...( parents ? { parents: true } : {} ), ...( editor.scene.userData.record && editor.scene.userData.record.view ? { view: editor.scene.userData.record.view } : {} ) };

					} else delete editor.scene.userData.record;
					if ( editor.work ) editor.work.touch();
					return on ? 'record on: saved without the camera, controls, renderer settings or history; packaging ' + packaging + ( parents ? '; with parents' : '; without parents' ) : 'record off';

				},
				// recordStatus() — for a plan record: whether each segmented group's geometry was regenerated from its source ('ready', and whether from the cache or
				// the network) or is 'unavailable' (with why). The record is open either way.
				recordStatus: () => {

					const out = [];
					editor.scene.traverse( o => { if ( o.userData && o.userData.segmentation ) { const st = editor.recordStatus && editor.recordStatus.get( o.uuid ); out.push( o.name + ': ' + ( st ? st.state + ( st.from ? ' (' + st.from + ')' : '' ) + ( st.message ? ' — ' + st.message : '' ) : 'geometry present (not a plan record, or not regenerated)' ) ); } } );
					return out.length ? out.join( '\n' ) : 'no segmented groups in this scene';

				},
				// recordView() — set the view a record opens with, deliberately, from the camera as it is now; recordView(false) goes back to the derived one.
				recordView: ( on = true ) => {

					const rec = editor.scene.userData.record;
					if ( ! rec ) throw new Error( 'recordView: the scene is not a record; call asRecord() first' );
					if ( on ) rec.view = { position: editor.camera.position.toArray().map( x => Math.round( x * 1e4 ) / 1e4 ), target: editor.controls.center.toArray().map( x => Math.round( x * 1e4 ) / 1e4 ) }; else delete rec.view;
					if ( editor.work ) editor.work.touch();
					return on ? 'view set: ' + JSON.stringify( rec.view ) : 'view derived from the scene';

				},
				// checkRecord() — what is wrong with this scene as a dataset record (the checks CI runs): the source pinned and hashed, the verification block, no presentation.
				checkRecord: () => {

					const problems = validateRecordJson( editor.toJSON() );
					return problems.length ? problems.map( p => '✗ ' + p ).join( '\n' ) : '✓ a valid record';

				},
				// $M('group') — non-destructive motion editing: $M.group('sparring', ['#f1','#f2']),
				// then .splice([[1.6,9],[14.6,22.1]], { blend: 0.25 }) / .play({from,to}) / .speed / .hold /
				// .collision() / .clear() / .asCommand(). The capture is never modified.
				$M: motion,
				// SEG.describe('#mesh') lists a mesh's UV islands and painted colours (or, on a scene unwrapped in pieces, its components: size and position first);
				// SEG.components / SEG.attach measure and place the pieces of a scene; SEG.split('#mesh', plan) cuts it into named, classed parts (one undo step);
				// SEG.preview(group) / SEG.restore() check the cut. See guides/MESH_SEGMENT.md.
				SEG: segment,
				Pick: query,
				pick: query,
				// ── Subtitles — the same cues the Render tab shows, kept on the scene ──
				// subtitles() → [{ id, start, end, text }] (output-video seconds)
				// setSubtitles([{ start, end, text }, ...]) → replaces them (undoable, autosaved)
				// importSrt(srtText) / exportSrt() → convert to / from .srt text (an import keeps the ids of the cues it is an edit of)
				// setCueId('cue-y0quet1', 'intro-question') → name one cue; nameCues() → readable ids for the cues that still have an auto-made one. An id is the cue's name in
				// captions.vtt and in a player link (&cue=<id>): author it once, and it does not move when cues are inserted
				subtitles: () => normalizeCues( editor.scene.userData && editor.scene.userData.renderSubtitles ),
				setSubtitles: ( cues, label ) => {

					if ( ! Array.isArray( cues ) ) throw new Error( 'setSubtitles: pass an array of { start, end, text }' );
					editor.execute( new SetSubtitlesCommand( editor, cues, label || 'Set subtitles (shell)' ) );
					return normalizeCues( editor.scene.userData && editor.scene.userData.renderSubtitles );

				},
				importSrt: ( srtText ) => {

					const cues = reconcileIds( normalizeCues( editor.scene.userData && editor.scene.userData.renderSubtitles ), parseSrt( String( srtText ) ) );
					if ( cues.length === 0 ) throw new Error( 'importSrt: no cues found in that text' );
					editor.execute( new SetSubtitlesCommand( editor, cues, `Import subtitles (${ cues.length } cues)` ) );
					return cues;

				},
				exportSrt: () => cuesToSrt( editor.scene.userData && editor.scene.userData.renderSubtitles ),
				setCueId: ( from, to ) => {

					const cues = normalizeCues( editor.scene.userData && editor.scene.userData.renderSubtitles );
					if ( ! cues.some( c => c.id === from ) ) throw new Error( `setCueId: no cue has the id "${ from }" (they are: ${ cues.map( c => c.id ).join( ', ' ) })` );
					if ( ! CUE_ID_PATTERN.test( String( to ) ) ) throw new Error( `setCueId: "${ to }" is not a valid cue id: letters, digits, "." "_" "~" "-", starting with a letter or digit, at most 64` );
					if ( from !== to && cues.some( c => c.id === to ) ) throw new Error( `setCueId: another cue already has the id "${ to }"` );
					editor.execute( new SetSubtitlesCommand( editor, cues.map( c => c.id === from ? { ...c, id: to } : c ), `Rename cue ${ from }` ) );
					return normalizeCues( editor.scene.userData.renderSubtitles ).map( c => c.id );

				},
				nameCues: () => {

					const cues = normalizeCues( editor.scene.userData && editor.scene.userData.renderSubtitles );
					const auto = c => /^cue-[a-z0-9]{6,}$/.test( c.id );
					const taken = new Set( cues.filter( c => ! auto( c ) ).map( c => c.id ) ), renamed = [];
					const next = cues.map( c => { if ( ! auto( c ) ) return c; const id = slugCueId( c.text, taken ); taken.add( id ); renamed.push( `${ c.id } -> ${ id }` ); return { ...c, id }; } );
					if ( renamed.length ) editor.execute( new SetSubtitlesCommand( editor, next, 'Name subtitle cues' ) );
					return renamed;

				},
				// holdTimelineAt(t) / holdTimelineAt(editor, t) → jump the whole scene to t seconds
				// (what scrubbing does), so you can read poses, bones and cameras at that moment
				holdTimelineAt: ( a, b ) => holdTimelineAt( editor, typeof a === 'number' ? a : b ),
				// OP_VOCABULARY — the closed op set + typed args (for introspection).
				OP_VOCABULARY,
				REFUSAL_CODES,

				// ── Agentic grounding tools (no vision model) ─────────────────────────
				// findAPI(text) — retrieve REAL API signatures (anti-hallucination)
				findAPI: ( text ) => findAPI( text ).map( h => h.sig ).join( '\n' ),
				// whatsVisible() — GPU color-pick: on-screen objects by coverage
				whatsVisible: () => whatsVisible( editor ),
				// whatsAt(x,y) — GPU color-pick: object under a viewport pixel
				whatsAt: ( x, y ) => whatsAt( editor, x, y ),
				// lasso(polygon) — screen-space lasso select over a polygon of viewport
				// pixels ([[x,y],…] or [{x,y},…]). Applies the selection AND returns a
				// chainable $S set: lasso([[20,20],[400,20],[400,300],[20,300]]).recolor('#f00')
				lasso: ( polygon, opts ) => query( lassoSelect( editor, polygon, { apply: true, ...( opts || {} ) } ) ),

				// ── Modeling ops (M1/M2) — same surface for UI and AI ─────────────────
				// Closures capture `editor` so the AI can call them without it.

				booleanUnion:     ( meshA, meshB, keepInputs )            => booleanUnion( editor, meshA, meshB, keepInputs ),
				booleanSubtract:  ( meshA, meshB, keepInputs )            => booleanSubtract( editor, meshA, meshB, keepInputs ),
				booleanIntersect: ( meshA, meshB, keepInputs )            => booleanIntersect( editor, meshA, meshB, keepInputs ),
				mirrorMesh:       ( mesh, axis )                          => mirrorMesh( editor, mesh, axis ),
				arrayDuplicate:   ( mesh, count, ox, oy, oz )             => arrayDuplicate( editor, mesh, count, ox, oy, oz ),
				subdivide:        ( mesh, iterations )                    => subdivide( editor, mesh, iterations ),

				// ── UI-to-shell parity globals ────────────────────────────────────────
				// Everything doable in the panels, callable from the shell. Graph mutations
				// go through Commands (undoable); scene-env changes dispatch the SAME signals
				// the Scene panel does, so shell + UI stay in lock-step.

				// addLight('directional'|'point'|'spot'|'ambient'|'hemisphere', { color,
				// intensity, position:[x,y,z], distance, angle, penumbra, decay, groundColor,
				// name } ) → adds a light (AddObjectCommand) and returns a chainable $S set.
				addLight: ( type = 'directional', opts = {} ) => {

					const T = window.THREE;
					const color = opts.color ?? 0xffffff;
					const intensity = opts.intensity ?? 1;
					let light;
					switch ( String( type ).toLowerCase() ) {

						case 'point':      light = new T.PointLight( color, intensity, opts.distance ?? 0, opts.decay ?? 2 ); break;
						case 'spot':       light = new T.SpotLight( color, intensity, opts.distance ?? 0, opts.angle ?? Math.PI / 3, opts.penumbra ?? 0, opts.decay ?? 2 ); break;
						case 'ambient':    light = new T.AmbientLight( color, intensity ); break;
						case 'hemisphere': light = new T.HemisphereLight( color, opts.groundColor ?? 0x444444, intensity ); break;
						default:           light = new T.DirectionalLight( color, intensity ); break;

					}
					if ( opts.name ) light.name = opts.name;
					if ( Array.isArray( opts.position ) ) light.position.set( opts.position[ 0 ] || 0, opts.position[ 1 ] || 0, opts.position[ 2 ] || 0 );
					else if ( ! light.isAmbientLight ) light.position.set( 5, 10, 7.5 );
					editor.execute( new AddObjectCommand( editor, light ) );
					return query( [ light ] );

				},

				// Scene environment — dispatch the same signals the Scene panel dispatches.
				setBackground: ( color = 0x000000 ) => {

					const hex = new window.THREE.Color( color ).getHex();
					editor.signals.sceneBackgroundChanged.dispatch( 'Color', hex, null, null, undefined, undefined, undefined, undefined );
					return `background → #${ hex.toString( 16 ).padStart( 6, '0' ) }`;

				},
				setFog: ( type = 'Fog', color = 0xcccccc, near = 1, far = 100, density = 0.0025 ) => {

					const hex = new window.THREE.Color( color ).getHex();
					editor.signals.sceneFogChanged.dispatch( type, hex, near, far, density );
					return `fog → ${ type }`;

				},
				clearFog: () => { editor.signals.sceneFogChanged.dispatch( 'None', 0, 0, 0, 0 ); return 'fog cleared'; },
				setEnvironment: ( mode = 'Default' ) => { editor.signals.sceneEnvironmentChanged.dispatch( mode, null ); return `environment → ${ mode }`; },

				// Group/ungroup (the Edit menu twins). groupSelection() groups the current
				// selection; pass a selector to group those instead. Both are undoable.
				// Matches the UI (Menubar.Edit): the whole multi-selection, parented nodes
				// only (you cannot group the scene root).
				groupSelection: ( selector = null, name = null ) => {

					const objs = ( selector
						? selectorEngine.query( editor.scene, selector )
						: editor.getSelectedObjects()
					).filter( o => o && o !== editor.scene && o !== editor.camera && o.parent !== null );
					if ( objs.length === 0 ) return 'nothing to group (select objects or pass a selector)';
					const group = new window.THREE.Group();
					if ( name ) group.name = name;
					editor.execute( new GroupObjectsCommand( editor, objs, group ) );
					editor.select( group );
					return query( [ group ] );

				},
				ungroupSelection: ( target = null ) => {

					const grp = target
						? ( typeof target === 'string' ? selectorEngine.query( editor.scene, target )[ 0 ] : target )
						: editor.selected;
					if ( ! grp ) return 'no group selected (select a group or pass one)';
					editor.execute( new UngroupObjectsCommand( editor, grp ) );
					return `ungrouped ${ grp.name || grp.uuid }`;

				},

				// Isolate / solo — show only the matched subtree (undoable visibility batch).
				isolate:  ( selector )  => _isolateTo( selector ),
				soloClass: ( name )     => _isolateTo( '.' + String( name ).replace( /^\./, '' ) ),
				showAll: () => {

					const cmds = [];
					editor.scene.traverse( n => { if ( n.isMesh && n.visible === false ) cmds.push( new SetValueCommand( editor, n, 'visible', true ) ); } );
					if ( cmds.length ) editor.execute( cmds.length === 1 ? cmds[ 0 ] : new MultiCmdsCommand( editor, cmds ) );
					return 'all meshes visible';

				},

				// History twins.
				undo: () => { editor.history.undo(); return 'undo'; },
				redo: () => { editor.history.redo(); return 'redo'; },
				clearScene: () => { editor.clear(); return 'scene cleared'; },

				// Exporters (File → Export twins). Export the selection, else the whole scene.
				// A source with no licence, or a proprietary one, is not exported until the caller says they know: exportGLB({ acknowledged: true }).
				exportGLB: ( opts = {} ) => new Promise( ( resolve ) => {

					const root = editor.selected || editor.scene, warnings = exportWarnings( root );
					if ( warnings.length && ! opts.acknowledged ) return resolve( 'export refused: ' + warnings.join( '; ' ) + '. Pass { acknowledged: true } to export anyway; the file carries the source\'s licence and attribution in asset.copyright.' );

					import( 'three/addons/exporters/GLTFExporter.js' ).then( ( { GLTFExporter } ) => {

						new GLTFExporter().parse( root,
							( result ) => resolve( _saveBlob( stampExport( root, result ), exportNameFor( editor, 'glb', { selection: true } ), 'application/octet-stream' ) ),
							( err ) => resolve( `export failed: ${ err }` ), { binary: true } );

					} );

				} ),
				exportGLTF: ( opts = {} ) => new Promise( ( resolve ) => {

					const root = editor.selected || editor.scene, warnings = exportWarnings( root );
					if ( warnings.length && ! opts.acknowledged ) return resolve( 'export refused: ' + warnings.join( '; ' ) + '. Pass { acknowledged: true } to export anyway; the file carries the source\'s licence and attribution in asset.extras.' );

					import( 'three/addons/exporters/GLTFExporter.js' ).then( ( { GLTFExporter } ) => {

						new GLTFExporter().parse( root,
							( result ) => resolve( _saveBlob( JSON.stringify( stampExport( root, result ), null, 2 ), exportNameFor( editor, 'gltf', { selection: true } ), 'application/json' ) ),
							( err ) => resolve( `export failed: ${ err }` ), {} );

					} );

				} ),
				exportOBJ: async () => {

					const { OBJExporter } = await import( 'three/addons/exporters/OBJExporter.js' );
					return _saveBlob( new OBJExporter().parse( editor.selected || editor.scene ), exportNameFor( editor, 'obj', { selection: true } ), 'text/plain' );

				},
				exportSTL: async () => {

					const { STLExporter } = await import( 'three/addons/exporters/STLExporter.js' );
					return _saveBlob( new STLExporter().parse( editor.selected || editor.scene ), exportNameFor( editor, 'stl', { selection: true } ), 'text/plain' );

				},
				exportPLY: () => new Promise( ( resolve ) => {

					import( 'three/addons/exporters/PLYExporter.js' ).then( ( { PLYExporter } ) => {

						new PLYExporter().parse( editor.selected || editor.scene,
							( result ) => resolve( _saveBlob( result, exportNameFor( editor, 'ply', { selection: true } ), 'text/plain' ) ), {} );

					} );

				} ),

				// Diagnostic: print the registered op schema
				listOps: () => opsSchema(),

				// ── Edit Mode ops ────────────────────────────────────────────────────
				// Enter Edit Mode: Tab key, or enterEditMode(). Exit: Tab or exitEditMode().
				// Keys: 1=vertex 2=edge 3=face  A=select all/none

				enterEditMode: ( mesh ) => editor.editModeController.enter( mesh ?? editor.selected ),
				exitEditMode:  ()       => editor.editModeController.exit(),

				extrude:     ( distance = 1 )    => editor.editModeController.runOp( ( em, sel ) => extrude( em, sel, { distance } ),    'extrude',     { distance } ),
				inset:       ( amount = 0.2 )    => editor.editModeController.runOp( ( em, sel ) => inset( em, sel, { amount } ),       'inset',       { amount } ),
				bevel:       ( amount = 0.1 )    => editor.editModeController.runOp( ( em, sel ) => bevel( em, sel, { amount } ),       'bevel',       { amount } ),
				deleteFaces: ()                  => editor.editModeController.runOp( ( em, sel ) => deleteFaces( em, sel ),              'deleteFaces', {} ),
				weld:        ( threshold = 0.01 )=> editor.editModeController.runOp( ( em, sel ) => weld( em, sel, { threshold } ),     'weld',        { threshold } ),
				planarUV:    ( axis = 'y' )      => editor.editModeController.runOp( ( em, sel ) => planarUV( em, sel, axis ),          'planarUV',    { axis } ),
				boxUV:       ()                  => editor.editModeController.runOp( ( em, sel ) => boxUV( em, sel ),                   'boxUV',       {} ),
				soften:      ( iterations = 1, factor = 0.5 ) => editor.editModeController.runOp( ( em, sel ) => soften( em, sel, { iterations, factor } ), 'soften', { iterations, factor } ),
				sculpt:      ( strength = 0.2, radius = 0.5, falloff = 'smooth' ) => editor.editModeController.runOp( ( em, sel ) => sculpt( em, sel, { strength, radius, falloff } ), 'sculpt', { strength, radius, falloff } ),

				// ── Selection helpers (used directly and in recipe-replayed code) ────────
				selectFaces:    ( ...ids ) => { const emc = editor.editModeController; if ( emc.active ) { emc.selection.setMode( 'face' ); ids.forEach( id => emc.selection.add( id ) ); emc.updateOverlay(); } },
				selectVertices: ( ...ids ) => { const emc = editor.editModeController; if ( emc.active ) { emc.selection.setMode( 'vertex' ); ids.forEach( id => emc.selection.add( id ) ); emc.updateOverlay(); } },
				selectEdges:    ( ...ids ) => { const emc = editor.editModeController; if ( emc.active ) { emc.selection.setMode( 'edge' ); ids.forEach( id => emc.selection.add( id ) ); emc.updateOverlay(); } },
				clearSelection: ()         => { const emc = editor.editModeController; if ( emc.active ) { emc.selection.clear(); emc.updateOverlay(); } },

				// ── Selection criteria (M6) ──────────────────────────────────────────────
				// Programmatic selection for AI-driven modeling
				selectTopFaces: ( count = 1 ) => {
					const emc = editor.editModeController;
					if ( ! emc.active ) return;
					emc.selection.setMode( 'face' );
					emc.selection.clear();
					const em = emc.em;
					const faces = em.faces.filter( f => f ).map( f => ( {
						id: f.id,
						centerY: em.faceCenter( f.id ).y,
					} ) ).sort( ( a, b ) => b.centerY - a.centerY ).slice( 0, count );
					faces.forEach( f => emc.selection.add( f.id ) );
					emc.updateOverlay();
				},
				selectFacingUp: ( threshold = 0.1 ) => {
					const emc = editor.editModeController;
					if ( ! emc.active ) return;
					emc.selection.setMode( 'face' );
					emc.selection.clear();
					const em = emc.em;
					em.faces.forEach( f => {
						if ( f ) {
							const n = em.faceNormal( f.id );
							if ( n.y >= threshold ) emc.selection.add( f.id );
						}
					} );
					emc.updateOverlay();
				},
				selectBoundaryEdges: () => {
					const emc = editor.editModeController;
					if ( ! emc.active ) return;
					emc.selection.setMode( 'edge' );
					emc.selection.clear();
					const em = emc.em;
					em.halfEdges.forEach( he => {
						if ( he.twin === - 1 ) emc.selection.add( Math.min( he.id, he.id ) );
					} );
					emc.updateOverlay();
				},

				// ── Spatial helpers ───────────────────────────────────────────────────
				// These are the correct way to reason about world-space dimensions;
				// reading raw geometry params ignores scale transforms.

				// {x,y,z} world-space bounding box size of any Object3D
				getSize: ( obj ) => getSize( obj ),

				// Y coordinate of the top face in world space — use for "place on top of"
				getTopY: ( obj ) => getTopY( obj ),

				// World-space center point of an Object3D's bounding box
				getCenter: ( obj ) => getWorldCenter( obj ),

				// Move `child` so it rests on top of `target` (no overlap)
				placeOnTop: function ( child, target ) {

					if ( ! child || ! target ) throw new Error( 'placeOnTop: two Object3D args required' );
					const halfH   = getSize( child ).y / 2;
					const topY    = getTopY( target );
					child.position.y = topY + halfH;

				},

				// lineFromPoints(points, color) → a Line through the given points.
				// Hides the BufferGeometry/LineBasicMaterial plumbing (neither is a
				// shell global) so nets / wires / paths have one blessed, working path.
				// points: array of Vector3 or [x,y,z] triples. Returns the Line (unadded).
				lineFromPoints: function ( points, color = 0xffffff ) {

					const T = window.THREE;
					const pts = ( points || [] ).map( p => p && p.isVector3 ? p : new T.Vector3( p[ 0 ], p[ 1 ], p[ 2 ] ) );
					if ( pts.length < 2 ) throw new Error( 'lineFromPoints: need at least 2 points' );
					const geom = new T.BufferGeometry().setFromPoints( pts );
					return new T.Line( geom, new T.LineBasicMaterial( { color } ) );

				},

				// addClip(object, clip) — register a finished AnimationClip on `object`
				// (defaults to the scene) so it shows up in the Animations panel and can
				// be played. Track names MUST be "<object.uuid>.<property>" (position /
				// scale → VectorKeyframeTrack[3], quaternion → QuaternionKeyframeTrack[4]).
				// Selects the animated object so the new clip is visible. Returns the clip.
				addClip: function ( object, clip ) {

					return registerAnimationClip( object, clip );

				},

				// addSpinClip(object, opts) — register a rotation animation that works for
				// FULL turns. A 2-keyframe quaternion track CAN'T express a 360° spin
				// because 0 and 2π map to antipodal quaternions (same orientation), so
				// slerp interpolates ~nothing. This sub-divides the turn into ≤90° steps
				// so each slerp segment goes the intended way and a full spin accumulates.
				// opts: { axis:'y', turns:1, seconds:8, pingPong:true, name }.
				// pingPong:true rotates out and back to the start (default); false = one way.
				addSpinClip: function ( object, opts = {} ) {

					const T = window.THREE;
					const target = ( object && object.isObject3D ) ? object : editor.scene;
					const axis = ( opts.axis || 'y' ).toLowerCase();
					const turns = opts.turns ?? 1;
					const seconds = opts.seconds ?? opts.duration ?? 8;
					const pingPong = opts.pingPong !== false;
					const name = opts.name || ( 'Spin ' + axis.toUpperCase() );

					const axisVec = new T.Vector3( axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0 );
					const total = turns * Math.PI * 2;

					// Forward sweep of angles in ≤90° steps, mirrored back and forth.
					const segments = Math.max( 1, Math.ceil( Math.abs( turns ) * 4 ) );
					const angles = [];
					for ( let i = 0; i <= segments; i ++ ) angles.push( ( total * i ) / segments );
					if ( pingPong ) for ( let i = segments - 1; i >= 0; i -- ) angles.push( ( total * i ) / segments );

					const baseQ = target.quaternion.clone();
					const tmpQ = new T.Quaternion();
					const times = [], values = [];
					const last = angles.length - 1;

					for ( let i = 0; i < angles.length; i ++ ) {

						times.push( ( seconds * i ) / last );
						tmpQ.setFromAxisAngle( axisVec, angles[ i ] ).premultiply( baseQ );
						values.push( tmpQ.x, tmpQ.y, tmpQ.z, tmpQ.w );

					}

					const track = new T.QuaternionKeyframeTrack( target.uuid + '.quaternion', times, values );
					return registerAnimationClip( target, new T.AnimationClip( name, - 1, [ track ] ) );

				},

				// makeTable(opts) → a complete, legged table Group (top + 4 corner legs),
				// correctly proportioned. Returns the Group (unadded) — add it with
				// AddObjectCommand. Hand-building furniture keeps dropping the legs; this
				// is the blessed path. opts: { position:[x,y,z]|Vector3, width=3, depth=2,
				// height=0.75, topColor, legColor, name }.
				makeTable: function ( opts = {} ) {

					const T = window.THREE;
					const w = opts.width ?? 3, d = opts.depth ?? 2, h = opts.height ?? 0.75;
					const topT = 0.1, legW = 0.1;
					const group = new T.Group();
					group.name = opts.name ?? 'Table';

					const topMat = new T.MeshStandardMaterial( { color: opts.topColor ?? 0x654321, roughness: 0.7, metalness: 0 } );
					const legMat = new T.MeshStandardMaterial( { color: opts.legColor ?? 0x3d2817, roughness: 0.8, metalness: 0 } );

					const top = new T.Mesh( new T.BoxGeometry( w, topT, d ), topMat );
					top.position.set( 0, h - topT / 2, 0 );
					top.name = 'Top';
					group.add( top );

					const legH = h - topT, lx = w / 2 - legW, lz = d / 2 - legW;
					[ [ - lx, - lz ], [ lx, - lz ], [ - lx, lz ], [ lx, lz ] ].forEach( ( c, i ) => {

						const leg = new T.Mesh( new T.BoxGeometry( legW, legH, legW ), legMat );
						leg.position.set( c[ 0 ], legH / 2, c[ 1 ] );
						leg.name = 'Leg ' + ( i + 1 );
						group.add( leg );

					} );

					if ( opts.position ) {

						if ( opts.position.isVector3 ) group.position.copy( opts.position );
						else group.position.set( opts.position[ 0 ], opts.position[ 1 ] ?? 0, opts.position[ 2 ] );

					}
					return group;

				},

				// makeChair(opts) → a COMPLETE chair Group (seat + 4 legs + backrest),
				// correctly proportioned and ORIENTED. Building chairs by hand repeatedly
				// drops the legs and faces the backrest the wrong way for half the seats;
				// this is the blessed, correct-by-construction path. Returns the Group
				// (unadded). opts: { position:[x,y,z]|Vector3, faceToward:[x,z]|Vector3,
				// rotationY, seatColor, legColor, scale, name }.
				// The chair faces +Z by convention (backrest at -Z, behind the occupant).
				// Pass faceToward the TABLE CENTER and it auto-rotates to face it, putting
				// the backrest on the far side — so chairs on opposite sides both face in.
				makeChair: function ( opts = {} ) {

					const T = window.THREE;
					const s = opts.scale ?? 1;
					const group = new T.Group();
					group.name = opts.name ?? 'Chair';

					const seatMat = new T.MeshStandardMaterial( { color: opts.seatColor ?? 0x8B4513, roughness: 0.7, metalness: 0 } );
					const legMat  = new T.MeshStandardMaterial( { color: opts.legColor ?? 0x654321, roughness: 0.8, metalness: 0 } );

					const seatW = 0.5 * s, seatD = 0.5 * s, seatT = 0.08 * s;
					const legH = 0.45 * s, legW = 0.06 * s;
					const backH = 0.5 * s, backT = 0.06 * s;

					const seat = new T.Mesh( new T.BoxGeometry( seatW, seatT, seatD ), seatMat );
					seat.position.set( 0, legH + seatT / 2, 0 );
					seat.name = 'Seat';
					group.add( seat );

					const lx = seatW / 2 - legW / 2, lz = seatD / 2 - legW / 2;
					[ [ - lx, - lz ], [ lx, - lz ], [ - lx, lz ], [ lx, lz ] ].forEach( ( c, i ) => {

						const leg = new T.Mesh( new T.BoxGeometry( legW, legH, legW ), legMat );
						leg.position.set( c[ 0 ], legH / 2, c[ 1 ] );
						leg.name = 'Leg ' + ( i + 1 );
						group.add( leg );

					} );

					// Backrest behind the occupant (at -Z), rising above the seat.
					const back = new T.Mesh( new T.BoxGeometry( seatW, backH, backT ), seatMat );
					back.position.set( 0, legH + seatT + backH / 2, - seatD / 2 + backT / 2 );
					back.name = 'Backrest';
					group.add( back );

					if ( opts.position ) {

						if ( opts.position.isVector3 ) group.position.copy( opts.position );
						else group.position.set( opts.position[ 0 ], opts.position[ 1 ] ?? 0, opts.position[ 2 ] );

					}

					// Orientation: face a target (backrest away from it) or an explicit angle.
					if ( opts.faceToward ) {

						const ft = opts.faceToward;
						const tx = ft.isVector3 ? ft.x : ft[ 0 ];
						const tz = ft.isVector3 ? ft.z : ft[ ft.length === 2 ? 1 : 2 ];
						// local +Z → (sin ry, 0, cos ry); aim it from the chair toward the target.
						group.rotation.y = Math.atan2( tx - group.position.x, tz - group.position.z );

					} else if ( opts.rotationY !== undefined ) {

						group.rotation.y = opts.rotationY;

					}
					return group;

				},

				// ── Toon look (WebGPU MToon; see guides/TOON_LOOK.md) ─────────────────
				//   toon(target, spec?, opts?)   mtoon(target, spec) under its look-spec name; spec adds
				//                         look: 'native' (or the string 'native') to revert. Takes the same
				//                         targets as shader(). Materials only (a scene with no light gets
				//                         a key + sky light, since toon is lit).
				//   toonMaterial(color, spec?)   a standalone toon material for a new Mesh
				toon: function ( target, spec, opts ) {

					const lib = needShaderLib( 'toon' );
					const roots = shaderTargets( target, 'toon' );
					return lib.executeLook( editor, roots, spec, shaderOpts( roots, opts ) );

				},
				// ── Shaders on any object (see guides/SHADERS.md; help('shader') prints the reference) ──
				//   shader(target, shader, params?, opts?)   give every mesh under target a shader, as one undo
				//        target   an object, an array, a $S() set, or a name / selector string
				//        shader   an id from shaders() ('mtoon', 'standard', 'fresnel', 'hologram', ...),
				//                 a THREE.Material, or a function (sourceMaterial) => Material
				//        opts     { scope: 'self' (just that mesh), skipOutlines: true, filter(mesh) }
				//        Meshes that shared a material keep sharing; baked "outline" meshes are left alone.
				//        Returns { id, params, meshes, materials }; the params are checked by one
				//        normaliser (shaders/shaderSpec.js) whichever verb you call.
				//   mtoon(target, spec?)    shader(target, 'mtoon', spec); spec nested (rim:{color}) or flat (rimColor) or mixed
				//   unshader(target)        back to the original materials, as one undo
				//   shaders()               the registry: ids, groups, parameters and defaults
				shader: function ( target, shader, params, opts ) {

					const lib = needShaderLib( 'shader' );
					const roots = shaderTargets( target, 'shader' );
					return lib.executeShader( editor, roots, shader, params, shaderOpts( roots, opts ) );

				},
				mtoon: function ( target, spec, opts ) {

					const lib = needShaderLib( 'mtoon' );
					const roots = shaderTargets( target, 'mtoon' );
					return lib.executeShader( editor, roots, 'mtoon', spec, shaderOpts( roots, opts ) );

				},
				unshader: function ( target, opts ) {

					const lib = needShaderLib( 'unshader' );
					const roots = shaderTargets( target, 'unshader' );
					return lib.executeRevert( editor, roots, shaderOpts( roots, { ...opts, skipOutlines: false } ) );

				},
				shaders: function () {

					return listShaders();

				},
				// help()          the main commands, grouped
				// help('shader')  one command or shader (shader, mtoon, toon, unshader, shaders, any shader id), from the registry
				help: function ( topic ) {

					if ( topic === undefined ) { printHelp(); return; }
					const lines = helpTopic( topic );
					if ( ! lines ) throw new Error( helpMissing( topic ) );
					lines.forEach( l => appendOutput( l, 'info' ) );

				},
				// ── Camera moves (see guides/CAMERA_PATHS.md) ───────────────────────
				//   simplifyCameras(opts?)  thin EVERY shot camera's dense keys in ONE undo step.
				//                           opts: a tolerance, 'tight'|'normal'|'loose' (default), or { tolerance (units),
				//                           rotation (deg), fov (deg), maxKeys, keepBeats (default true), dryRun }.
				//                           keepBeats keeps first/last keys, the shot start/end keys of the Render
				//                           Camera Sequence and the speed turning points. Returns
				//                           { cameras, before, after, changed, report: [{ camera, before, after }] }.
				simplifyCameras: function ( opts ) {

					const { dryRun, ...rest } = opts && typeof opts === 'object' ? opts : typeof opts === 'string' ? { preset: opts } : { tolerance: opts };
					const cameras = Object.fromEntries( Object.entries( editor.cameras ).filter( ( [ , camera ] ) => ! camera.userData.sibyl?.locked ) );
					const unlockedEditor = new Proxy( editor, { get: ( target, key ) => key === 'cameras' ? cameras : Reflect.get( target, key ) } );
					const r = simplifyAllCameras( unlockedEditor, rest, { dryRun: !! dryRun } );
					appendOutput( `${ r.cameras } camera${ r.cameras === 1 ? '' : 's' }: ${ r.before } → ${ r.after } keys${ dryRun ? ' (preview, nothing changed)' : '' }`, 'info' );
					return r;

				},
				// ── Face refine (see guides/FACE_REFINE.md) ──────────────────────────
				//   refineFace(vrm, opts?)  nudge a VRoid-style VRM face toward the proportions of a
				//                           real-face reference GLB: eye spacing/size, mouth width,
				//                           nose/lip/chin depth, skin tone. Existing blendshapes are
				//                           untouched. opts: { strength: 0–1 (0.5), geometry, materials }.
				//                           Returns { applied, measured, maxMove, revert() }.
				refineFace: function ( object, opts ) {

					if ( ! faceRefine ) throw new Error( 'refineFace: the face module is still loading (or failed to load; see the console); try again in a moment' );
					return faceRefine.refineFace( object, opts );

				},
				// ── Face bind (see guides/FACE_BIND.md) ──────────────────────────────
				//   driveFace(vrm, weights)  drive a face-bound VRM's expression morphs from face-morph
				//                            weights (array by source index, or { index|name: 0–1 }).
				//                            Morph influences only. Returns { applied, skipped }.
				driveFace: function ( object, weights ) {

					if ( ! faceBind ) throw new Error( 'driveFace: the face bind module is still loading (or failed to load; see the console); try again in a moment' );
					return faceBind.applyFaceWeights( object, weights );

				},
				toonMaterial: function ( color, spec ) {

					if ( ! toonLook ) throw new Error( 'toonMaterial: the toon module is still loading (or failed to load; see the console) — try again in a moment' );
					return toonLook.toonMaterial( color, spec );

				},

				// ── Third-party API ───────────────────────────────────────────────────
				// fetchAPI(url, options?) — call any HTTP API from the console and get
				// the parsed body back (JSON → object, else text). A plain-object body
				// is auto-JSON-encoded. `await` it:
				//   const d = await fetchAPI('https://api.example.com/items');
				//   await fetchAPI(url, { method:'POST', headers:{Authorization:'Bearer …'}, body:{x:1} });
				// NOTE: this reaches the network — data leaves the device, and the target
				// must allow CORS. (The editor is otherwise fully on-device.)
				fetchAPI: async function ( url, options = {} ) {

					const opts = { ...options };
					if ( opts.body && typeof opts.body === 'object' && ! ( opts.body instanceof FormData ) ) {

						opts.headers = { 'Content-Type': 'application/json', ...( opts.headers || {} ) };
						opts.body = JSON.stringify( opts.body );

					}
					const res = await fetch( url, opts );
					if ( ! res.ok ) throw new Error( `fetchAPI: ${ res.status } ${ res.statusText } — ${ url }` );
					const ct = res.headers.get( 'content-type' ) || '';
					return ct.includes( 'json' ) ? res.json() : res.text();

				},

				// ── Scene Q&A ─────────────────────────────────────────────────────────
				// askScene(question) — ask the AI a natural-language question about the
				// scene. Answer streams into the shell as text; nothing is executed.
				askScene: function ( question ) {

				if ( ! aiEngine.ready ) {

					appendOutput( 'AI not loaded — click "Load AI" first.', 'error' );
					return;

				}

				const messages = buildQAMessages( SCENE_QA_PROMPT, editor, String( question ) );
				appendOutput( '? ' + question, 'ai-prompt' );

				const streamDiv = document.createElement( 'div' );
				streamDiv.className = 'shell-line shell-ai-stream';
				const textNode = document.createTextNode( '' );
				const caret = document.createElement( 'span' );
				caret.className = 'shell-ai-caret';
				caret.textContent = ' ▌';
				streamDiv.appendChild( textNode );
				streamDiv.appendChild( caret );
				output.appendChild( streamDiv );

				let scrollQueued = false;

				aiEngine.stream( messages, {
					maxTokens: 300,
					temperature: 0.2,
					onToken: ( delta ) => {

						if ( delta ) textNode.appendData( delta );
						if ( ! scrollQueued ) {
							scrollQueued = true;
							requestAnimationFrame( () => { output.scrollTop = output.scrollHeight; scrollQueued = false; } );
						}

					},
				} ).then( response => {

					streamDiv.remove();

					// Extract text and usage from response
					const answer = typeof response === 'string' ? response : response?.text || '';
					const usage = typeof response === 'object' ? response?.usage : null;

					appendOutput( answer, 'result' );

					// Track usage: external APIs have token counts, local models don't
					if ( usage && ( usage.prompt_tokens || usage.completion_tokens ) ) {
						aiEngine._trackUsage( usage.prompt_tokens || 0, usage.completion_tokens || 0 );
					} else {
						// For local models, still track the request
						aiEngine._trackUsage( 0, 0 );
					}
					
					// Always display cost chip
					appendCostChip();

				} ).catch( err => {

					streamDiv.remove();
					appendOutput( 'Q&A error: ' + err.message, 'error' );

				} );

				},

				// ── Get available models ──────────────────────────────────────────────
				// getAvailableModels() — fetch list of available models (WebLLM + APIs)
				getAvailableModels: async function () {

					try {

						const res = await fetch( '/api/models' );
						const data = await res.json();
						console.table( data.models.map( m => ( {
							id: m.id,
							label: m.label,
							source: m.source,
							vram: m.vram_required_MB ? `${ m.vram_required_MB }MB` : 'N/A'
						} ) ) );
						return data;

					} catch ( e ) {

						appendOutput( 'Error fetching models: ' + e.message, 'error' );
						return null;

					}

				},

				// ── Ask external model ────────────────────────────────────────────────
				// askExternal(model, question) — ask an external API (Ollama, OpenAI, Claude)
				askExternal: async function ( model, question ) {

					try {

						const messages = [ { role: 'user', content: question } ];
						const res = await fetch( '/api/chat', {
							method: 'POST',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify( { model, messages, temperature: 0.7, max_tokens: 2000 } )
						} );
						const data = await res.json();

						// Handle both Ollama and OpenAI response formats
						const answer = data.message?.content || data.choices?.[ 0 ]?.message?.content || data.error;
						appendOutput( answer || 'No response', answer ? 'output' : 'error' );
						return answer;

					} catch ( e ) {

						appendOutput( 'Error querying model: ' + e.message, 'error' );
						return null;

					}

				},

				// ── Check API health ──────────────────────────────────────────────────
				// checkApiHealth() — verify external services are running
				checkApiHealth: async function () {

					try {

						const res = await fetch( '/api/health' );
						const health = await res.json();
						console.log( '🔍 API Health:', health );
						return health;

					} catch ( e ) {

						appendOutput( 'API health check failed: ' + e.message, 'error' );
						return null;

					}

				},

				// ── Eval harness ──────────────────────────────────────────────────────
				// evalAI([prompts]) — run the standing eval set through the agentic
				// loop and print a 3-axis (structure/spatial/semantic) pass/fail table.
				evalAI: function ( prompts ) { return evalAI( prompts ); },

				// evalEditMatrix('bare'|'scaffolded'|'constrained'|'reason-constrained'|'host-resolved')
				// — run the 5 fuzzy editing tasks on the current model; accumulates the
				// model×condition matrix and prints it. Load each model / flip condition
				// / add Haiku for the ceiling. 'constrained' = scaffolded + JSON-schema
				// constrained decode; 'reason-constrained' = constrained + a free-text
				// reasoning field before the ops (reason freely, constrain the output);
				// 'host-resolved' = host ranks the real parts + injects a numbered
				// candidate list, the model PICKS an id (pick-don't-compose) and an
				// unambiguous top candidate is resolved host-side with no model call.
				// The Shell does not await what a command returns, so a refusal (unknown condition, no sut_commit, repeat taken) or an abort would
				// otherwise reach only the browser console: print it in the Shell, once, and still reject for anyone who does await.
				evalEditMatrix: function ( condition, opts ) {

					const p = evalEditMatrix( condition, opts );
					p.catch( e => { if ( ! ( e && e.reported ) ) appendOutput( `✖ ${ ( e && e.message ) || e }`, 'error' ); } );
					return p;

				},
				// exportEvalData() — every call, row and run in the eval store (survives reload) as one JSONL + provenance.json.
				// listEvalRuns() — one line per run.  setEvalMeta({ sut_commit }) — remembered, recorded with every run.
				exportEvalData: function () { return exportEvalData(); },
				listEvalRuns: function () { return listEvalRuns(); },
				setEvalMeta: function ( meta ) { return setEvalMeta( meta ); },
				// saveEvalRows() — download the accumulated per-case rows as JSONL.
				saveEvalRows: function () { return saveEvalRows(); },

				// ── Scene-state guards ──────────────────────────────────────────────
				checkSharedMaterials: function () { return checkSharedMaterials(); },
				checkRecompileIdempotency: function ( sampleTimes ) { return checkRecompileIdempotency( sampleTimes ); },

			};

			// Build a named-parameter function so every scope var is a local;
			// eval() inside such a function reliably sees those locals.
			// eslint-disable-next-line no-new-func
			const __keys = Object.keys( scope );
			if ( ! editor.shellGlobals ) {

				// remember what the real scope holds, so the autocomplete knows every global (and its parameters) without a second list to keep in step
				editor.shellGlobals = {};
				for ( const k of __keys ) {

					try { const v = scope[ k ]; editor.shellGlobals[ k ] = typeof v === 'function' ? { k: /^[A-Z]/.test( k ) ? 'class' : 'fn', h: /^[A-Z]/.test( k ) ? undefined : hintOf( v ) } : { k: 'var' }; } catch ( e ) { editor.shellGlobals[ k ] = { k: 'var' }; }

				}

			}
			const __vals = __keys.map( k => scope[ k ] );
			const __fn   = new Function( ...__keys, '__shell_src__', 'return eval(__shell_src__)' );
			// the operations this line makes are the Shell's (and a declared agent's), numbered as one pass: export/oplog.js
			const result = editor.oplog ? editor.oplog.runShell( code, () => __fn.call( null, ...__vals, code ) ) : __fn.call( null, ...__vals, code );

			// Check if scene changed after execution
			const childrenCountAfter = editor.scene.children.length;
			const historyCmdCountAfter = editor.history.undos.length;
			const sceneChanged = childrenCountAfter !== childrenCountBefore || historyCmdCountAfter !== historyCmdCountBefore;

			// Shell code can mutate the scene directly (scene.add, position.x = …) without any
			// signal firing — tell the unsaved-work guard to re-check (debounced; see WorkGuard.js).
			if ( ! quiet && editor.work ) editor.work.touch();

			if ( result !== undefined && ! quiet ) {

				// a promise (SEG.source, the exporters): say so now, and show what it settles to, instead of printing "{}"
				if ( result && typeof result.then === 'function' ) {

					appendOutput( '… a promise: its result is shown when it settles', 'result' );
					result.then( v => { if ( v !== undefined ) appendOutput( formatValue( v ), 'result' ); }, e => appendOutput( String( e && e.message ? e.message : e ), 'error' ) );

				} else appendOutput( formatValue( result ), 'result' );

			}
			
			// Show scene change message
			if ( sceneChanged && ! quiet ) {
				const childDelta = childrenCountAfter - childrenCountBefore;
				const cmdDelta = historyCmdCountAfter - historyCmdCountBefore;
				let msg = '✨ Scene updated';
				if ( childDelta !== 0 ) {
					msg += ` (${childDelta > 0 ? '+' : ''}${childDelta} objects)`;
				}
				if ( cmdDelta > 0 ) {
					msg += ` — ${cmdDelta} command${cmdDelta > 1 ? 's' : ''} executed`;
				}
				appendOutput( msg, 'result' );
		}

	} catch ( err ) {

		if ( ! quiet ) appendOutput( err.toString(), 'error' );
		return { ok: false, error: err.toString() };

	}

	return { ok: true };

	}

	// ── AI execution — calls execute() directly (identical binding) ───────────

	// Stream AI tokens into a live output div. Returns raw full text.
	async function streamRaw( messages ) {

		const streamDiv = document.createElement( 'div' );
		streamDiv.className = 'shell-line shell-ai-stream';

		// Append only the incremental delta to a text node instead of rewriting the
		// whole output string every token. Rewriting `textContent = full` is O(n) per
		// token → O(n²) over a response, and it forces a layout each time on the same
		// main thread WebLLM's decode loop runs on — which throttles tokens/sec. A
		// text node + appendData( delta ) is O(delta), and scrolling is coalesced to
		// one rAF so we don't force reflow on every token.
		const textNode = document.createTextNode( '' );
		const caret = document.createElement( 'span' );
		caret.className = 'shell-ai-caret';
		caret.textContent = ' ▌';
		streamDiv.appendChild( textNode );
		streamDiv.appendChild( caret );
		output.appendChild( streamDiv );

		let scrollQueued = false;

		const response = await aiEngine.stream( messages, {
			onToken: ( delta ) => {
				if ( delta ) textNode.appendData( delta );
				if ( ! scrollQueued ) {
					scrollQueued = true;
					requestAnimationFrame( () => { output.scrollTop = output.scrollHeight; scrollQueued = false; } );
				}
			},
		} );

		// Extract text and usage data from response
		const fullText = typeof response === 'string' ? response : response?.text || '';
		const usage = typeof response === 'object' ? response?.usage : null;

		streamDiv.remove();

		// Track usage: external APIs have token counts, local models don't
		if ( usage && ( usage.prompt_tokens || usage.completion_tokens ) ) {
			aiEngine._trackUsage( usage.prompt_tokens || 0, usage.completion_tokens || 0 );
		} else {
			// For local models, still track the request
			aiEngine._trackUsage( 0, 0 );
		}

		// Always display cost chip (shows $0.00 for local models, actual cost for external)
		appendCostChip();

		return fullText;

	}

	// Stream and extract code block (for code-gen path).
	async function streamToOutput( messages ) {

		return extractCode( await streamRaw( messages ) );

	}

	// ── System prompt cache for mutable mode (avoid rebuilding on every request) ──
	// Caches buildSystemPrompt(opsSchema()) result, invalidated when scene changes.
	// opsSchema is expensive to compute (~50ms), SYSTEM_PROMPT is static but large (~4k tokens).
	// Reusing prevents needless prefill delays. Cache key is scene.uuid to detect changes.
	let promptCache = { sceneUuid: null, systemPrompt: null, lastOpsSchema: null };
	let aiTimerInterval = null;  // Timer for counting up elapsed seconds

	function getCachedSystemPrompt( editor ) {

		const currentUuid = editor.scene.uuid;
		if ( promptCache.sceneUuid === currentUuid && promptCache.systemPrompt ) {

			// Scene hasn't changed, reuse cached prompt
			return promptCache.systemPrompt;

		}

		// Scene changed or first call — rebuild and cache
		// OPTIMIZATION: Skip opsSchema when addressable parts exist.
		// If the scene has real parts to edit (.body, .wheel, etc.), those ARE the schema.
		// opsSchema just distracts the model with generic ops and bloats prefill by ~1.5k tokens.
		// Only include opsSchema if there are NO addressable parts (model needs op reference).
		const partsPreview = addressablePartsBlock( editor );
		const schema = partsPreview ? '' : opsSchema();  // Empty schema if parts exist
		const prompt = buildSystemPrompt( schema );
		promptCache = { sceneUuid: currentUuid, systemPrompt: prompt, lastOpsSchema: schema };
		return prompt;

	}

	async function runAI( userPrompt ) {

		// REPL helpers accidentally typed into the AI box → route to the JS surface
		// rather than asking the model to "build" the literal text (e.g. evalAI()).
		// These EXECUTE code, so they're honoured only in mutable mode.
		if ( isMutable() ) {

			if ( /^\s*evalAI\s*\(/.test( userPrompt ) ) { evalAI(); return; }
			// Route the full evalEditMatrix(...) call through the JS surface so any args
			// (condition, { debug:true }) work — it's in scope.
			if ( /^\s*evalEditMatrix\s*\(/.test( userPrompt ) ) { execute( userPrompt ); return; }
			if ( /^\s*(saveEvalRows|exportEvalData|listEvalRuns|setEvalMeta)\s*\(/.test( userPrompt ) ) { execute( userPrompt ); return; }

		}

		if ( ! aiEngine.ready ) {

			appendOutput( 'AI not loaded — click "Load AI" first.', 'error' );
			return;

		}

		// Read-only (Mutable unchecked): answer through the lean Q&A prompt only and
		// NEVER execute code or mutate the scene. Every prompt is treated as a
		// question regardless of the leading "?".
		const mutable = isMutable();
		const startsQ = userPrompt.startsWith( '?' );
		const question = startsQ ? userPrompt.slice( 1 ).trim() : userPrompt;
		const isQA = true;  // Always Q&A in read-only mode

		appendOutput( question, 'ai-prompt' );
		
		// Start countdown timer (counting up: 1s, 2s, 3s...)
		let elapsedSeconds = 0;
		if ( aiTimerInterval ) clearInterval( aiTimerInterval );  // Clear any previous timer
		aiStatus.textContent = '⏱ thinking…';
		aiTimerInterval = setInterval( () => {
			elapsedSeconds++;
			aiStatus.textContent = `⏱ ${elapsedSeconds}s`;
		}, 1000 );
		
		aiInput.disabled = true;
		aiAborted = false;
		stopBtn.disabled = false;
		stopBtn.style.display = '';

		try {

			// Always read-only: Q&A mode — stream plain-text answer, do not execute
			const messages = buildQAMessages( SCENE_QA_PROMPT, editor, question );
			const answer   = await streamRaw( messages );
			appendOutput( answer, 'result' );
			if ( aiAborted ) appendOutput( '■ Stopped by user.', 'info' );

		} catch ( err ) {

			appendOutput( 'AI error: ' + err.message, 'error' );

		} finally {

			if ( aiTimerInterval ) clearInterval( aiTimerInterval );  // Stop timer
			aiStatus.textContent = aiAborted ? 'stopped' : 'ready';
			stopBtn.style.display = 'none';
			aiInput.disabled = false;
			updateAIPlaceholder();
			aiInput.focus();

		}

	}

	// True when a Power-class (≥7B) model is loaded — used by the D1 routing hint.
	function isPowerModel() {

		return /\b\d{2,}B\b|7B|13B|34B|70B/i.test( aiEngine.modelId || '' );

	}

	// Input-token budget for the agentic loop, derived from the loaded model's
	// actual context window (reserve ~650 for the model's output). Returns
	// undefined before a window is known, so the loop falls back to its default.
	function aiTokenBudget() {

		// INPUT/context budget: how many tokens the prompt (system + scene + parts +
		// retry history) may occupy before the agentic loop trims/aborts, and the
		// upper bound for the eval harness's single-shot decode. It must track the
		// model's context window MINUS a small output reserve — NOT a fixed output
		// cap. A labeled ~30-part asset's edit prompt already reaches ~8.4k tokens,
		// so clamping this low makes the loop abort with "prompt exceeds the context
		// window" before it can retry. The normal code-gen/Q&A output is separately
		// bounded by AIEngine.stream's own maxTokens default.
		const w = aiEngine.contextWindow;
		return w ? Math.max( 2000, w - 650 ) : undefined;

	}

	// ── Scene-state guards (regression tests for the shared-material and
	// stale-rest-state bugs — see /memories/repo or the work-order commit) ────

	// checkSharedMaterials() — dev-mode audit: any two meshes in the scene that
	// reference the SAME Material instance get logged (with names) and returned
	// as groups. An empty array means every animatable node is independent.
	function checkSharedMaterials() {

		const groups = findSharedMaterials( editor.scene );
		appendOutput(
			groups.length === 0
				? '✅ No shared materials — every mesh has its own Material instance.'
				: `⚠️ ${ groups.length } shared-material group(s) found (see console for node names).`,
			groups.length === 0 ? 'result' : 'error'
		);
		return groups;

	}

	// checkRecompileIdempotency([sampleTimes]) — compile is supposed to be a
	// PURE function of (scene + animation model): sample the timeline at a few
	// times, then scrub/play/recompile the SAME model, sample again, and assert
	// byte-identical results. If recompiling depends on leftover runtime state
	// (the Bug 2 class of defect), this fails.
	function checkRecompileIdempotency( sampleTimes ) {

		const model = editor.timeline;
		if ( ! model || model.isEmpty() ) { appendOutput( 'checkRecompileIdempotency: timeline is empty — nothing to check.', 'error' ); return null; }

		const duration = model.duration || 1;
		const times = sampleTimes || [ 0, duration * 0.25, duration * 0.5, duration * 0.75, duration ];

		function snapshotAt( t ) {

			holdTimelineAt( editor, t );
			const snap = {};
			editor.scene.traverse( function ( node ) {

				const entry = {
					position: node.position.toArray().map( n => Math.round( n * 1e5 ) / 1e5 ),
					quaternion: node.quaternion.toArray().map( n => Math.round( n * 1e5 ) / 1e5 ),
					scale: node.scale.toArray().map( n => Math.round( n * 1e5 ) / 1e5 ),
				};
				if ( node.material && ! Array.isArray( node.material ) && typeof node.material.opacity === 'number' ) {

					entry.opacity = Math.round( node.material.opacity * 1e5 ) / 1e5;

				}

				snap[ node.uuid ] = entry;

			} );
			return snap;

		}

		const before = times.map( snapshotAt );

		// Perturb runtime state the way real usage would: scrub around, then
		// recompile the SAME model with no edits.
		holdTimelineAt( editor, duration * 0.37 );
		syncTimeline( editor );

		const after = times.map( snapshotAt );

		const diffs = [];
		for ( let i = 0; i < times.length; i ++ ) {

			const b = before[ i ], a = after[ i ];
			for ( const uuid in b ) {

				if ( JSON.stringify( b[ uuid ] ) !== JSON.stringify( a[ uuid ] ) ) {

					diffs.push( { t: times[ i ], uuid, before: b[ uuid ], after: a[ uuid ] } );

				}

			}

		}

		if ( diffs.length === 0 ) {

			appendOutput( `✅ Recompile is idempotent across ${ times.length } sampled times.`, 'result' );

		} else {

			console.warn( 'checkRecompileIdempotency: recompile-dependent drift found:', diffs );
			appendOutput( `⚠️ Recompile is NOT idempotent — ${ diffs.length } node/time mismatch(es) (see console).`, 'error' );

		}

		return diffs;

	}

	// ── Eval harness (Change Set E) ────────────────────────────────────────────
	// Runs the standing eval set through the real agentic loop and prints a 3-axis
	// pass/fail table. REPL: evalAI()  or  evalAI(EVAL_PROMPTS.slice(0,3)).
	async function evalAI( prompts = EVAL_PROMPTS ) {

		if ( ! aiEngine.ready ) { appendOutput( 'AI not loaded — click "Load AI" first.', 'error' ); return; }

		appendOutput( `Running eval set (${ prompts.length } prompts) on ${ aiEngine.modelId }…`, 'info' );

		// One prompt → structured per-axis inputs. Drives the SAME loop as runAI so
		// the eval measures real behaviour, not a separate path.
		async function generate( prompt ) {

			const before = new Set();
			editor.scene.traverse( o => { if ( o.isMesh ) before.add( o.uuid ); } );

			const apiHints = retrieveForPrompt( prompt );
			
			// Use cached system prompt for mutable edits
			const partsPreview = addressablePartsBlock( editor );
			let systemPrompt;
			if ( ! partsPreview ) {
				systemPrompt = SYSTEM_PROMPT;
			} else {
				systemPrompt = getCachedSystemPrompt( editor );
			}
			const messages = buildMessages( systemPrompt, editor, prompt, apiHints );

			// Capture the final generated code (for the not-overfit axis).
			let lastCode = '';
			const streamCode = async ( msgs ) => { lastCode = await streamToOutput( msgs ); return lastCode; };

			const res = await editor.oplog.within( { actor: { id: 'strata-ai:' + ( aiEngine.modelId || 'local' ), kind: 'agent' } }, () => runAgentic( {
				editor, messages, intent: prompt, maxRetries: 3, tokenBudget: aiTokenBudget(),
				deps: { streamCode, execute, appendOutput,
					validateCode, snapshotScene, sceneDiff, confirmChange, diffSummary, inspectScene,
					historyLen: () => editor.history.undos.length,
					rollbackTo: ( len ) => { while ( editor.history.undos.length > len ) editor.history.undo(); } },
			} ) );

			const execOk = !! ( res && res.ok );
			const objects = [];
			let partCount = 0;
			editor.scene.traverse( o => {

				if ( o.isMesh && ! before.has( o.uuid ) ) {

					partCount ++;
					const s = getSize( o );
					const c = getWorldCenter( o );
					objects.push( { size: [ s.x, s.y, s.z ], pos: [ c.x, c.y, c.z ] } );

				}

			} );

			// Distinct material colours across ALL scene meshes (for the recolor /
			// shared-material axis — both paddles green ⇒ count 1 ⇒ fail).
			const colors = new Set();
			editor.scene.traverse( o => {

				if ( o.isMesh && o.material && o.material.color ) colors.add( o.material.color.getHex() );

			} );

			// hadCode reflects whether code was actually extracted (so a thrown but
			// extracted snippet reads "threw on execute", not "no code extracted");
			// validate/exec collapse to the loop's ok result (it only succeeds when
			// validation + execution both passed).
			return { hadCode: lastCode.length > 0, validateOk: execOk, execOk, objects, partCount,
				code: lastCode, distinctColorCount: colors.size };

		}

		// Non-destructive: snapshot + restore so the eval never erases the user's
		// scene (editor.clear() also wipes persistent storage).
		const _snap = editor.toJSON();
		let results;
		try {

			results = await runEval( {
				prompts,
				deps: {
					generate,
					clearScene: () => { editor.clear(); },
					seed: ( code ) => { execute( code ); },
					log: ( line ) => appendOutput( line, 'info' ),
				},
			} );

		} finally {

			try { editor.clear(); await editor.fromJSON( _snap ); editor.storage.set( editor.sceneForSave() ); }
			catch ( e ) { appendOutput( `eval cleanup (scene restore) failed: ${ e.message }`, 'error' ); }

		}

		appendOutput( formatTable( results ), 'result' );
		return results;

	}

	// ── Import + Verify UX (M7) ──────────────────────────────────────────────────
	// Persistent (closure-level, not the per-execute scope) so it can be both the
	// REPL command and the auto-open-after-import hook. One panel at a time.
	let _verifyPanel = null;

	function openVerifyPanel( root, opts = {} ) {

		if ( opts.resolve || ! ( root && root.userData && root.userData.labelPass ) ) {

			// Explicit arg → selection → the most recent labeled asset.
			let r = root || editor.selected;
			if ( ! r || ! r.userData || ! r.userData.labelPass ) {

				let found = null;
				editor.scene.traverse( n => { if ( n.userData && n.userData.labelPass ) found = n; } );
				r = found || r;

			}
			root = r;

		}
		if ( ! root ) { appendOutput( 'verifyImport: import an asset first (or select one).', 'info' ); return null; }

		if ( _verifyPanel ) _verifyPanel.close();
		_verifyPanel = createVerifyPanel( root, {
			mount: document.body,   // fixed overlay — stays visible across sidebar tab switches
			log: ( m ) => appendOutput( m, 'result' ),
			selectNodes: ( nodes ) => { if ( nodes && nodes[ 0 ] ) editor.select( nodes[ 0 ] ); },
			onClose: () => { _verifyPanel = null; },
			// One undoable batch across every renamed family (correction-propagation).
			applyAll: ( assignments ) => {

				const cmds = [];
				for ( const { nodes, label } of assignments ) for ( const n of nodes ) cmds.push( new SetLabelCommand( editor, n, label ) );
				if ( cmds.length ) editor.execute( cmds.length === 1 ? cmds[ 0 ] : new MultiCmdsCommand( editor, cmds ) );

			},
		} );
		return _verifyPanel;

	}

	// The import pipeline calls this after Stage-4 labeling (low-coupling hook).
	editor.onVerifyReady = ( root ) => openVerifyPanel( root );

	// ── Eval matrix: the 5 fuzzy tasks × model × {bare, scaffolded} ──────────────
	// Persistent across calls so loading each model / flipping condition builds up
	// the matrix. REPL: evalEditMatrix('scaffolded')  then  evalEditMatrix('bare');
	// load Haiku (dev mode) and run again for the ceiling column.
	const _editMatrix = newMatrix();
	let _matrixRunning = false;
	// Session-scoped disambiguation memory (Part 4): when the host asks the user
	// which part they meant ("by 'the wheels' I mean the front ones"), the answer is
	// remembered for THIS conversation only — keyed by the normalized request, never a
	// global model change. Consulted before ranking so a settled ambiguity resolves
	// silently next time; cleared when the scene is replaced.
	const aiDisambig = makeDisambiguationMemory();
	editor.signals.editorCleared.add( () => aiDisambig.clear() );
	// Per-(model,condition,task,id) rows accumulated across runs → the re-run
	// JSONL artifact. saveEvalRows() (JS surface) downloads it.
	const _matrixRows = [];

	// What the loaded engine is, for the eval record: set when Load AI succeeds, cleared on Unload.
	// { kind:'client'|'server'|'webllm', wire?, provider?, ollama: { baseUrl, tag } | null }
	let activeAIPath = null;
	// The eval store (IndexedDB), opened on first use. Every call and row of every run is appended to it as it happens.
	let _evalStore = null;
	const evalStore = () => _evalStore || ( _evalStore = createIdbStore() );
	const readEvalMeta = () => { try { return JSON.parse( localStorage.getItem( 'strata-eval-meta' ) || '{}' ); } catch { return {}; } };

	// Output contract for the 'constrained' condition. Decoding enforces the schema
	// (well-formed JSON), this tells the model the SEMANTICS: emit an { ops:[…] }
	// envelope, one entry per operation, no prose, no code fences.
	const CONSTRAINED_JSON_INSTRUCTION = `

CONSTRAINED OUTPUT MODE — respond with ONLY a JSON object, no prose, no code fences:
{"ops":[{"op":"<op>","selector":"<css-selector>","args":{ … }}]}
- One array entry per operation (a compound request → multiple entries).
- "op" is one of the edit ops above; "selector" targets the part(s); "args" holds op-specific values (e.g. recolor→{"color":"#000000"}, scale→{"factor":2}, move→{"dy":0.3}).
- Do NOT split a single set edit ("all four wheels") into one op per node — one op, one selector.`;

	// Output contract for the 'reason-constrained' condition (reason-then-constrain).
	// Same constrained op envelope, but with a leading free-text "reasoning" field:
	// the model plans FIRST (which ops, which selectors, how many; don't over-split
	// co-referring sets like wheels⊇rims), THEN emits the schema-valid ops. The
	// reasoning is scratch — the parser reads only "ops".
	const REASON_CONSTRAINED_JSON_INSTRUCTION = `

REASON-THEN-CONSTRAIN OUTPUT MODE — respond with ONLY a JSON object, no prose, no code fences:
{"reasoning":"<think first: which ops, which selectors, how many>","ops":[{"op":"<op>","selector":"<css-selector>","args":{ … }}]}
- Fill "reasoning" FIRST — briefly plan the edit: is it one op or several? which selector targets each part? do any sets co-refer (e.g. wheels already include the rims — don't split them)? — THEN emit "ops".
- "op" is one of the edit ops above; "selector" targets the part(s); "args" holds op-specific values (e.g. recolor→{"color":"#000000"}, scale→{"factor":2}, move→{"dy":0.3}).
- One array entry per DISTINCT operation. Do NOT split a single set edit ("all four wheels") into one op per node — one op, one selector.`;

	// Output contract for the 'host-resolved' condition (pick-don't-compose), for
	// BOTH selector and op-type. Either/both may be HOST-ASSIGNED (verb→op is the
	// same deterministic closed-set mapping as selector resolution — "make it red"
	// is always `recolor`, never a fuzzy choice). A host-assigned field is dropped
	// from the schema (the model cannot emit or influence it — parity-by-
	// construction), but is shown as FIXED CONTEXT in the prompt: stripping it
	// entirely (rather than just making it unemittable) cratered multi-op /
	// op-selection, because the model's remaining reasoning lost its anchor.
	// @param {{ selectorFixed:object|null, opFixed:string|null, candidates:Array }} p
	function buildHostResolvedInstruction( { selectorFixed, opFixed, candidates } ) {

		const contextLines = [];
		if ( selectorFixed ) contextLines.push( `  TARGET (fixed — you cannot change it): ${ selectorFixed.selector }  (${ selectorFixed.count } node${ selectorFixed.count === 1 ? '' : 's' })` );
		if ( opFixed ) contextLines.push( `  OPERATION (fixed — you cannot change it): ${ opFixed }` );
		const context = contextLines.length
			? `\nHOST-RESOLVED CONTEXT (already decided — shown so you know what you're editing):\n${ contextLines.join( '\n' ) }\n`
			: '';

		const fields = [];
		if ( ! opFixed ) fields.push( '"op":"<op>"' );
		if ( ! selectorFixed ) fields.push( candidates && candidates.length ? '"selector":"<candidate-id>"' : '"selector":"<css-selector>"' );
		fields.push( '"args":{ … }' );

		const notes = [];
		if ( ! opFixed ) notes.push( '- "op" is one of the edit ops above.' );
		if ( ! selectorFixed ) notes.push( candidates && candidates.length
			? `- "selector" MUST be one of the candidate ids listed in ADDRESSABLE PARTS above (e.g. "c1", "c2"). Do NOT write a CSS selector — pick the id whose node count matches the request. If none fit, use "${ ESCAPE_ID }".`
			: '- "selector" targets the part(s).' );
		notes.push( '- "args" holds op-specific values (recolor→{"color":"#000000"}, scale→{"factor":2}, move→{"dy":0.3}).' );
		if ( opFixed || selectorFixed ) {

			const skip = [ opFixed && '"op"', selectorFixed && '"selector"' ].filter( Boolean ).join( ' or ' );
			notes.push( `- Do NOT include ${ skip } — ${ opFixed && selectorFixed ? 'both are' : 'it is' } fixed by the host.` );

		}

		return `${ context }
HOST-RESOLVED OUTPUT MODE — respond with ONLY a JSON object, no prose, no code fences:
{"ops":[{${ fields.join( ',' ) }}]}
${ notes.join( '\n' ) }
- One array entry per DISTINCT operation; do NOT split a single set edit into one op per node.`;

	}

	async function evalEditMatrix( condition = 'scaffolded', opts = {} ) {

		validateCondition( condition );   // throws: a typo must not silently run as 'scaffolded'
		if ( ! aiEngine.ready ) { appendOutput( 'AI not loaded — click "Load AI" first.', 'error' ); return; }
		if ( _matrixRunning ) { appendOutput( '⏳ eval matrix already running — let it finish (run conditions one at a time, awaited).', 'info' ); return; }
		_matrixRunning = true;
		const debug = opts.debug === true;
		const model = aiEngine.modelId || 'unknown';

		// ── Run identity and capture (guides/HARNESS_AUDIT.md): written down only, nothing here changes what a model is sent ──
		let rec, run, store, ctxInfo;
		try {

			const meta = readEvalMeta();
			const sutCommit = opts.sutCommit || meta.sut_commit || null;
			if ( ! sutCommit && opts.allowUnknownSut !== true ) throw new Error( 'sut_commit is not set, so this run could not be traced to the code that produced it. Run  setEvalMeta({ sut_commit: "<git sha of this build>" })  once (it is remembered), or pass { sutCommit }.' );
			const ap = activeAIPath || { kind: 'unknown', ollama: null };
			const path = pathFor( { kind: ap.kind, wire: ap.wire, modelId: model } );
			store = evalStore();
			const prior = await store.all();
			const prov = ap.ollama ? await readOllamaProvenance( ap.ollama.baseUrl, ap.ollama.tag ) : null;
			const repeat = chooseRepeat( prior, { model_tag: model, condition, path, model_digest: prov ? prov.model_digest : null }, opts.repeat );
			const scorerText = await ( await fetch( new URL( './ai/editMatrix.js', import.meta.url ) ) ).text();
			const requestedMax = aiTokenBudget();
			run = { run_id: makeRunId(), condition, model_tag: model, path, repeat };
			ctxInfo = Number.isFinite( opts.contextLength ) ? { value: opts.contextLength, source: 'manual' } : { value: null, source: null };
			if ( ap.ollama ) ctxInfo.refresh = async () => { ctxInfo.source = 'ollama /api/ps'; return readOllamaEffectiveContext( ap.ollama.baseUrl, ap.ollama.tag ); };
			rec = createRecorder( { store, run, context: ctxInfo } );
			await store.append( {
				kind: 'run', ...run, started: new Date().toISOString(), origin: location.origin,   // the store is per origin: say which one holds this run
				model_digest: prov ? prov.model_digest : null, quantization_level: prov ? prov.quantization_level : null, parameter_size: prov ? prov.parameter_size : null,
				server: prov ? { ollama_version: prov.ollama_version, trained_context: prov.trained_context } : null,
				decode: { temperature: 0, temperature_forwarded: temperatureForwarded( path, model ), max_tokens: requestedMax ?? null, max_tokens_effective: effectiveMaxTokens( path, model, requestedMax ), top_p: null, top_k: null, seed: null },
				sut_commit: sutCommit, scorer_sha256: await sha256Hex( scorerText ), provenance_errors: prov ? prov.errors : [],
			} );

		} catch ( e ) {

			_matrixRunning = false;
			throw e;

		}
		let _rowCount = 0;
		let _lastCall = { callIds: [], rawTexts: [], exception: null };
		// Conditions: 'bare' (no scaffolding), 'scaffolded' (parts injection),
		// 'constrained' (scaffolded + JSON-schema constrained decoding),
		// 'reason-constrained' (scaffolded + constrained decode with a free-text
		// reasoning field BEFORE the ops array — reason freely, constrain the output),
		// and 'host-resolved' (the host ranks the real parts and injects a NUMBERED
		// candidate list; the model PICKS an id from an enum instead of composing a
		// selector — pick-don't-compose, so an invalid selector is unemittable and an
		// unambiguous top candidate is resolved host-side with no model call for the
		// selector slot). All but 'bare' inject scaffolding.
		const injectParts = condition !== 'bare';
		const reasonConstrain = condition === 'reason-constrained';
		const hostResolve = condition === 'host-resolved';
		const constrainDecode = condition === 'constrained' || reasonConstrain;
		const opsResponseSchema = ! constrainDecode ? null
			: reasonConstrain ? buildReasonConstrainedOpsSchema() : buildConstrainedOpsSchema();
		// Host-resolved bookkeeping — how often the host resolved the selector with NO
		// model decision (cheap-first skip) and how often it had to ask (ambiguous /
		// escape). Reported honestly alongside the matrix (see the work order's "report
		// ask-rate and host-only-resolve rate"). _opTotal/_opHostSkip mirror this for
		// op-type (verb→op host resolution) — the same provenance story, one level up.
		let _hostSkip = 0, _hostAsk = 0, _hostTotal = 0;
		let _opHostSkip = 0, _opTotal = 0;
		appendOutput( `Eval matrix: ${ model } / ${ condition } — measuring the 5 tasks (single-shot, quiet)…`, 'info' );

		// Per-engine drift guard: host resolution is model-independent, so a host-
		// resolved op should snap to a host CANDIDATE, never a free-emitted selector.
		// A 'freeform'/'normalized'/'reject' method means the engine bypassed the
		// candidate constraint (the API-path bug). Opt-in via globalThis.__STRATA_DEBUG.
		const hostDriftWarn = ( r ) => {

			if ( ! r || ! globalThis.__STRATA_DEBUG ) return;
			if ( r.method === 'freeform' || r.method === 'normalized' || r.method === 'reject' )
				console.warn( `[host-resolve] engine free-emitted (method=${ r.method }, selector=${ r.selector }) — candidate constraint not enforced for this engine.` );

		};

		// Every model call of this run goes through here: the call is made exactly as before (same messages, same options object),
		// and what happened is recorded. An exception propagates unchanged; a context overflow aborts the run.
		async function modelCall( purpose, messages, callOpts, invoke ) {

			try {

				const result = await rec.call( { purpose, messages, opts: callOpts, ids: _lastCall.callIds, invoke: () => invoke( messages, callOpts ) } );
				_lastCall.rawTexts.push( typeof result === 'string' ? result : ( result && result.text ) || '' );
				return result;

			} catch ( e ) {

				_lastCall.exception = e;
				throw e;

			}

		}

		// runOnce — ONE quiet generation (no agentic loop, no retries, NO execution).
		// We only need the model's first-shot CODE to parse the op it emitted; the
		// selector resolves deterministically against the setup scene afterward.
		async function runOnce( prompt ) {

			_lastCall = { callIds: [], rawTexts: [], exception: null };
			const apiHints = retrieveForPrompt( prompt );
			
			// Use cached system prompt for mutable edits
			const partsPreview = addressablePartsBlock( editor );
			let systemPrompt;
			if ( ! partsPreview ) {
				systemPrompt = SYSTEM_PROMPT;
			} else {
				systemPrompt = getCachedSystemPrompt( editor );
			}
			// In the constrained conditions the model must emit schema-valid op JSON
			// (enforced by decoding) rather than the $S/op() JS surface, so tell it the
			// output contract explicitly; the schema handles well-formedness. The
			// reason-constrained variant additionally asks it to plan in a leading
			// free-text `reasoning` field before the ops.
			if ( reasonConstrain ) systemPrompt += REASON_CONSTRAINED_JSON_INSTRUCTION;
			else if ( constrainDecode ) systemPrompt += CONSTRAINED_JSON_INSTRUCTION;

			// ── Host-resolved multi-op decomposition (segment → N single-target) ──
			// Take op-COUNTING off the model: the host splits the request into N
			// target-scoped clauses (segmentRequest), then resolves each selector AND
			// each op-type INDEPENDENTLY through the same cheap-first path used for
			// single ops (verb→op is the same deterministic closed-set mapping as
			// selector resolution — "paint it red" is always `recolor`). Whichever of
			// the two the host resolves is dropped from the model's schema and shown
			// as fixed context; the model's per-segment job shrinks to whatever's
			// left (never below args). N is the host's answer, never the model's.
			// N=1 or an uncertain split falls through to the single-target path below.
			if ( hostResolve ) {

				const seg = segmentRequest( prompt, editor );
				if ( seg.confident && seg.segments.length > 1 ) {

					const entries = [];
					for ( const s of seg.segments ) {

						_hostTotal ++;
						const rank = rankSelectorCandidates( editor, s.targetPhrase );
						const cands = rank.candidates;
						const cheap = tryHostResolve( rank );
						if ( ! cands.length || rank.ambiguous ) _hostAsk ++;
						const opClass = classifyOpVerb( s.opPhrase );
						const selectorFixed = cheap.resolved || null;
						const opFixed = opClass.confident ? opClass.op : null;
						_opTotal ++;
						if ( selectorFixed ) _hostSkip ++; // host-assigned: no selector offered to the model
						if ( opFixed ) _opHostSkip ++; // host-assigned: no op-type offered to the model

						const segSchema = buildCandidateConstrainedOpsSchema( selectorFixed ? [] : candidateIds( cands ), { noSelector: !! selectorFixed, noOp: !! opFixed } );
						let segSys = partsPreview ? getCachedSystemPrompt( editor ) : SYSTEM_PROMPT;
						segSys += ( selectorFixed ? '' : '\n\n' + buildCandidateInjection( cands ) ) + buildHostResolvedInstruction( { selectorFixed, opFixed, candidates: cands } );
						const segMsgs = buildMessages( segSys, editor, s.opPhrase, retrieveForPrompt( s.opPhrase ), { injectParts: false } );
						const segResp = await modelCall( 'generation', segMsgs, { maxTokens: aiTokenBudget(), temperature: 0, schema: segSchema }, ( m, o ) => aiEngine.stream( m, o ) );
						const segRaw = typeof segResp === 'string' ? segResp : segResp?.text || '';
						const segUsage = typeof segResp === 'object' ? segResp?.usage : null;
						if ( segUsage && ( segUsage.prompt_tokens || segUsage.completion_tokens ) )
							aiEngine._trackUsage( segUsage.prompt_tokens || 0, segUsage.completion_tokens || 0 );

						let segObj = null;
						try { segObj = JSON.parse( segRaw ); }
						catch { const m = segRaw && segRaw.match( /\{[\s\S]*\}/ ); if ( m ) { try { segObj = JSON.parse( m[ 0 ] ); } catch { /* unparseable */ } } }
						const segOps = segObj && Array.isArray( segObj.ops ) ? segObj.ops : ( segObj && segObj.op ? [ segObj ] : [] );
						if ( ! segOps.length ) continue; // this segment failed independently — the other N-1 still apply

						const first = segOps[ 0 ];
						let selector, nodes, resolvedBy;
						if ( selectorFixed ) {

							// Host-assigned: the model never saw a selector field, so there
							// is nothing of the model's to resolve — assign directly.
							selector = selectorFixed.selector;
							nodes = new Set( selectorFixed.nodes );
							resolvedBy = 'host';

						} else {

							const r = resolveEmittedSelector( first.selector, cands, editor );
							hostDriftWarn( r );
							selector = r.selector;
							nodes = r.nodes instanceof Set ? r.nodes : new Set();
							resolvedBy = 'model';

						}
						const opResolvedBy = opFixed ? 'host' : 'model';
						// Part-1 guard: color-only setMaterial → recolor. A no-op when the
						// op was host-assigned (opFixed is never 'setMaterial').
						const canon = canonicalizeColorOnlySetMaterial( { op: opFixed || first.op, args: first.args || {} } );
						entries.push( { op: canon.op, selector, args: canon.args, nodes, resolvedBy, opResolvedBy } );

					}
					// Co-reference collapse (host-side): same op over the same/subset node
					// set is one op ("the wheels and rims" → both {4 wheels} recolor →
					// one). A DIFFERENT op on the same set is kept ("lift the cab and
					// paint it"). Compares resolved node sets, not the words.
					const ops = dedupeResolvedOps( entries ).map( e => ( { op: e.op, selector: e.selector, args: e.args, resolvedBy: e.resolvedBy, opResolvedBy: e.opResolvedBy } ) );
					return { code: JSON.stringify( { ops } ) };

				}

			}

			// ── Host-resolved path (pick-don't-compose) ──────────────────────────
			// Rank the REAL parts for THIS prompt host-side, and classify the request's
			// verb host-side too (verb→op is the same deterministic closed-set mapping
			// as selector resolution — "make it red" is always `recolor`, never a fuzzy
			// choice). Either/both may be HOST-ASSIGNED from text alone — dropped from
			// the schema entirely so the model cannot emit or influence them (parity-
			// by-construction), but still shown as fixed context. Whatever isn't
			// host-assigned is offered to the model to choose (constrained); "__none__"
			// = ask.
			let perPromptSchema = opsResponseSchema;
			let hostCandidates = null;
			let _hostAssignedSelector = null; // non-null ⇒ host resolved the selector from text alone
			let _hostAssignedOp = null; // non-null ⇒ host resolved the op-type from the verb
			if ( hostResolve ) {

				_hostTotal ++;
				_opTotal ++;
				const rank = rankSelectorCandidates( editor, prompt );
				hostCandidates = rank.candidates;
				// A settled ambiguity for this request (from an earlier clarify) resolves
				// silently: if the remembered selector is one of the offered candidates,
				// treat it as the cheap-first winner.
				const remembered = aiDisambig.get( prompt );
				const rememberedCand = remembered ? hostCandidates.find( c => c.selector === remembered ) : null;
				const cheap = rememberedCand ? { resolved: rememberedCand } : tryHostResolve( rank );
				if ( ! hostCandidates.length || rank.ambiguous ) _hostAsk ++;
				const opClass = classifyOpVerb( prompt );
				if ( cheap.resolved ) { _hostSkip ++; _hostAssignedSelector = cheap.resolved.selector; }
				if ( opClass.confident ) { _opHostSkip ++; _hostAssignedOp = opClass.op; }

				perPromptSchema = buildCandidateConstrainedOpsSchema( cheap.resolved ? [] : candidateIds( hostCandidates ), { noSelector: !! cheap.resolved, noOp: !! _hostAssignedOp } );
				systemPrompt += ( cheap.resolved ? '' : '\n\n' + buildCandidateInjection( hostCandidates ) )
					+ buildHostResolvedInstruction( { selectorFixed: cheap.resolved || null, opFixed: _hostAssignedOp, candidates: hostCandidates } );

			}

			const messages = buildMessages( systemPrompt, editor, prompt, apiHints, { injectParts: hostResolve ? false : injectParts } );
			const response = await modelCall( 'generation', messages, { maxTokens: aiTokenBudget(), temperature: 0, schema: perPromptSchema }, ( m, o ) => aiEngine.stream( m, o ) );

			// Extract text from response (handle both string and {text, usage} formats)
			const raw = typeof response === 'string' ? response : response?.text || '';
			const usage = typeof response === 'object' ? response?.usage : null;

			// Track cost for internal operations (silent, no user display)
			if ( usage && ( usage.prompt_tokens || usage.completion_tokens ) ) {
				aiEngine._trackUsage( usage.prompt_tokens || 0, usage.completion_tokens || 0 );
			}

			// Host-resolved: selector and/or op-type may be host-assigned directly (no
			// model choice), or the model emitted them and they still need mapping back
			// to nodes / canonicalizing — remapHostSelectors handles both per op.
			if ( hostResolve ) return { code: remapHostSelectors( raw, hostCandidates, _hostAssignedSelector, _hostAssignedOp ) };

			// Constrained output is raw JSON (no code fence) — parseEmittedOps reads it
			// directly; the JS-code conditions still go through the fenced-code extractor.
			return { code: constrainDecode ? raw : extractCode( raw ) };

		}

		// Rewrite a host-resolved model reply. Selector and op-type are each EITHER
		// host-assigned directly (hostAssignedSelector/hostAssignedOp set — the
		// model's schema had no such field, nothing of the model's to recover) OR
		// model-chosen (resolveEmittedSelector maps a candidate id/free-form emission
		// to nodes as before; the op-type is canonicalized — Part-1 guard — in case
		// the model picked the general `setMaterial` for what is really a color-only
		// `recolor`). Returns an { ops:[…] } JSON string for the parser.
		function remapHostSelectors( raw, candidates, hostAssignedSelector, hostAssignedOp ) {

			let obj = null;
			try { obj = JSON.parse( raw ); }
			catch { const m = raw && raw.match( /\{[\s\S]*\}/ ); if ( m ) { try { obj = JSON.parse( m[ 0 ] ); } catch { /* unparseable */ } } }
			if ( ! obj ) return raw;
			const ops = Array.isArray( obj.ops ) ? obj.ops : ( obj.op ? [ obj ] : [] );
			for ( const o of ops ) {

				if ( hostAssignedSelector != null ) {

					o.selector = hostAssignedSelector;
					o.resolvedBy = 'host';

				} else {

					const r = resolveEmittedSelector( o.selector, candidates, editor );
					hostDriftWarn( r );
					o.selector = r.selector; // concrete selector string or null
					o.resolvedBy = 'model';

				}

				if ( hostAssignedOp != null ) {

					o.op = hostAssignedOp;
					o.opResolvedBy = 'host';

				} else {

					o.opResolvedBy = 'model';

				}

				const canon = canonicalizeColorOnlySetMaterial( o ); // Part-1 guard, no-op if op !== 'setMaterial'
				o.op = canon.op;
				o.args = canon.args;

			}
			return JSON.stringify( { ops } );

		}

		// labelOnce — task-4 probe: a descriptor row → predicted label, SAME model.
		// Condition-aware (previously it ignored the condition → labeling could NEVER
		// show a bare→scaffolded delta, a harness artifact). BARE: raw descriptor + a
		// bare instruction = the floor. SCAFFOLDED: production-faithful framing (like
		// labelPass.LABEL_SYSTEM) — the row schema is explained (first token is the
		// graph role, ignore it; MATERIAL name is a STRONG hint) AND the asset context
		// production gets from seeing the whole part table is supplied. injectParts
		// (the matrix's scaffold knob) selects, so labeling scales with scaffolding
		// like the other tasks and a frontier model can actually pull ahead.
		async function labelOnce( lc ) {

			const descRow = typeof lc === 'string' ? lc : lc.desc;
			const asset = ( lc && lc.asset ) || '3D model';
			const system = injectParts
				? `You label ONE part of an imported ${ asset }, from derived descriptor facts (you cannot see geometry). The first token is the graph role ("leaf"=a mesh) — ignore it. Then come shape, region, size, symmetry pair, and a MATERIAL name which is a STRONG hint ("Rims"→wheel, "Grille"→grille, "Glass"→window). Reply with ONLY a 1-3 word part name.`
				: 'Name this single 3D part in 1-3 words from its descriptor facts. Reply with ONLY the name.';
			_lastCall = { callIds: [], rawTexts: [], exception: null };
			try {

				const labelMsgs = [
					{ role: 'system', content: system },
					{ role: 'user', content: descRow },
				];
				const reply = await modelCall( 'labeling', labelMsgs, { maxTokens: 12, temperature: 0 }, ( m, o ) => aiEngine.complete( m, o ) );
				return String( reply || '' ).split( /\r?\n/ )[ 0 ].replace( /["'`.]/g, '' ).trim();

			} catch ( e ) { if ( e && e.evalFatal ) throw e; return ''; }

		}

		// NON-DESTRUCTIVE: the eval clears the scene (and editor.clear() also wipes
		// persistent storage) per case, so snapshot the user's scene first and
		// restore + re-persist it after — running an eval must never erase your work.
		const _sceneSnapshot = editor.toJSON();

		let taskScores, runStatus = 'complete', runError = null;
		try {

			taskScores = await runEditMatrix( {
				clearScene: () => { editor.clear(); },
				runSetup: ( code ) => { execute( code, { quiet: true } ); },   // fixtures run silently
				runOnce,
				resolveSelector: ( sel ) => new Set( selectorEngine.query( editor.scene, sel ).map( n => n.name ).filter( Boolean ) ),
				colorBase: editColorBase,
				normalizeColor: ( c ) => { try { return new window.THREE.Color( c ).getHex(); } catch { return null; } },
				labelOnce,
				onProgress: ( msg ) => { aiStatus.textContent = msg; },
				callInfo: () => _lastCall,
				onRow: ( r ) => {

					const row = { model, condition, task: r.task, id: r.id, score: r.score, raw: r.raw, parsed: r.parsed, resolvedNodeSet: r.resolvedNodeSet, expectedNodeSet: r.expectedNodeSet, scoreNodeSet: r.scoreNodeSet, call_ids: r.call_ids || [], failure_kind: r.failure_kind ?? null, run_id: run.run_id, repeat: run.repeat };
					_matrixRows.push( row );
					_rowCount ++;
					rec.row( { task: r.task, id: r.id, score: r.score, raw: r.raw, parsed: r.parsed, resolvedNodeSet: r.resolvedNodeSet, expectedNodeSet: r.expectedNodeSet, scoreNodeSet: r.scoreNodeSet, call_ids: r.call_ids || [], failure_kind: r.failure_kind ?? null } );

				},
				onCase: debug ? ( d ) => {

					const flags = `op:${ d.pass.op ? '✓' : '✗' } sel:${ d.pass.sel ? '✓' : '✗' } arg:${ d.pass.arg ? '✓' : '✗' } multi:${ d.pass.multi ? '✓' : '✗' }`;
					appendOutput( `  [${ d.id }] "${ d.prompt }" → ${ d.emittedSel }   ${ flags }`, 'info' );
					if ( ! d.pass.sel && d.reasons.sel && d.reasons.sel.length ) appendOutput( `      sel: ${ d.reasons.sel.join( '; ' ) }`, 'info' );

				} : null,
			} );
			await rec.flush();   // every record is in the store, or the run says so

		} catch ( e ) {

			runStatus = e && e.evalFatal ? 'aborted' : 'failed';
			runError = e;

		} finally {

			_matrixRunning = false;
			// Restore the user's scene and re-persist it (editor.clear() wiped storage).
			try {

				editor.clear();
				await editor.fromJSON( _sceneSnapshot );
				editor.storage.set( editor.sceneForSave() );

			} catch ( e ) { appendOutput( `eval cleanup (scene restore) failed: ${ e.message }`, 'error' ); }

		}

		// how the run ended, appended to the store (a crash leaves a run with no run_end, which provenance reports as incomplete)
		const endRecord = {
			kind: 'run_end', run_id: run.run_id, finished: new Date().toISOString(), status: runStatus,
			reason: runError ? String( runError.message || runError ) : null,
			calls: rec.calls, rows: _rowCount, max_prompt_tokens_observed: rec.maxPromptTokens,
			server_context: { context_length: rec.contextLength, source: rec.contextSource },
			host_stats: hostResolve ? { selector_host_resolved: _hostSkip, selector_total: _hostTotal, ambiguous_ask: _hostAsk, op_host_resolved: _opHostSkip, op_total: _opTotal } : null,
		};
		try { await rec.persist( endRecord ); await rec.flush(); } catch ( e ) { appendOutput( `could not write the run_end record: ${ e.message }`, 'error' ); }
		if ( runError ) {

			appendOutput( `✖ eval run ${ run.run_id } (${ model } / ${ condition } / repeat ${ run.repeat }) ${ runStatus }: ${ runError.message || runError }`, 'error' );
			appendOutput( `${ rec.calls } call(s) and ${ _rowCount } row(s) up to the stop are in the eval store, marked ${ runStatus }. Do not use this run.`, 'error' );
			try { runError.reported = true; } catch { /* frozen error */ }
			throw runError;

		}

		recordRun( _editMatrix, { model, condition, taskScores, repeat: run.repeat } );
		const line = Object.entries( taskScores ).map( ( [ t, s ] ) => `${ t } ${ s.passed }/${ s.total }` ).join( '   ' );
		appendOutput( `${ model } / ${ condition }:   ${ line }`, 'result' );
		if ( hostResolve && _hostTotal ) {

			const skipPct = Math.round( 100 * _hostSkip / _hostTotal );
			const askPct = Math.round( 100 * _hostAsk / _hostTotal );
			const opSkipPct = _opTotal ? Math.round( 100 * _opHostSkip / _opTotal ) : 0;
			appendOutput( `host-resolved: ${ _hostSkip }/${ _hostTotal } selectors resolved host-side with no model call (${ skipPct }%); ${ _hostAsk }/${ _hostTotal } ambiguous → ask (${ askPct }%); ${ _opHostSkip }/${ _opTotal } op-types resolved host-side from the verb (${ opSkipPct }%).`, 'info' );

		}
		appendOutput( formatMatrix( _editMatrix ), 'result' );
		appendOutput( `${ _matrixRows.length } row(s) logged — saveEvalRows() to download JSONL.`, 'info' );
		appendOutput( `run ${ run.run_id }: repeat ${ run.repeat }, ${ rec.calls } call(s), ${ _rowCount } row(s) saved to the eval store (${ store.kind }) — exportEvalData() downloads everything.`, 'info' );
		return taskScores;

	}

	// Download the accumulated per-(model,condition,task,id) rows as JSONL.
	function saveEvalRows() {

		if ( ! _matrixRows.length ) { appendOutput( 'No eval rows yet — run evalEditMatrix(...) first.', 'info' ); return; }
		const jsonl = _matrixRows.map( r => JSON.stringify( r ) ).join( '\n' );
		const blob = new Blob( [ jsonl ], { type: 'application/x-ndjson' } );
		const url = URL.createObjectURL( blob );
		const a = document.createElement( 'a' );
		a.href = url; a.download = 'eval-matrix-rows.jsonl'; a.click();
		URL.revokeObjectURL( url );
		appendOutput( `Saved ${ _matrixRows.length } eval rows → eval-matrix-rows.jsonl`, 'result' );

	}

	// ── The eval store: survives a reload, one flat record stream, every record carries its run_id ──

	function downloadText( name, text, type ) {

		const url = URL.createObjectURL( new Blob( [ text ], { type } ) );
		const a = document.createElement( 'a' );
		a.href = url; a.download = name; a.click();
		URL.revokeObjectURL( url );

	}

	/** Everything in the store: one JSONL of calls, rows and run records, plus provenance.json (one object per run). */
	async function exportEvalData() {

		const records = await evalStore().all();
		if ( ! records.length ) { appendOutput( 'The eval store is empty — run evalEditMatrix(...) first.', 'info' ); return { records: 0, runs: 0 }; }
		const provenance = mergeProvenance( records );
		const stamp = new Date().toISOString().replace( /[-:]/g, '' ).replace( /\.\d+Z$/, 'Z' );
		downloadText( `eval-data-${ stamp }.jsonl`, toJsonl( records ), 'application/x-ndjson' );
		downloadText( `provenance-${ stamp }.json`, JSON.stringify( provenance, null, 2 ) + '\n', 'application/json' );
		appendOutput( `Saved ${ records.length } record(s) from ${ provenance.length } run(s): eval-data-${ stamp }.jsonl and provenance-${ stamp }.json`, 'result' );
		return { records: records.length, runs: provenance.length };

	}

	/** The runs in the store, one line each. */
	async function listEvalRuns() {

		const records = await evalStore().all();
		const runs = mergeProvenance( records );
		if ( ! runs.length ) { appendOutput( 'The eval store is empty.', 'info' ); return []; }
		const count = ( id, kind ) => records.filter( r => r.run_id === id && r.kind === kind ).length;
		appendOutput( runs.map( r => `${ r.run_id }  ${ String( r.model_tag ).padEnd( 22 ) } ${ String( r.condition ).padEnd( 18 ) } repeat ${ r.repeat }  ${ String( r.path ).padEnd( 22 ) } ${ String( r.status ).padEnd( 10 ) } ${ count( r.run_id, 'call' ) } calls  ${ count( r.run_id, 'row' ) } rows` ).join( '\n' ), 'result' );
		return runs;

	}

	/** Remembered settings that go into every run's provenance, e.g. setEvalMeta({ sut_commit: 'abc1234' }). */
	function setEvalMeta( meta = {} ) {

		const next = { ...readEvalMeta(), ...meta };
		localStorage.setItem( 'strata-eval-meta', JSON.stringify( next ) );
		appendOutput( 'eval meta: ' + JSON.stringify( next ), 'info' );
		return next;

	}

	// ── Stop AI button ─────────────────────────────────────────────────────────

	stopBtn.addEventListener( 'click', function () {

		if ( ! aiEngine.ready ) return;
		aiAborted = true;
		aiEngine.interrupt();
		
		// Make input responsive IMMEDIATELY (don't wait for stream to fully exit)
		// User should be able to type again instantly, even if stream cleanup is ongoing
		aiInput.disabled = false;
		aiInput.focus();
		stopBtn.disabled = true;
		aiStatus.textContent = 'stopping…';

	} );

	// ── First-run hint + opt-in download notice ───────────────────────────────
	// Typing JavaScript needs nothing. Load AI is the only thing that downloads, so it says how much
	// first and asks once per model (a model already loaded on this machine is cached and skips the question).

	const isExternalModel = v => isClientModel( v ) || [ 'ollama:', 'gpt-', 'claude-' ].some( p => v.startsWith( p ) );

	// "~1.8 GB download" for an on-device model (its size is in the dropdown label); "no download" for an API.
	function modelSizeText() {

		const opt = modelSelect.selectedOptions[ 0 ];
		if ( opt && isExternalModel( opt.value ) ) return 'no download';
		const m = opt && /([\d.]+) (GB|MB)/.exec( opt.textContent );
		return '~' + ( m ? m[ 1 ] + ' ' + m[ 2 ] : '1.8 GB' ) + ' download';

	}

	// "Try" examples on the same first-run line (click puts one into the input; hidden once a command has run)
	const tryLine = document.createElement( 'span' );
	tryLine.className = 'shell-hint-try';
	tryLine.append( ' Try ' );

	for ( const [ i, example ] of [ 'help', 'listSelectors()' ].entries() ) {

		if ( i > 0 ) tryLine.append( ' or ' );
		const chip = document.createElement( 'button' );
		chip.type = 'button';
		chip.className = 'shell-hint-example';
		chip.textContent = example;
		chip.title = 'Put "' + example + '" in the input';
		chip.addEventListener( 'click', function () { input.value = example; input.focus(); } );
		tryLine.appendChild( chip );

	}

	function updateHint() {

		const size = modelSizeText();
		const download = size === 'no download';

		if ( aiEngine.ready ) hint.textContent = 'AI helper loaded. Typing JavaScript works as before.';
		else if ( download ) hint.textContent = 'Type JavaScript below, it works with no AI. The AI helper is optional: Load AI connects to the selected API and downloads nothing.';
		else hint.textContent = 'Type JavaScript below, it works with no AI. The AI helper is optional: Load AI downloads a model (' + size.replace( ' download', '' ) + ' for the selected one, kept by the browser) only when you click it.';

		if ( history.length === 0 ) hint.appendChild( tryLine );

		loadBtn.title = download ? 'Optional: connect the AI helper (no download). JavaScript works without it.' : 'Optional: download an on-device AI model (' + size.replace( ' download', '' ) + ', once) so you can describe edits in words. JavaScript works without it.';
		if ( aiInput.disabled ) aiInput.placeholder = 'Optional AI: click Load AI first (' + size.replace( ' download', '' ) + ')';

	}

	modelSelect.addEventListener( 'change', updateHint );
	new MutationObserver( updateHint ).observe( modelSelect, { childList: true } );
	new MutationObserver( updateHint ).observe( loadBtn, { childList: true } );
	updateHint();

	loadBtn.addEventListener( 'click', function ( e ) {

		if ( aiEngine.ready || aiEngine.loading ) return;
		const v = modelSelect.value;
		if ( isExternalModel( v ) || localStorage.getItem( 'shell-ai-model' ) === v ) return;

		const go = window.confirm( 'Download the AI model?\n\n' + v + '\n' + modelSizeText() + ' (one time; the browser keeps it afterwards).\n\nThe shell works without it: typing JavaScript never needs the AI.' );
		if ( ! go ) e.stopImmediatePropagation();

	}, true );

	// ── Load AI button ────────────────────────────────────────────────────────

	loadBtn.addEventListener( 'click', async function () {

		if ( aiEngine.ready || aiEngine.loading ) return;

		const selectedModel = modelSelect.value;
		const isClient = isClientModel( selectedModel );
		const isServerExternal = ! isClient && [ 'ollama:', 'gpt-', 'claude-' ].some( prefix => selectedModel.startsWith( prefix ) );
		const isExternal = isClient || isServerExternal;

		loadBtn.disabled = true;
		modelSelect.disabled = true;
		aiStatus.textContent = isExternal ? 'checking…' : 'loading…';
		progressWrap.style.display = isExternal ? 'none' : 'block';
		progressBar.style.width = '0%';

		try {

			if ( isClient ) {

				// Client-side external API: the browser calls the provider DIRECTLY
				// (no server proxy). No health check — the first request surfaces any
				// key/CORS error. Same unified streamFn contract as the server path.
				const cfg = getClientConfig( selectedModel );
				if ( ! cfg ) throw new Error( 'client API config not found — reconfigure it via ⚙ API' );
				if ( ! cfg.model ) throw new Error( 'client API config has no model id' );

				const { stream, interrupt } = makeClientEngine( cfg );
				aiEngine.setExternalAPI( cfg.model, stream, interrupt );
				activeAIPath = { kind: 'client', wire: cfg.wire || ( cfg.provider === 'anthropic' ? 'anthropic' : 'openai' ), provider: cfg.provider, ollama: ( cfg.provider === 'ollama' || isLocalOllama( cfg.baseUrl ) ) ? { baseUrl: cfg.baseUrl, tag: cfg.model } : null };

				aiStatus.textContent = 'ready';
				loadBtn.textContent = '✓ AI';
				unloadBtn.style.display = '';
				aiInput.disabled = false;
				updateAIPlaceholder();
				aiInput.focus();
				localStorage.setItem( 'shell-ai-model', selectedModel );
				appendOutput( 'AI ready — model: ' + cfg.model + '  (client-side ' + cfg.provider + ' API, direct from browser)', 'info' );

			} else if ( isServerExternal ) {

				// External API: verify health and set up via aiEngine
				const healthRes = await fetch( '/api/health' );
				const health = await healthRes.json();

				// Check if the selected API source is available
				const source = selectedModel.startsWith( 'ollama:' ) ? 'ollama' : selectedModel.startsWith( 'gpt-' ) ? 'openai' : 'claude';
				if ( health.services[ source ] !== 'running' && health.services[ source ] !== 'configured' ) {

					throw new Error( `${source} API not configured or not running` );

				}

				// Set up external API with unified interface. When the caller supplies
				// an onToken handler we ask the server to STREAM (Server-Sent Events) so
				// cloud replies arrive token-by-token, exactly like the local WebLLM
				// path; complete() (no onToken) keeps the simpler one-shot JSON request.
				const streamFn = async ( messages, opts = {} ) => {

					const wantStream = typeof opts.onToken === 'function';

					// Retry on 429 (rate limit) with backoff so a transient limit never
					// returns empty (which the agentic loop would mistake for "no code
					// block" and waste a retry). The server also retries upstream; this
					// is the client-side safety net for sustained eval throughput.
					const maxRateRetries = 6;
					for ( let attempt = 0; ; attempt ++ ) {

						const res = await fetch( '/api/chat', {
							method: 'POST',
							headers: { 'Content-Type': 'application/json' },
							body: JSON.stringify( {
								model: selectedModel,
								messages,
								temperature: opts.temperature ?? 0.7,
								stream: wantStream,
								// Cloud models bill by actual output tokens and stop at
								// end_turn, so a generous cap costs nothing for short replies
								// but prevents mid-code-block truncation (an unterminated
								// fence makes the extractor correctly reject the output).
								// The 600-token default is tuned for memory-bound WebLLM;
								// it's far too low for verbose cloud models.
								max_tokens: Math.max( opts.maxTokens ?? 0, 4096 ),
								// Constrained-decode schema ('constrained' eval condition):
								// the server relays it to each provider's structured-output
								// mechanism (Ollama format / OpenAI json_schema / Claude tool).
								...( opts.schema ? { schema: opts.schema } : {} )
							} )
						} );

						// Rate limited — wait and retry (don't surface as a code failure).
						// Checked before reading the body so the stream isn't consumed.
						if ( res.status === 429 && attempt < maxRateRetries ) {

							const retryAfter = parseFloat( res.headers.get( 'retry-after' ) );
							const waitMs = Number.isFinite( retryAfter )
								? Math.ceil( retryAfter * 1000 )
								: Math.min( 2000 * Math.pow( 2, attempt ), 30000 );
							opts.onToken?.( '', `⏳ rate limited — waiting ${ Math.round( waitMs / 1000 ) }s…` );
							await new Promise( r => setTimeout( r, waitMs ) );
							continue;

						}

						const contentType = res.headers.get( 'content-type' ) || '';

						// ── Streaming path (Server-Sent Events) ─────────────────────────
						if ( wantStream && res.ok && contentType.includes( 'text/event-stream' ) ) {

							const reader = res.body.getReader();
							const decoder = new TextDecoder();
							let buf = '', full = '', usage = null;

							for ( ;; ) {

								const { value, done } = await reader.read();
								if ( done ) break;
								buf += decoder.decode( value, { stream: true } );

								// SSE events are separated by a blank line.
								let sep;
								while ( ( sep = buf.indexOf( '\n\n' ) ) >= 0 ) {

									const evt = buf.slice( 0, sep );
									buf = buf.slice( sep + 2 );

									for ( const rawLine of evt.split( '\n' ) ) {

										const line = rawLine.trim();
										if ( ! line.startsWith( 'data:' ) ) continue;
										const payload = line.slice( 5 ).trim();
										if ( ! payload || payload === '[DONE]' ) continue;

										let o;
										try { o = JSON.parse( payload ); } catch { continue; }
										if ( o.error ) throw new Error( o.error );
										if ( o.delta ) { full += o.delta; opts.onToken( o.delta, full ); }
										if ( o.usage ) { usage = o.usage; } // Capture usage from stream events

									}

								}

							}

							// Return object with both text and usage for AIEngine cost tracking
							return { text: full, usage };

						}

						// ── One-shot JSON path (complete(), or non-streaming server) ────
						const data = await res.json().catch( () => ( {} ) );

						// Surface API/transport errors as exceptions so the loop reports
						// them instead of mistaking an error string for "no code".
						if ( ! res.ok || data.error ) {

							const msg = data.error || `HTTP ${ res.status }`;
							const err = new Error( msg );
							err.status = res.status;
							throw err;

						}

						// Handle both Ollama and OpenAI response formats
						const answer = data.message?.content || data.choices?.[ 0 ]?.message?.content || '';

						// ── Extract usage for cost tracking ────────────────────────────────
						// OpenAI: data.usage = { prompt_tokens, completion_tokens }
						// Ollama: data.usage = { prompt_tokens, completion_tokens }
						// Claude: data.usage = { input_tokens, output_tokens }
						const usage = data.usage || (
							data.usage?.input_tokens ? {
								prompt_tokens: data.usage.input_tokens,
								completion_tokens: data.usage.output_tokens
							} : null
						);

						// Deliver the full answer to a streaming UI in one chunk when the
						// server didn't stream (keeps the live output div populated).
						if ( opts.onToken ) opts.onToken( '', answer );

						// Return object with both text and usage for AIEngine cost tracking
						return { text: answer, usage };

					}

				};

				const interruptFn = () => {}; // No-op for external APIs

				aiEngine.setExternalAPI( selectedModel, streamFn, interruptFn );
				activeAIPath = { kind: 'server', ollama: selectedModel.startsWith( 'ollama:' ) ? { baseUrl: 'http://127.0.0.1:11434', tag: selectedModel.slice( 7 ) } : null };

				aiStatus.textContent = 'ready';
				loadBtn.textContent = '✓ AI';
				unloadBtn.style.display = '';
				aiInput.disabled = false;
				updateAIPlaceholder();
				aiInput.focus();
				localStorage.setItem( 'shell-ai-model', selectedModel );
				appendOutput( 'AI ready — model: ' + selectedModel + '  (external API)', 'info' );

			} else {

				// WebLLM: standard loading. On-device inference needs working WebGPU
				// compute — software-emulated GPUs (llvmpipe / SwiftShader on Linux)
				// expose navigator.gpu but fail to compile compute shaders. Check up
				// front so we can point the user at the cloud models instead of a
				// cryptic "Invalid ShaderModule … compute stage" failure mid-load.
				if ( ! navigator.gpu ) {

					throw new Error( 'WebGPU is not available in this browser, so on-device models can\'t run. ' +
						'Pick a cloud model (gpt-… / claude-… / ollama:…) instead, or enable WebGPU (chrome://gpu).' );

				}

				progressWrap.style.display = 'block';

				await aiEngine.init( selectedModel, ( p ) => {

					const pct = Math.round( ( p.progress || 0 ) * 100 );
					progressBar.style.width = pct + '%';
					aiStatus.textContent = p.text ?? ( pct + '%' );

				} );

				progressBar.style.width = '100%';
				activeAIPath = { kind: 'webllm', ollama: null };
				setTimeout( () => { progressWrap.style.display = 'none'; }, 600 );
				aiStatus.textContent = 'ready';
				loadBtn.textContent = '✓ AI';
				unloadBtn.style.display = '';
				aiInput.disabled = false;
				updateAIPlaceholder();
				aiInput.focus();
				localStorage.setItem( 'shell-ai-model', selectedModel );
				appendOutput( 'AI ready — model: ' + selectedModel +
					'  (context window: ' + ( aiEngine.contextWindow || 'default' ) + ' tokens)', 'info' );

			}

		} catch ( err ) {

			progressWrap.style.display = 'none';
			aiStatus.textContent = 'failed';
			loadBtn.disabled = false;
			modelSelect.disabled = false;

			// A failed compute-shader compile (e.g. "Invalid ShaderModule … compute
			// stage … index_kernel") means WebGPU can't run on this GPU — almost
			// always a software/emulated driver. Steer the user to the cloud models.
			const msg = String( err && err.message || err );
			const isWebGPUFailure = ! isExternal && /shadermodule|compute stage|index_kernel|webgpu|gpu device|createcomputepipeline/i.test( msg );

			if ( isWebGPUFailure ) {

				appendOutput( 'AI load error: on-device model failed to start — this browser/GPU can\'t run WebGPU compute ' +
					'(common with software rendering such as llvmpipe/SwiftShader on Linux). ' +
					'Use a cloud model (gpt-…, claude-…, or ollama:…) instead, or enable a hardware GPU at chrome://gpu.\n\n' +
					'Details: ' + msg, 'error' );

			} else {

				appendOutput( 'AI load error: ' + msg, 'error' );

			}

		}

	} );

	// ── Unload AI ─────────────────────────────────────────────────────────────
	// Release the current model so the user can pick a different one and Load
	// again. Resets the header back to its pre-load state.
	unloadBtn.addEventListener( 'click', async function () {

		if ( aiEngine.loading ) return;

		unloadBtn.disabled = true;
		aiStatus.textContent = 'unloading…';

		try {

			aiEngine.interrupt();
			await aiEngine.unload();

		} catch ( err ) {

			console.debug( 'AI unload error:', err && err.message || err );

		}

		activeAIPath = null;
		unloadBtn.disabled = false;
		unloadBtn.style.display = 'none';
		loadBtn.disabled = false;
		loadBtn.textContent = 'Load AI';
		modelSelect.disabled = false;
		aiInput.disabled = true;
		aiStatus.textContent = '';
		appendOutput( 'AI unloaded — select a model and click "Load AI" to switch.', 'info' );

	} );

	// ── AI input keydown ──────────────────────────────────────────────────────

	aiInput.addEventListener( 'keydown', function ( event ) {

		event.stopPropagation();

		// Escape to interrupt running AI stream
		if ( event.key === 'Escape' ) {

			event.preventDefault();
			if ( ! stopBtn.disabled ) {
				// Stream is running — trigger stop
				stopBtn.click();
			}
			return;

		}

		if ( event.key === 'Enter' ) {

			event.preventDefault();
			const val = aiInput.value.trim();
			if ( val ) {

				aiInput.value = '';
				runAI( val );

			}

		}

	} );

	// ── JS input keydown ──────────────────────────────────────────────────────

	input.addEventListener( 'keydown', function ( event ) {

		event.stopPropagation(); // prevent global shortcut handler from eating Backspace/Delete

		// ── Autocomplete keyboard handling ────────────────────────────────────
		if ( acDropdown.classList.contains( 'visible' ) ) {

			if ( ( event.key === 'Tab' && acItems.length > 0 ) || ( event.key === 'Enter' && ! event.shiftKey && acIndex >= 0 ) ) {

				event.preventDefault();
				acAccept();
				return;

			}

			if ( event.key === 'Escape' ) {

				event.preventDefault();
				acHide();
				return;

			}

			if ( event.key === 'ArrowDown' ) {

				event.preventDefault();
				acIndex = Math.min( acIndex + 1, acItems.length - 1 );
				acRender();
				return;

			}

			if ( event.key === 'ArrowUp' ) {

				event.preventDefault();
				acIndex = Math.max( acIndex - 1, 0 );
				acRender();
				return;

			}

		}

		// Tab without dropdown: ignore (allow default)
		if ( event.key === 'Tab' ) {

			event.preventDefault();
			// Insert a tab character
			const start = input.selectionStart;
			const end = input.selectionEnd;
			input.value = input.value.slice( 0, start ) + '\t' + input.value.slice( end );
			input.selectionStart = input.selectionEnd = start + 1;
			return;

		}

		if ( event.key === 'Escape' ) {

			acHide();
			return;

		}

		if ( event.key === 'Enter' && ! event.shiftKey ) {

			event.preventDefault();
			acHide();
			execute( input.value );
			input.value = '';
			input.style.height = 'auto';
			return;

		}

		if ( event.key === 'ArrowUp' ) {

			if ( input.value.indexOf( '\n' ) === - 1 ) {

				event.preventDefault();
				if ( historyIndex === - 1 ) savedInput = input.value;
				if ( historyIndex < history.length - 1 ) {

					historyIndex ++;
					input.value = history[ historyIndex ];

				}

			}

		}

		if ( event.key === 'ArrowDown' ) {

			if ( input.value.indexOf( '\n' ) === - 1 ) {

				event.preventDefault();
				if ( historyIndex > 0 ) {

					historyIndex --;
					input.value = history[ historyIndex ];

				} else if ( historyIndex === 0 ) {

					historyIndex = - 1;
					input.value = savedInput;

				}

			}

		}

		// Auto-grow textarea height
		setTimeout( function () {

			input.style.height = 'auto';
			input.style.height = Math.min( input.scrollHeight, 120 ) + 'px';

		}, 0 );

	} );

	// ── Toggle signal ─────────────────────────────────────────────────────────
	// Tab visibility is owned by the Sidebar; here we just focus the input when
	// the shell tab is (re)opened.

	signals.toggleShell.add( function () {

		setTimeout( () => input.focus(), 50 );

	} );

	// ── Show JS for selection signal ──────────────────────────────────────────
	// Triggered from View → Show JS for Selection.
	// The Sidebar selects the shell tab; here we print JS for the selected object.

	signals.showJSForSelection.add( function () {

		const obj = editor.selected;

		if ( ! obj ) {

			appendOutput( '// No object selected — generating JS for entire scene:', 'info' );
			const result = sceneToJS( editor );
			appendOutput( result.code, 'result' );
			if ( result.lossy ) appendOutput( '⚠ Lossy fallback used: ' + result.lossyReasons.join( '; ' ), 'error' );
			return;

		}

		appendOutput( `// Generated JS for: "${obj.name || obj.type}"  uuid: ${obj.uuid.slice( 0, 8 )}`, 'info' );
		const result = objectToJS( obj );
		appendOutput( result.code, 'result' );
		if ( result.lossy ) appendOutput( '⚠ Lossy fallback used: ' + result.lossyReasons.join( '; ' ), 'error' );

		output.scrollTop = output.scrollHeight;

	} );

	// ── Welcome hint ──────────────────────────────────────────────────────────
	// Keep startup quiet — the full command list is available via `help`.

	appendOutput( 'JavaScript works right away: type help for the commands. The AI helper is optional and downloads nothing until you click Load AI (' + modelSizeText() + ').', 'info' );

	// Prints the full command reference (invoked by the `help` command).
	function printHelp() {

		helpIndex().forEach( l => appendOutput( l, 'info' ) );
		appendOutput( 'three.js editor shell  —  globals: editor  THREE  scene  camera  renderer  AddObjectCommand  RemoveObjectCommand  SetPositionCommand  SetRotationCommand  SetScaleCommand  SetMaterialColorCommand  SetValueCommand', 'info' );
		appendOutput( 'scene lookup: findObject(name)  findAll(name)  findOfType(type)  findNear(mesh,radius)  summarize()', 'info' );
		appendOutput( 'scene intelligence: findByDescription("right arm of the red person")  describeObject(o)  listCandidates(text)  resolvePartAI(text)', 'info' );
		appendOutput( 'agentic tools: findAPI(text)  whatsVisible()  whatsAt(x,y)  — AI requests run a bounded generate→validate→execute→observe→fix loop', 'info' );
		appendOutput( 'spatial: getSize(obj)  getTopY(obj)  getCenter(obj)  placeOnTop(child,target)', 'info' );
		appendOutput( '3rd-party API: const d = await fetchAPI(url[, {method,headers,body}])  — JSON→object (network/CORS apply)', 'info' );
		appendOutput( 'dev API (--dev mode): External models (Ollama, OpenAI, Claude) appear in model dropdown when available  — select and click "Load AI"', 'info' );
		appendOutput( 'AI Q&A: prefix AI input with ? to ask questions  —  or call askScene("question") in REPL', 'info' );
		appendOutput( 'AI eval: evalAI() runs the standing eval set (paddle game/chess/hoop…) and prints a structure/spatial/semantic table', 'info' );
		appendOutput( 'camera moves: $S("#cam").cameraMove("orbit",{start:38,end:47,amount:60})/.keys()/.keyAt()/.simplify("normal")/.simplifyPreview()  simplifyCameras({preset:"normal"})  — thin every shot camera in one undo step (guides/CAMERA_PATHS.md)', 'info' );
		appendOutput( 'animation: addClip(obj,clip)  addSpinClip(obj,{axis:"y",turns:1,seconds:8,pingPong:true})  — open the Animations tab to play', 'info' );
		appendOutput( 'codegen: showJS()  objectToJS(obj)  sceneToJS()  sceneEqual(a,b)', 'info' );
		appendOutput( 'modeling ops: booleanUnion(a,b)  booleanSubtract(a,b)  booleanIntersect(a,b)  mirrorMesh(m,axis)  arrayDuplicate(m,n,dx,dy,dz)  subdivide(m,iters)', 'info' );
		appendOutput( 'organic geometry: LatheGeometry(pts,segs)  TubeGeometry(curve,…)  ExtrudeGeometry(shape,{})  CatmullRomCurve3(pts)', 'info' );
		appendOutput( 'PBR textures: makeTexture(fn,size)  makeCheckerTex(sz,dark,light,tiles)  makeGridTex(sz,color,divs,bg)  + MeshPhysicalMaterial', 'info' );
		appendOutput( 'edit mode: enterEditMode()  exitEditMode()  extrude(d)  inset(t)  bevel(t)  deleteFaces()  weld(eps)  planarUV(axis)  boxUV()  soften(iters,factor)  sculpt(strength,radius,falloff)  — Tab to toggle', 'info' );
		appendOutput( 'selection criteria (M6): selectTopFaces(count)  selectFacingUp(threshold)  selectBoundaryEdges()  selectFaces(…ids)  selectVertices(…ids)  selectEdges(…ids)  clearSelection()', 'info' );

	}

	return container;

}

export { Shell };
