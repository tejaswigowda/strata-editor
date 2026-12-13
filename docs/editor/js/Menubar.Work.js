import { UIPanel } from './libs/ui.js';
import { commitSceneToRepo, generateCommitMessage, currentGitSource } from './Menubar.Git.js';
import { recoverPrompt, recoverDetails, relativeTime } from './workState.js';

// The "Uncommitted changes" chip in the menubar (with its one-step Commit popover), the
// document-title marker, and the "Recover unsaved changes?" prompt. The state itself
// lives in WorkGuard (editor.work).

const STYLE = `
#work-chip { float: right; position: relative; margin: 7px 10px 0 0; display: none; }
#work-chip.dirty { display: block; }
#work-chip .work-chip-button { display: flex; align-items: center; gap: 6px; padding: 3px 10px; border: 1px solid #e0a030; border-radius: 12px; background: #fff7e6; color: #8a5a00; font: 12px/18px sans-serif; cursor: pointer; }
#work-chip .work-chip-button:hover { background: #ffedc7; }
#work-chip .work-chip-dot { width: 8px; height: 8px; border-radius: 50%; background: #e0a030; }
#work-pop { display: none; position: absolute; top: 28px; right: 0; width: 260px; padding: 10px; background: #fff; border: 1px solid #ccc; border-radius: 6px; box-shadow: 0 4px 14px rgba(0,0,0,.25); font: 12px/1.5 sans-serif; color: #333; text-align: left; z-index: 100000; cursor: auto; }
#work-chip.open #work-pop { display: block; }
#work-pop .work-pop-title { font-weight: bold; margin-bottom: 2px; }
#work-pop .work-pop-sub { color: #777; margin-bottom: 8px; }
#work-pop input { width: 100%; box-sizing: border-box; margin-bottom: 6px; }
#work-pop button { width: 100%; padding: 4px; cursor: pointer; }
#work-pop .work-pop-status { margin-top: 6px; color: #777; word-break: break-word; }
#work-pop .work-pop-status.error { color: #b00020; }
/* Recovery prompt: a small floating circle in the viewport's bottom corner that opens into a card; it never covers the scene until asked. */
#work-prompt { position: fixed; left: 14px; bottom: 60px; z-index: 99999; font: 13px/1.45 'Roboto', Helvetica, Arial, sans-serif; color: #eceef3; }
body.sidebar-left #work-prompt { left: auto; right: 14px; }
body.sidebar-bottom #work-prompt { bottom: calc( var( --sidebar-height, 420px ) + 60px ); }
#work-prompt .work-flair { position: relative; width: 40px; height: 40px; padding: 0; display: flex; align-items: center; justify-content: center; border-radius: 50%; border: 1px solid #5a4a8a; background: #2a2540; color: #d9ccff; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.45); transition: transform .15s, background .15s; }
#work-prompt .work-flair:hover, #work-prompt.open .work-flair { background: #3a3160; transform: scale( 1.06 ); }
#work-prompt .work-flair svg { width: 20px; height: 20px; }
#work-prompt .work-flair::after { content: ''; position: absolute; top: 3px; right: 3px; width: 9px; height: 9px; border-radius: 50%; background: #8b5cf6; box-shadow: 0 0 0 2px #2a2540; animation: work-flair-pulse 2.4s ease-out infinite; }
#work-prompt.open .work-flair::after { animation: none; }
@keyframes work-flair-pulse { 0% { box-shadow: 0 0 0 2px #2a2540, 0 0 0 2px rgba(139,92,246,.7); } 70%, 100% { box-shadow: 0 0 0 2px #2a2540, 0 0 0 9px rgba(139,92,246,0); } }
@media ( prefers-reduced-motion: reduce ) { #work-prompt .work-flair::after { animation: none; } }
#work-prompt .work-card { display: none; position: absolute; bottom: 50px; left: 0; width: 300px; max-width: calc( 100vw - 28px ); box-sizing: border-box; padding: 12px 14px 10px; background: #1f2128; border: 1px solid #3a3d48; border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.45); }
body.sidebar-left #work-prompt .work-card { left: auto; right: 0; }
#work-prompt.open .work-card { display: block; }
#work-prompt .work-title { font-size: 14px; font-weight: 600; margin: 0 0 2px; }
#work-prompt .work-source { color: #a3a8b8; margin-bottom: 8px; word-break: break-word; }
#work-prompt .work-changes-label { color: #a3a8b8; font-size: 12px; margin-bottom: 4px; }
#work-prompt ul { margin: 0 0 10px; padding: 0; list-style: none; max-height: 110px; overflow: auto; }
#work-prompt li { padding: 1px 0 1px 14px; position: relative; }
#work-prompt li::before { content: ''; position: absolute; left: 3px; top: 9px; width: 5px; height: 5px; border-radius: 50%; background: #8b5cf6; }
#work-prompt .work-actions { display: flex; gap: 8px; }
#work-prompt .work-actions button { flex: 1; padding: 6px 10px; font: inherit; font-weight: 500; border-radius: 6px; border: 1px solid #4a4e5c; background: #2c2f3a; color: #eceef3; cursor: pointer; }
#work-prompt .work-actions button:hover { background: #363a47; }
#work-prompt .work-actions .work-primary { background: #8b5cf6; border-color: #8b5cf6; color: #fff; }
#work-prompt .work-actions .work-primary:hover { background: #7c4ae8; }
#work-prompt .work-footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 8px; font-size: 12px; color: #a3a8b8; }
#work-prompt .work-footer button { background: none; border: none; padding: 2px 0; font: inherit; color: #ff8a8a; cursor: pointer; text-decoration: underline; }
#work-prompt .work-footer button.armed { color: #fff; background: #c0392b; padding: 2px 8px; border-radius: 4px; text-decoration: none; }
#work-prompt button:disabled { opacity: .5; cursor: default; }
`;

function MenubarWork( editor ) {

	const guard = editor.work;
	const baseTitle = document.title;

	const style = document.createElement( 'style' );
	style.textContent = STYLE;
	document.head.appendChild( style );

	const container = new UIPanel();
	container.setId( 'work-chip' );

	const button = document.createElement( 'div' );
	button.className = 'work-chip-button';
	button.innerHTML = '<span class="work-chip-dot"></span><span>Uncommitted changes</span>';
	container.dom.appendChild( button );

	const pop = document.createElement( 'div' );
	pop.id = 'work-pop';
	pop.innerHTML = '<div class="work-pop-title">Uncommitted changes</div><div class="work-pop-sub"></div>';
	container.dom.appendChild( pop );

	const sub = pop.querySelector( '.work-pop-sub' );

	const input = document.createElement( 'input' );
	input.type = 'text';
	input.value = 'Update scene';
	pop.appendChild( input );

	const commit = document.createElement( 'button' );
	commit.textContent = 'Commit';
	pop.appendChild( commit );

	const statusLine = document.createElement( 'div' );
	statusLine.className = 'work-pop-status';
	pop.appendChild( statusLine );

	let busy = false;

	function setStatus( text, isError ) {

		statusLine.textContent = text;
		statusLine.classList.toggle( 'error', !! isError );

	}

	function refreshPop( status ) {

		const git = currentGitSource();
		const saved = status.savedAt ? `Autosaved locally ${ relativeTime( status.savedAt ) }.` : 'Not autosaved yet.';

		if ( ! git ) {

			sub.textContent = saved + ' No repository is set.';
			commit.textContent = 'Open Git tab';
			input.style.display = 'none';

		} else if ( ! git.hasToken ) {

			sub.textContent = saved + ` Committing to ${ git.repo } needs a token.`;
			commit.textContent = 'Open Git tab';
			input.style.display = 'none';

		} else {

			sub.textContent = saved + ` Commit to ${ git.repo } (${ git.branch || 'main' }).`;
			commit.textContent = 'Commit';
			input.style.display = '';

		}

	}

	function open() {

		refreshPop( guard.status() );
		setStatus( '', false );
		container.dom.classList.add( 'open' );

		const git = currentGitSource();

		if ( git && git.hasToken && editor.aiEngine && editor.aiEngine.ready && input.value === 'Update scene' ) {

			generateCommitMessage( editor ).then( msg => { if ( msg && input.value === 'Update scene' ) input.value = msg; } ).catch( () => {} );

		}

	}

	button.addEventListener( 'click', function () {

		if ( container.dom.classList.contains( 'open' ) ) container.dom.classList.remove( 'open' );
		else open();

	} );

	document.addEventListener( 'mousedown', function ( event ) {

		if ( ! container.dom.contains( event.target ) ) container.dom.classList.remove( 'open' );

	} );

	commit.addEventListener( 'click', async function () {

		if ( busy ) return;

		const git = currentGitSource();

		if ( ! git || ! git.hasToken ) {

			container.dom.classList.remove( 'open' );
			const tab = document.getElementById( 'git' );
			if ( tab ) tab.click();
			return;

		}

		busy = true;
		commit.disabled = true;

		try {

			await commitSceneToRepo( editor, input.value, { onProgress: ( fraction, message ) => setStatus( message, false ) } );
			input.value = 'Update scene';
			container.dom.classList.remove( 'open' );

		} catch ( err ) {

			setStatus( 'Commit failed: ' + err.message, true );

		} finally {

			busy = false;
			commit.disabled = false;

		}

	} );

	guard.onChange( function ( status ) {

		container.dom.classList.toggle( 'dirty', status.dirty );
		button.title = 'Uncommitted changes — click to commit';
		document.title = status.dirty ? '● ' + baseTitle : baseTitle;
		if ( ! status.dirty ) container.dom.classList.remove( 'open' );

	} );

	guard.onOffer( function ( offer ) { showRecoverPrompt( guard, offer ); } );

	return container;

}

let promptEl = null;

function showRecoverPrompt( guard, { entry, file, changes, more, entries } ) {

	if ( promptEl ) promptEl.remove();

	const details = recoverDetails( { savedAt: entry.savedAt, file, changes, more } );

	const el = document.createElement( 'div' );
	el.id = 'work-prompt';
	el.setAttribute( 'role', 'dialog' );
	el.setAttribute( 'aria-label', recoverPrompt( { savedAt: entry.savedAt, file, changes, more } ) );
	promptEl = el;

	const flair = document.createElement( 'button' );
	flair.type = 'button';
	flair.className = 'work-flair';
	flair.title = 'Unsaved copy found — click to review';
	flair.setAttribute( 'aria-expanded', 'false' );
	flair.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/></svg>';
	el.appendChild( flair );

	const card = document.createElement( 'div' );
	card.className = 'work-card';
	el.appendChild( card );

	function setOpen( open ) {

		el.classList.toggle( 'open', open );
		flair.setAttribute( 'aria-expanded', String( open ) );

	}

	flair.addEventListener( 'click', () => setOpen( ! el.classList.contains( 'open' ) ) );

	function onOutside( event ) {

		if ( el.classList.contains( 'open' ) && ! el.contains( event.target ) ) setOpen( false );

	}

	function text( className, content ) {

		const d = document.createElement( 'div' );
		d.className = className;
		d.textContent = content;
		card.appendChild( d );

	}

	text( 'work-title', details.title );
	text( 'work-source', details.source );

	if ( details.changes.length ) {

		text( 'work-changes-label', 'Compared with the scene open now, the saved copy has:' );

		const list = document.createElement( 'ul' );
		for ( const c of details.changes ) {

			const li = document.createElement( 'li' );
			li.textContent = c;
			list.appendChild( li );

		}

		card.appendChild( list );

	}

	function close() {

		document.removeEventListener( 'keydown', onKey );
		document.removeEventListener( 'pointerdown', onOutside, true );
		if ( promptEl === el ) promptEl = null;
		el.remove();

	}

	function onKey( event ) {

		const t = event.target;
		if ( event.key === 'Escape' && el.classList.contains( 'open' ) && ! ( t && /^(INPUT|TEXTAREA|SELECT)$/.test( t.tagName ) ) ) setOpen( false );

	}

	function run( action ) {

		return async function () {

			card.querySelectorAll( 'button' ).forEach( b => { b.disabled = true; } );
			close();

			try {

				await action( entry );

			} catch ( err ) {

				console.warn( 'WorkGuard: recover/discard failed —', err );

			}

		};

	}

	const actions = document.createElement( 'div' );
	actions.className = 'work-actions';
	card.appendChild( actions );

	function button( parent, label, className, handler, title ) {

		const b = document.createElement( 'button' );
		b.textContent = label;
		if ( className ) b.className = className;
		if ( title ) b.title = title;
		b.addEventListener( 'click', handler );
		parent.appendChild( b );
		return b;

	}

	button( actions, 'Restore', 'work-primary', run( e => guard.recover( e ) ), 'Put the autosaved changes back on screen' );
	button( actions, 'Not now', '', close, 'Hide this until the next time the page loads; the saved copy is kept' );

	// Deleting is the only destructive choice, so it is small, apart, and asks twice.
	const footer = document.createElement( 'div' );
	footer.className = 'work-footer';
	card.appendChild( footer );

	function confirmFirst( label, armedLabel, action ) {

		const b = button( footer, label, '', function () {

			if ( ! b.classList.contains( 'armed' ) ) {

				b.classList.add( 'armed' );
				b.textContent = armedLabel;
				setTimeout( () => { b.classList.remove( 'armed' ); b.textContent = label; }, 4000 );
				return;

			}

			run( action )();

		} );

	}

	confirmFirst( 'Delete this copy', 'Click again to delete', e => guard.discard( e ) );
	if ( more > 0 ) confirmFirst( `Delete all ${ more + 1 } copies`, 'Click again to delete', () => guard.discardAll( entries ) );

	document.addEventListener( 'keydown', onKey );
	document.addEventListener( 'pointerdown', onOutside, true );
	document.body.appendChild( el );

}

export { MenubarWork };
