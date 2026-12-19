
document.addEventListener("DOMContentLoaded", () => {
  const registerForm = document.getElementById("registerForm");

  if (!registerForm) return;

  const nameInput = document.getElementById("nameInput");
  const phoneInput = document.getElementById("phoneInput");
  const emailInput = document.getElementById("emailInput");
  const passwordInput = document.getElementById("passwordInput");
  const confirmPasswordInput = document.getElementById("confirmPasswordInput");
  const termsCheck = document.getElementById("termsCheck");
  

  function showAlert(icon, title, text) {
    Swal.fire({
      icon,
      title,
      text,
      confirmButtonText: "حسنًا",
      confirmButtonColor: "#b8860b",
      background: "#171717",
      color: "#ffffff",
    });
  }

  function showError(elementId, message) {
    const errorElement = document.getElementById(elementId);
    if (errorElement) errorElement.textContent = message;
  }

  function clearErrors() {
    [
      "nameError",
      "phoneError",
      "emailError",
      "passwordError",
      "confirmPasswordError",
    ].forEach((id) => showError(id, ""));
  }

  function validateForm() {
    clearErrors();

    let isValid = true;

    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    if (!name) {
      showError("nameError", "يرجى إدخال الاسم");
      isValid = false;
    }

    if (!/^05[69]\d{7}$/.test(phone)) {
      showError("phoneError", "يرجى إدخال رقم هاتف فلسطيني صحيح");
      isValid = false;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError("emailError", "يرجى إدخال بريد إلكتروني صحيح");
      isValid = false;
    }

    if (password.length < 8) {
      showError("passwordError", "كلمة المرور يجب أن تكون 8 أحرف على الأقل");
      isValid = false;
    }

    if (password !== confirmPassword) {
      showError("confirmPasswordError", "كلمتا المرور غير متطابقتين");
      isValid = false;
    }

    if (!termsCheck.checked) {
      showAlert("warning", "تنبيه", "يجب الموافقة على الشروط والأحكام");
      isValid = false;
    }

    return isValid;
  }

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!validateForm()) return;

    const userData = {
      name: nameInput.value.trim(),
      phone: phoneInput.value.trim(),
      email: emailInput.value.trim() || null,
      password: passwordInput.value,
    };

    const submitButton = registerForm.querySelector(".btn-submit");
    submitButton.disabled = true;
    submitButton.textContent = "جاري إنشاء الحساب...";

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify(userData),
      });

      const data = await response.json();

      if (!response.ok) {
        showAlert("error", "تعذر إنشاء الحساب", data.error || "حدث خطأ، حاول مرة أخرى");
        return;
      }

      await Swal.fire({
        icon: "success",
        title: "تم إنشاء الحساب بنجاح",
        text: "يمكنك الآن تسجيل الدخول إلى حسابك",
        confirmButtonText: "تسجيل الدخول",
        confirmButtonColor: "#b8860b",
        background: "#171717",
      });

      window.location.href = "./login";

    } catch (error) {
      console.error("Register error:", error);
      showAlert("error", "خطأ", "تعذر الاتصال بالخادم، حاول مرة أخرى");
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "إنشاء الحساب";
    }
  });



  // Show / Hide Password
function setupPasswordToggle(inputId, toggleId) {
    const passwordInput = document.getElementById(inputId);
    const toggleIcon = document.getElementById(toggleId);

    if (!passwordInput || !toggleIcon) return;

    function togglePassword() {
        const isHidden = passwordInput.type === "password";

        passwordInput.type = isHidden ? "text" : "password";

        toggleIcon.classList.toggle("fa-eye", !isHidden);
        toggleIcon.classList.toggle("fa-eye-slash", isHidden);

        toggleIcon.setAttribute(
            "aria-label",
            isHidden ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
        );
    }

    toggleIcon.addEventListener("click", togglePassword);

    toggleIcon.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            togglePassword();
        }
    });
}

setupPasswordToggle("passwordInput", "togglePassword1");
setupPasswordToggle("confirmPasswordInput", "togglePassword2");
});
