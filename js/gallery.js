/* =========================================================
   fudoo.xyz — gallery film player
   Opens each .film card in a native <dialog> with a <video>.
   Kicker, title and description are copied from the card, so
   the player follows the current English / Burmese language.
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
    const dialog = document.getElementById('film-dialog');
    const video = document.getElementById('film-dialog-video');
    const kickerEl = document.getElementById('film-dialog-kicker');
    const titleEl = document.getElementById('film-dialog-title');
    const descEl = document.getElementById('film-dialog-desc');

    if (!dialog || !video || !kickerEl || !titleEl || !descEl) return;
    if (typeof dialog.showModal !== 'function') return;

    const root = document.documentElement;
    const cards = Array.from(document.querySelectorAll('.film[data-film-src]'));
    let activeCard = null;

    const copyText = (card) => {
        const kicker = card.querySelector('.film-kicker');
        const title = card.querySelector('.film-title');
        const desc = card.querySelector('.film-desc');

        kickerEl.textContent = kicker ? kicker.textContent.trim() : '';
        titleEl.textContent = title ? title.textContent.trim() : '';
        descEl.textContent = desc ? desc.textContent.trim() : '';
    };

    const openFilm = (card) => {
        activeCard = card;
        copyText(card);
        dialog.dataset.orientation = card.dataset.filmOrientation || 'landscape';

        video.pause();
        video.setAttribute('poster', card.dataset.filmPoster || '');
        video.setAttribute('src', card.dataset.filmSrc);
        video.load();

        root.classList.add('is-film-open');
        dialog.showModal();

        const playback = video.play();
        if (playback && typeof playback.catch === 'function') {
            playback.catch(() => {
                /* autoplay refused — the native controls still work */
            });
        }
    };

    cards.forEach((card) => {
        card.querySelectorAll('[data-film-open]').forEach((button) => {
            button.addEventListener('click', () => openFilm(card));
        });
    });

    dialog.querySelectorAll('[data-film-close]').forEach((button) => {
        button.addEventListener('click', () => dialog.close());
    });

    // Click on the backdrop (outside the dialog panel) closes the player.
    dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
    });

    // Esc fires "cancel" then "close"; "close" covers every exit path.
    dialog.addEventListener('close', () => {
        video.pause();
        video.removeAttribute('src');
        video.removeAttribute('poster');
        video.load();
        root.classList.remove('is-film-open');
        activeCard = null;
    });

    // Keep an open player in the same language when the toggle is pressed.
    document.addEventListener('fudoo:langchange', () => {
        if (activeCard && dialog.open) copyText(activeCard);
    });
});
