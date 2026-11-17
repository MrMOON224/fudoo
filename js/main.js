document.addEventListener('DOMContentLoaded', () => {
    // ---------------------------------------------------------
    // Mobile navigation
    // ---------------------------------------------------------
    const menuToggle = document.querySelector('.menu-toggle');
    const navLinks = document.querySelector('.nav-links');

    if (menuToggle && navLinks) {
        const setMenu = (open) => {
            navLinks.classList.toggle('is-open', open);
            menuToggle.setAttribute('aria-expanded', String(open));
            menuToggle.textContent = open ? 'Close' : 'Menu';
        };

        menuToggle.addEventListener('click', () => {
            setMenu(!navLinks.classList.contains('is-open'));
        });

        navLinks.querySelectorAll('a').forEach((link) => {
            link.addEventListener('click', () => setMenu(false));
        });

        document.addEventListener('click', (event) => {
            if (!navLinks.classList.contains('is-open')) return;
            if (navLinks.contains(event.target) || menuToggle.contains(event.target)) return;
            setMenu(false);
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && navLinks.classList.contains('is-open')) {
                setMenu(false);
                menuToggle.focus();
            }
        });

        const desktopQuery = window.matchMedia('(min-width: 761px)');
        desktopQuery.addEventListener('change', (event) => {
            if (event.matches) setMenu(false);
        });
    }

});
