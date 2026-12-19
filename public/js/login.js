
document.addEventListener("DOMContentLoaded", () => {

const googleLoginContainer = document.getElementById("googleLogin");

const GOOGLE_CLIENT_ID =
  "699823428186-rdns2opb6239vr9ml4hl5131ffjf5h6c.apps.googleusercontent.com";

function initializeGoogleLogin() {
  if (!window.google?.accounts?.id) {
    setTimeout(initializeGoogleLogin, 300);
    return;
  }

  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: handleGoogleLogin
  });

  google.accounts.id.renderButton(googleLoginContainer, {
    type: "standard",
    theme: "filled_black",
    size: "large",
    text: "continue_with",
    shape: "rectangular",
    width: 280,
    locale: "ar"
  });
}

async function handleGoogleLogin(response) {
  try {
    const googleResponse = await fetch("/api/auth/google", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "same-origin",
      body: JSON.stringify({
        credential: response.credential
      })
    });

    const data = await googleResponse.json();

    if (!googleResponse.ok) {
      await showAlert({
        icon: "error",
        title: "تعذر تسجيل الدخول",
        text: data.error || "فشل تسجيل الدخول باستخدام Google",
        confirmButtonText: "حاول مرة أخرى"
      });

      return;
    }

    await showAlert({
      icon: "success",
      title: "أهلًا وسهلًا فيك!",
      text: "تم تسجيل الدخول باستخدام Google بنجاح",
      confirmButtonText: "متابعة"
    });

    window.location.href = "/";

  } catch (error) {
    console.error("Google Login error:", error);

    await showAlert({
      icon: "error",
      title: "خطأ في الاتصال",
      text: "تعذر الاتصال بالسيرفر، يرجى المحاولة مرة أخرى",
      confirmButtonText: "حاول مرة أخرى"
    });
  }
}

if (googleLoginContainer) {
  initializeGoogleLogin();
}
  const loginForm = document.getElementById("loginForm");
  const phoneInput = document.getElementById("phoneInput");
  const passwordInput = document.getElementById("passwordInput");
  const togglePassword = document.getElementById("togglePassword");
  const submitButton = loginForm?.querySelector(".btn-submit");

  // Check required elements
  if (!loginForm || !phoneInput || !passwordInput) {
    console.error("Login form elements not found");
    return;
  }

  // SweetAlert2 configuration
  const showAlert = (options) => {
    return Swal.fire({
      confirmButtonColor: "#b8860b",
      background: "#171717",
      color: "#ffffff",
      ...options
    });
  };

  // Show or hide password
  if (togglePassword) {
    const changePasswordVisibility = () => {
      const isPassword = passwordInput.type === "password";

      passwordInput.type = isPassword ? "text" : "password";

      togglePassword.classList.toggle("fa-eye", !isPassword);
      togglePassword.classList.toggle("fa-eye-slash", isPassword);

      togglePassword.setAttribute(
        "aria-label",
        isPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
      );
    };

    togglePassword.addEventListener("click", changePasswordVisibility);

    togglePassword.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        changePasswordVisibility();
      }
    });
  }

  // Show field error
  function showFieldError(input, message) {
    const errorElement = document.getElementById(
      input.id === "phoneInput" ? "phoneError" : "passwordError"
    );

    input.classList.add("invalid");
    input.classList.remove("valid");

    if (errorElement) {
      errorElement.textContent = message;
    }

    input.setAttribute("aria-invalid", "true");
  }

  // Clear field error
  function clearFieldError(input) {
    const errorElement = document.getElementById(
      input.id === "phoneInput" ? "phoneError" : "passwordError"
    );

    input.classList.remove("invalid");
    input.classList.remove("valid");

    if (errorElement) {
      errorElement.textContent = "";
    }

    input.removeAttribute("aria-invalid");
  }

  function validatePhone() {
    const phone = phoneInput.value.trim();

    if (!phone) {
      showFieldError(phoneInput, "يرجى إدخال رقم الهاتف");
      return false;
    }

  
    const phonePattern = /^05[69]\d{7}$/;

    if (!phonePattern.test(phone)) {
      showFieldError(
        phoneInput,
        "أدخلي رقم هاتف فلسطيني صحيح، مثل 0567000000"
      );
      return false;
    }

    clearFieldError(phoneInput);
    phoneInput.classList.add("valid");

    return true;
  }


  function validatePassword() {
    const password = passwordInput.value;

    if (!password.trim()) {
      showFieldError(passwordInput, "يرجى إدخال كلمة المرور");
      return false;
    }

    if (password.length < 8) {
      showFieldError(
        passwordInput,
        "كلمة المرور يجب أن تتكون من 8 أحرف على الأقل"
      );
      return false;
    }

    clearFieldError(passwordInput);
    passwordInput.classList.add("valid");

    return true;
  }

  // Validate while typing
  phoneInput.addEventListener("input", () => {
    clearFieldError(phoneInput);

    if (phoneInput.value.trim()) {
      validatePhone();
    }
  });

  passwordInput.addEventListener("input", () => {
    clearFieldError(passwordInput);

    if (passwordInput.value) {
      validatePassword();
    }
  });

  
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const isPhoneValid = validatePhone();
    const isPasswordValid = validatePassword();

    if (!isPhoneValid || !isPasswordValid) {
      const firstInvalidInput = loginForm.querySelector(".invalid");
      firstInvalidInput?.focus();
      return;
    }

    try {
      submitButton.disabled = true;

      const originalButtonContent = submitButton.innerHTML;

      submitButton.innerHTML = `
        <i class="fa-solid fa-spinner fa-spin"></i>
        جارٍ تسجيل الدخول...
      `;

      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify({
          phone: phoneInput.value.trim(),
          password: passwordInput.value
        })
      });

      const data = await response.json();

      if (!response.ok) {
        await showAlert({
          icon: "error",
          title: "تعذر تسجيل الدخول",
          text: data.error || "رقم الهاتف أو كلمة المرور غير صحيحة",
          confirmButtonText: "حاول مرة أخرى"
        });

        return;
      }

      await showAlert({
        icon: "success",
        title: "أهلًا وسهلًا فيك!",
        text: "تم تسجيل الدخول بنجاح",
        confirmButtonText: "متابعة"
      });

      window.location.href = "/";

    } catch (error) {
      console.error("Login error:", error);

      await showAlert({
        icon: "error",
        title: "خطأ في الاتصال",
        text: "تعذر الاتصال بالسيرفر، يرجى المحاولة مرة أخرى",
        confirmButtonText: "حاول مرة أخرى"
      });

    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = `
        دخول إلى تجربة الشام
        <i class="fa-solid fa-arrow-left"></i>
      `;
    }
  });
});
