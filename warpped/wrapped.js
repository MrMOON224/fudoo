/* =========================================================
   fudoo.wrapped — swipeable story deck
   Tinder mechanics (stack, drag, stamps, flick, rewind)
   × Spotify Wrapped colour cards. 24 story cards + finale.
   Reuses i18n.js (data-my / data-my-*) and its fudoo:langchange event.
   ========================================================= */
(function () {
    'use strict';

    var deck = document.getElementById('w-deck');
    if (!deck) return;

    var root = document.documentElement;
    var cards = Array.prototype.slice.call(deck.querySelectorAll('.w-card'));
    if (!cards.length) return;

    var TOTAL = cards.length;
    var STORY_COUNT = TOTAL - 1;           // last card is the terminal finale
    var finaleEl = cards[TOTAL - 1];

    var progressEl = document.querySelector('[data-progress]');
    var liveEl = document.querySelector('[data-live]');
    var hintEl = document.querySelector('.w-hint');
    var controlsEl = document.querySelector('[data-controls]') || document.querySelector('.w-controls');
    var btnRewind = controlsEl ? controlsEl.querySelector('[data-rewind]') : null;

    var FLY_MS = 320;
    var REWIND_MS = 460;
    var DRAG_START = 7;                    // px before an axis is chosen
    var INTERACTIVE = 'a, button, video, input, textarea, select, label, [data-no-drag], [contenteditable]';

    /* ---------- State ---------- */

    var cursor = 0;                        // index of the top card
    var decisions = [];                    // 'like' | 'nope' | null for story cards
    for (var d = 0; d < STORY_COUNT; d++) decisions.push(null);

    var animating = false;                 // true while a card flies away or re-enters
    var drag = null;                       // active pointer gesture
    var suppressClickUntil = 0;            // ignore the click that ends a drag
    var segEls = [];

    /* ---------- Helpers ---------- */

    function now() {
        return (window.performance && performance.now) ? performance.now() : Date.now();
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function currentLang() {
        return root.lang === 'my' ? 'my' : 'en';
    }

    function prefersReduced() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function likeStampOf(card) {
        return card.querySelector('.w-stamp--like');
    }

    function nopeStampOf(card) {
        return card.querySelector('.w-stamp--nope');
    }

    function resetStamps(card) {
        var like = likeStampOf(card);
        var nope = nopeStampOf(card);
        if (like) { like.style.opacity = ''; like.style.transform = ''; }
        if (nope) { nope.style.opacity = ''; nope.style.transform = ''; }
    }

    function thresholdFor(width) {
        return Math.min(width * 0.3, 120);
    }

    /* ---------- Progress ---------- */

    function buildProgress() {
        if (!progressEl) return;
        progressEl.innerHTML = '';
        segEls = [];
        for (var i = 0; i < TOTAL; i++) {
            var seg = document.createElement('span');
            seg.className = 'w-progress-seg';
            seg.setAttribute('aria-hidden', 'true');
            progressEl.appendChild(seg);
            segEls.push(seg);
        }
        progressEl.setAttribute('aria-valuemin', '1');
        progressEl.setAttribute('aria-valuemax', String(TOTAL));
    }

    function renderProgress() {
        if (!progressEl) return;
        for (var i = 0; i < segEls.length; i++) {
            var seg = segEls[i];
            var past = i < cursor;
            seg.classList.toggle('is-past', past);
            seg.classList.toggle('is-current', i === cursor);
            seg.classList.toggle('is-liked', past && decisions[i] === 'like');
            seg.classList.toggle('is-noped', past && decisions[i] === 'nope');
        }
        var n = cursor + 1;
        progressEl.setAttribute('aria-valuenow', String(n));
        progressEl.setAttribute('aria-valuemax', String(TOTAL));
        progressEl.setAttribute('aria-valuetext', currentLang() === 'my'
            ? 'ကတ် ' + n + ' / ' + TOTAL
            : 'Card ' + n + ' of ' + TOTAL);
    }

    /* ---------- Ambient wash ---------- */

    function applyChrome(card) {
        if (!card) return;
        var cs = getComputedStyle(card);
        if (cs.backgroundColor) root.style.setProperty('--wash', cs.backgroundColor);
        if (cs.color) root.style.setProperty('--w-top-fg', cs.color);
    }

    function renderWash() {
        applyChrome(cards[cursor]);
    }

    /* ---------- Finale recap ---------- */

    function renderRecap() {
        if (!finaleEl) return;
        var chips = finaleEl.querySelector('[data-recap-chips]');
        var countEl = finaleEl.querySelector('[data-recap-count]');
        var recap = finaleEl.querySelector('.w-recap');
        if (!chips || !recap) return;

        var lang = currentLang();
        chips.innerHTML = '';
        var count = 0;

        for (var i = 0; i < STORY_COUNT; i++) {
            if (decisions[i] !== 'like') continue;
            count++;
            var card = cards[i];
            var chip = document.createElement('span');
            chip.className = 'w-liked-chip';
            var cs = getComputedStyle(card);
            chip.style.setProperty('--chip-bg', cs.backgroundColor);
            chip.style.setProperty('--chip-fg', cs.color);
            chip.textContent = lang === 'my'
                ? (card.getAttribute('data-like-tag-my') || card.getAttribute('data-like-tag') || '')
                : (card.getAttribute('data-like-tag') || '');
            chips.appendChild(chip);
        }

        if (countEl) countEl.textContent = String(count);
        recap.classList.toggle('is-empty', count === 0);
        chips.scrollTop = 0;
    }

    /* ---------- Stack ---------- */

    function renderStack() {
        for (var i = 0; i < TOTAL; i++) {
            var card = cards[i];
            var isTop = i === cursor;
            card.classList.toggle('is-top', isTop);
            card.classList.toggle('is-next', i === cursor + 1);
            card.classList.toggle('is-next2', i === cursor + 2);
            card.classList.toggle('is-gone', i < cursor);
            card.classList.remove('is-flying', 'no-anim');
            card.style.transform = '';
            card.style.opacity = '';
            resetStamps(card);

            if (isTop) {
                card.removeAttribute('inert');
                card.setAttribute('aria-hidden', 'false');
            } else {
                card.setAttribute('inert', '');
                card.setAttribute('aria-hidden', 'true');
            }
        }
        var top = cards[cursor];
        if (top) top.classList.toggle('is-finale', cursor >= STORY_COUNT);
    }

    /* ---------- Controls + live region ---------- */

    function syncControls() {
        var isFinale = cursor >= STORY_COUNT;
        if (btnRewind) btnRewind.disabled = animating || cursor === 0;
        if (hintEl) {
            hintEl.classList.toggle('is-finale', isFinale);
            hintEl.classList.toggle('is-cover', cursor === 0);
        }
    }

    function liveText() {
        var lang = currentLang();
        var n = cursor + 1;
        var top = cards[cursor];
        var isFinale = cursor >= STORY_COUNT;
        var name = top
            ? (lang === 'my'
                ? (top.getAttribute('data-card-name-my') || top.getAttribute('data-card-name') || '')
                : (top.getAttribute('data-card-name') || ''))
            : '';

        if (lang === 'my') {
            return isFinale
                ? 'ကတ် ' + n + ' / ' + TOTAL + ' — ' + name + '။ သင့် Wrapped အနှစ်ချုပ်ကို ကြည့်ပါ။'
                : 'ကတ် ' + n + ' / ' + TOTAL + ' — ' + name + '။ ညာဘက်သို့ ဆွပ်လျှင် နှစ်သက်၊ ဘယ်ဘက်သို့ ဆွပ်လျှင် ကျော်သည်။';
        }
        return isFinale
            ? 'Card ' + n + ' of ' + TOTAL + ': ' + name + '. Your Wrapped recap.'
            : 'Card ' + n + ' of ' + TOTAL + ': ' + name + '. Swipe right to like, left to pass.';
    }

    function updateLive(announce) {
        if (!liveEl) return;
        if (announce) liveEl.textContent = liveText();
    }

    function focusGuard() {
        var active = document.activeElement;
        if (!active || active === document.body) return;
        var top = cards[cursor];
        if (!top) return;
        if (active === deck) return;
        if (deck.contains(active) && !top.contains(active)) {
            try { deck.focus({ preventScroll: true }); } catch (err) { deck.focus(); }
        }
    }

    function render(options) {
        var announce = !options || options.announce !== false;
        renderStack();
        renderProgress();
        renderWash();
        renderRecap();
        syncControls();
        updateLive(announce);
        focusGuard();
    }

    /* ---------- Pointer drag ---------- */

    function removeDragListeners() {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
    }

    function onPointerDown(e) {
        if (animating || drag) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (cursor >= STORY_COUNT) return;                     // finale is not draggable
        if (openPanel()) return;                               // watching a film — don't drag
        var target = e.target;
        if (!target || !target.closest) return;
        var card = target.closest('.w-card');
        if (!card || card !== cards[cursor]) return;
        if (target.closest(INTERACTIVE)) return;

        drag = {
            card: card,
            id: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            dx: 0,
            dy: 0,
            axis: null,
            active: false,
            moved: false,
            samples: [{ x: e.clientX, t: now() }],
            like: likeStampOf(card),
            nope: nopeStampOf(card),
            next: cards[cursor + 1] || null,
            next2: cards[cursor + 2] || null,
            deckW: deck.clientWidth || 320,
            rotW: Math.min(deck.clientWidth || 320, 520)
        };

        window.addEventListener('pointermove', onPointerMove, { passive: false });
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerCancel);
    }

    function applyDragVisual(d) {
        var rot = clamp((d.dx / d.rotW) * 16, -14, 14);
        d.card.style.transform = 'translate3d(' + d.dx + 'px, ' + (d.dy * 0.25) + 'px, 0) rotate(' + rot + 'deg)';

        var threshold = thresholdFor(d.deckW);
        var p = clamp(d.dx / (threshold * 0.8), -1, 1);
        var likeP = Math.max(0, p);
        var nopeP = Math.max(0, -p);

        if (d.like) {
            d.like.style.opacity = String(likeP);
            d.like.style.transform = 'rotate(-12deg) scale(' + (0.85 + 0.25 * likeP) + ')';
        }
        if (d.nope) {
            d.nope.style.opacity = String(nopeP);
            d.nope.style.transform = 'rotate(12deg) scale(' + (0.85 + 0.25 * nopeP) + ')';
        }

        // The next cards rise from a stacked scale to full screen as the top card leaves.
        var prog = clamp(Math.abs(d.dx) / threshold, 0, 1);
        if (d.next) {
            d.next.style.transform = 'scale(' + (0.955 + 0.045 * prog) + ')';
        }
        if (d.next2) {
            d.next2.style.transform = 'scale(' + (0.912 + 0.043 * prog) + ')';
        }
    }

    function recentVelocity(samples, tNow) {
        if (!samples || samples.length < 2) return 0;
        var last = samples[samples.length - 1];
        // A finger that stopped moving before release is not a flick.
        if (tNow - last.t > 70) return 0;
        var windowStart = Math.max(tNow - 120, samples[0].t);
        if (last.t - windowStart < 12) return 0;
        var ref = samples[0];
        for (var i = 0; i < samples.length; i++) {
            if (samples[i].t >= windowStart) {
                ref = samples[i];
                break;
            }
        }
        var dt = last.t - ref.t;
        if (dt <= 0) return 0;
        return (last.x - ref.x) / dt;
    }

    function onPointerMove(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var x = e.clientX;
        var y = e.clientY;
        var t = now();
        drag.samples.push({ x: x, t: t });
        while (drag.samples.length > 2 && t - drag.samples[0].t > 140) drag.samples.shift();

        var dx = x - drag.startX;
        var dy = y - drag.startY;

        if (!drag.axis) {
            if (Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) return;
            if (Math.abs(dx) > Math.abs(dy) * 1.08) {
                drag.axis = 'x';
            } else {
                // Vertical gesture: let the page scroll.
                drag = null;
                removeDragListeners();
                return;
            }
        }
        if (!drag || drag.axis !== 'x') return;

        if (e.cancelable) e.preventDefault();
        if (!drag.active) {
            drag.active = true;
            deck.classList.add('is-dragging');
        }
        drag.dx = dx;
        drag.dy = dy;
        if (Math.abs(dx) > 4) drag.moved = true;
        applyDragVisual(drag);
    }

    function springBack() {
        deck.classList.remove('is-dragging');
        var top = cards[cursor];
        if (top) {
            top.style.transform = '';
            top.style.opacity = '';
            resetStamps(top);
        }
        var n = cards[cursor + 1];
        var n2 = cards[cursor + 2];
        if (n) n.style.transform = '';
        if (n2) n2.style.transform = '';
    }

    function onPointerUp(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var d = drag;
        drag = null;
        removeDragListeners();
        if (!d.active) return;

        var threshold = thresholdFor(d.deckW);
        var vx = recentVelocity(d.samples, now());
        if (d.moved) suppressClickUntil = now() + 420;

        var flick = Math.abs(vx) > 0.55 && Math.abs(d.dx) > 24 && (vx > 0 ? 1 : -1) === (d.dx > 0 ? 1 : -1);
        if (Math.abs(d.dx) >= threshold || flick) {
            launch(d.dx > 0 ? 1 : -1);
        } else {
            springBack();
        }
    }

    function onPointerCancel(e) {
        if (!drag || e.pointerId !== drag.id) return;
        var d = drag;
        drag = null;
        removeDragListeners();
        if (d.active) springBack();
    }

    /* ---------- Launch (like / nope) ---------- */

    function launch(dir) {
        if (animating) return;
        if (cursor >= STORY_COUNT) return;
        var top = cards[cursor];
        if (!top) return;

        if (drag) {
            drag = null;
            removeDragListeners();
        }
        stopAllFilms();
        suppressClickUntil = now() + 420;

        var decision = dir > 0 ? 'like' : 'nope';

        // The overlay chrome takes the next card's colour as the top card leaves.
        applyChrome(cards[cursor + 1] || top);

        // Let the cards underneath rise while the top card leaves.
        deck.classList.remove('is-dragging');
        var under1 = cards[cursor + 1];
        var under2 = cards[cursor + 2];
        if (under1) under1.style.transform = '';
        if (under2) under2.style.transform = '';

        if (prefersReduced()) {
            top.style.transform = '';
            top.style.opacity = '';
            resetStamps(top);
            commit(decision);
            return;
        }

        animating = true;
        syncControls();

        top.classList.add('is-flying');
        var stamp = dir > 0 ? likeStampOf(top) : nopeStampOf(top);
        var other = dir > 0 ? nopeStampOf(top) : likeStampOf(top);
        if (other) other.style.opacity = '0';
        if (stamp) {
            stamp.style.opacity = '1';
            stamp.style.transform = 'rotate(' + (dir > 0 ? -12 : 12) + 'deg) scale(1.06)';
        }

        var rect = top.getBoundingClientRect();
        var from = getComputedStyle(top).transform;
        var offX = dir * (window.innerWidth * 0.75 + rect.width);
        var anim;
        try {
            anim = top.animate([
                { transform: from === 'none' ? 'translate3d(0, 0, 0) rotate(0deg)' : from },
                { transform: 'translate3d(' + offX + 'px, ' + (dir * -16) + 'px, 0) rotate(' + (dir * 22) + 'deg)' }
            ], {
                duration: FLY_MS,
                easing: 'cubic-bezier(0.3, 0, 0.7, 0.35)',
                fill: 'forwards'
            });
        } catch (err) {
            anim = null;
        }

        if (!anim || !anim.finished) {
            commit(decision);
            return;
        }

        var finished = false;
        var finish = function () {
            if (finished) return;
            finished = true;
            try { anim.cancel(); } catch (err) { /* already gone */ }
            commit(decision);
        };
        anim.onfinish = finish;
        anim.oncancel = function () {
            if (!finished) {
                finished = true;
                commit(decision);
            }
        };
        setTimeout(finish, FLY_MS + 220);   // safety net if the animation is interrupted
    }

    function commit(decision) {
        var i = cursor;
        if (i < STORY_COUNT) decisions[i] = decision;
        cursor = Math.min(i + 1, TOTAL - 1);
        animating = false;
        render({ announce: true });
    }

    /* ---------- Rewind ---------- */

    function enterFrom(card, side) {
        var offX = side * (window.innerWidth * 0.75 + card.offsetWidth);
        card.classList.add('no-anim');
        card.style.transform = 'translate3d(' + offX + 'px, 0, 0) rotate(' + (side * 16) + 'deg)';
        void card.offsetWidth;             // commit the off-screen start position
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                card.classList.remove('no-anim');
                card.style.transform = '';
            });
        });
    }

    function rewind() {
        if (animating || cursor === 0) return;
        if (drag) {
            drag = null;
            removeDragListeners();
            deck.classList.remove('is-dragging');
        }
        stopAllFilms();
        suppressClickUntil = now() + 420;

        var prevIndex = cursor - 1;
        var prevDecision = decisions[prevIndex];
        decisions[prevIndex] = null;
        cursor = prevIndex;

        if (prefersReduced()) {
            animating = false;
            render({ announce: true });
            return;
        }

        animating = true;
        render({ announce: true });        // renders the returning card as the new top

        var card = cards[cursor];
        var side = prevDecision === 'nope' ? -1 : 1; // comes back from the side it left through
        if (card) enterFrom(card, side);

        setTimeout(function () {
            animating = false;
            syncControls();
        }, REWIND_MS);
    }

    /* ---------- Restart ---------- */

    function restart() {
        if (animating) return;
        if (drag) {
            drag = null;
            removeDragListeners();
        }
        stopAllFilms();
        suppressClickUntil = now() + 420;

        for (var i = 0; i < decisions.length; i++) decisions[i] = null;
        cursor = 0;

        if (prefersReduced()) {
            animating = false;
            render({ announce: true });
            try { deck.focus({ preventScroll: true }); } catch (err) { deck.focus(); }
            return;
        }

        animating = true;
        render({ announce: true });
        var card = cards[0];
        if (card) enterFrom(card, -1);
        try { deck.focus({ preventScroll: true }); } catch (err) { deck.focus(); }
        setTimeout(function () {
            animating = false;
            syncControls();
        }, REWIND_MS);
    }

    /* ---------- Films ---------- */

    function openPanel() {
        return deck.querySelector('.w-card.is-top .w-film-panel.is-open');
    }

    function openFilm(panel, trigger) {
        if (!panel) return;
        stopAllFilms(panel);
        var video = panel.querySelector('video');
        if (!video) return;

        if (!video.getAttribute('src')) {
            var src = video.getAttribute('data-src');
            if (src) {
                if (video.getAttribute('data-poster')) video.setAttribute('poster', video.getAttribute('data-poster'));
                video.setAttribute('src', src);
                try { video.load(); } catch (err) { /* ignore */ }
            }
        }

        panel.classList.add('is-open');
        var promise = video.play();
        if (promise && typeof promise.catch === 'function') promise.catch(function () { /* autoplay may need a tap */ });
        try { video.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
        if (trigger) trigger.setAttribute('aria-expanded', 'true');
    }

    function closeFilm(panel, restoreFocus) {
        if (!panel) return;
        var video = panel.querySelector('video');
        if (video) {
            try { video.pause(); } catch (err) { /* ignore */ }
            try { video.currentTime = 0; } catch (err) { /* ignore */ }
        }
        panel.classList.remove('is-open');
        var play = panel.querySelector('[data-play]');
        if (play) play.removeAttribute('aria-expanded');
        if (restoreFocus && play) {
            try { play.focus({ preventScroll: true }); } catch (err) { play.focus(); }
        }
    }

    function stopAllFilms(except) {
        var open = deck.querySelectorAll('.w-film-panel.is-open');
        for (var i = 0; i < open.length; i++) {
            if (open[i] !== except) closeFilm(open[i], false);
        }
    }

    deck.addEventListener('click', function (e) {
        var target = e.target;
        if (!target || !target.closest) return;

        if (target.closest('[data-restart]')) {
            e.preventDefault();
            restart();
            return;
        }

        var playBtn = target.closest('[data-play]');
        if (playBtn) {
            e.preventDefault();
            openFilm(playBtn.closest('.w-film-panel'), playBtn);
            return;
        }

        var closeBtn = target.closest('[data-close]');
        if (closeBtn) {
            e.preventDefault();
            closeFilm(closeBtn.closest('.w-film-panel'), true);
            return;
        }

        var panel = target.closest('.w-film-panel');
        if (panel && !panel.classList.contains('is-open') && !target.closest('video')) {
            if (now() < suppressClickUntil) return;
            openFilm(panel, panel.querySelector('[data-play]'));
        }
    });

    deck.addEventListener('dragstart', function (e) {
        e.preventDefault();
    });

    deck.addEventListener('pointerdown', onPointerDown);

    /* ---------- Buttons + keyboard ---------- */

    if (btnRewind) btnRewind.addEventListener('click', function () { rewind(); });

    document.addEventListener('keydown', function (e) {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;

        if (e.key === 'Escape') {
            var open = openPanel();
            if (open) {
                e.preventDefault();
                closeFilm(open, true);
            }
            return;
        }

        var t = e.target;
        if (t && t.closest && t.closest('a, button, input, textarea, select, video, [contenteditable], [role="textbox"]')) return;
        if (openPanel()) return;

        if (e.key === 'ArrowRight') {
            e.preventDefault();
            launch(1);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (cursor >= STORY_COUNT) rewind();
            else launch(-1);
        } else if (e.key === 'z' || e.key === 'Z') {
            e.preventDefault();
            rewind();
        }
    });

    /* ---------- Language ---------- */

    document.addEventListener('fudoo:langchange', function () {
        renderProgress();
        renderRecap();
        if (liveEl) liveEl.textContent = liveText();
    });

    /* ---------- Init ---------- */

    buildProgress();
    render({ announce: false });
})();
