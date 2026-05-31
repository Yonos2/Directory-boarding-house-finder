// [BAG-O] Kini nga file para lang gyud sa admin-login.html

// [SAKTONG PAG-AYO] Himuong dynamic ang API URL base sa current hostname.
const API_BASE_ROOT = (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') 
    ? `http://${window.location.hostname}:8000`
    : 'http://localhost:8000';
const buildUrl = (path = '') => `${API_BASE_ROOT}/${path.replace(/^\//, '')}`;

document.addEventListener("DOMContentLoaded", () => {
  const adminForm = document.getElementById('adminLoginForm');

  const displayErrorMessage = (formEl, message) => {
    let errorDiv = formEl.querySelector('.login-error-message');
    if (!errorDiv) {
      errorDiv = document.createElement('div');
      errorDiv.className = 'alert alert-danger mt-3 login-error-message';
      formEl.insertBefore(errorDiv, formEl.firstChild);
    }
    errorDiv.textContent = message;
    errorDiv.style.display = 'block';
  };

  const clearErrorMessages = (formEl) => {
    const errorDiv = formEl.querySelector('.login-error-message');
    if (errorDiv) {
      errorDiv.style.display = 'none';
      errorDiv.textContent = '';
    }
  };

  if (adminForm) {
    adminForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearErrorMessages(adminForm);

      const username = adminForm.querySelector('#username').value.trim();
      const password = adminForm.querySelector('#password').value.trim();

      if (!username || !password) {
        displayErrorMessage(adminForm, 'Username and password are required.');
        return;
      }

      const data = { action: 'login', username, password };
      const API_URL = buildUrl('admin'); // I-POST sa /admin endpoint

      try {
        const res = await fetch(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          credentials: 'include'
        });

        const result = await res.json();

        if (result.status === "Success" && result.user && result.user.role === 'admin') {
          sessionStorage.setItem("currentUser", JSON.stringify(result.user));
          // Saktong redirection para sa admin
          window.location.href = 'admin-dashboard.html';
        } else {
          displayErrorMessage(adminForm, "Login failed: " + (result.message || 'Invalid credentials or not an admin account.'));
        }
      } catch (err) {
        console.error("Admin Login Error:", err);
        displayErrorMessage(adminForm, "Network error: Could not connect to the server.");
      }
    });
  }

  // Logic para sa Show/Hide Password
  const togglePassword = document.getElementById('togglePassword');
  const passwordInput = document.getElementById('password');

  if (togglePassword && passwordInput) {
    togglePassword.addEventListener('click', function() {
      const isPassword = passwordInput.type === 'password';
      passwordInput.type = isPassword ? 'text' : 'password';
      togglePassword.querySelector('i').classList.toggle('bi-eye-slash');
      togglePassword.querySelector('i').classList.toggle('bi-eye');
    });
  }
});