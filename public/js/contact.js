
document.addEventListener('DOMContentLoaded', () => {
    const contactForm = document.getElementById('contactForm');

    if (!contactForm) return;

    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!contactForm.checkValidity()) {
            contactForm.reportValidity();
            return;
        }

        const submitButton = contactForm.querySelector('.submit-btn');

        const formData = {
            fullName: document.getElementById('fullName').value.trim(),
            email: document.getElementById('email').value.trim(),
            phone: document.getElementById('phone').value.trim(),
            subject: document.getElementById('subject').value,
            message: document.getElementById('message').value.trim()
        };

        try {
            submitButton.disabled = true;
            submitButton.innerHTML = 'جاري الإرسال... <i class="fa-solid fa-spinner fa-spin"></i>';

            const response = await fetch('/api/contact', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || 'تعذر إرسال الرسالة.');
            }

            await Swal.fire({
                icon: 'success',
                title: 'تم إرسال رسالتك!',
                text: result.message,
                confirmButtonText: 'حسناً',
                confirmButtonColor: '#c9a44c',
                background: '#141518',
                color: '#ffffff'
            });

            contactForm.reset();

        } catch (error) {
            await Swal.fire({
                icon: 'error',
                title: 'عذراً!',
                text: error.message || 'حدث خطأ أثناء إرسال الرسالة.',
                confirmButtonText: 'حسناً',
                confirmButtonColor: '#c9a44c',
                background: '#141518',
                color: '#ffffff'
            });

        } finally {
            submitButton.disabled = false;
            submitButton.innerHTML = 'إرسال الرسالة <i class="fa-solid fa-paper-plane"></i>';
        }
    });
});
