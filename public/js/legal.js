
document.addEventListener('DOMContentLoaded', async () => {
    const loadLayout = async () => {
        try {
            const headerRes = await fetch('../partials/header.html');

            if (!headerRes.ok) {
                throw new Error('Failed to load header');
            }

            document.getElementById('header').innerHTML = await headerRes.text();

            const footerRes = await fetch('../partials/footer.html');

            if (!footerRes.ok) {
                throw new Error('Failed to load footer');
            }

            document.getElementById('footer').innerHTML = await footerRes.text();

            document.dispatchEvent(new Event('layoutLoaded'));
        } catch (error) {
            console.error('Layout Error:', error);
        }
    };

    await loadLayout();

    const revealElements = document.querySelectorAll('.reveal');

    if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                    observer.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.12
        });

        revealElements.forEach(element => observer.observe(element));
    } else {
        revealElements.forEach(element => element.classList.add('visible'));
    }

    const backToTop = document.getElementById('backToTop');

    window.addEventListener('scroll', () => {
        backToTop.classList.toggle('show', window.scrollY > 400);
    });

    backToTop.addEventListener('click', () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });
});
