// ==========================================
// TENANT SIGNUP LOGIC
// ==========================================
const API_BASE_ROOT = (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
    ? `${window.location.protocol}//${window.location.hostname}:8000`
    : (window.location.origin || 'http://localhost:8000');

const buildApiUrl = (path = '') => `${API_BASE_ROOT}/${path.replace(/^\//, '')}`;

document.addEventListener("DOMContentLoaded", () => {
  const signupForm = document.getElementById('signupForm');
  if (!signupForm) return;

  const submitBtn = signupForm.querySelector('button[type="submit"]');

  const showMessage = (message, type = 'success') => {
    const alertContainer = document.getElementById('signup-alert-container') || signupForm;
    const existingAlerts = signupForm.querySelectorAll('.alert-notification');
    existingAlerts.forEach(alert => alert.remove());

    const alertDiv = document.createElement('div');
    alertDiv.className = `alert alert-${type} alert-notification mb-3 shadow-sm`;
    alertDiv.innerHTML = message;
    
    (alertContainer === signupForm) ? signupForm.prepend(alertDiv) : alertContainer.innerHTML = '', alertContainer.prepend(alertDiv);
    
    setTimeout(() => alertDiv.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  const parseServerResponse = (rawText) => {
    try { return JSON.parse(rawText); } 
    catch (e) {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) { try { return JSON.parse(jsonMatch[0]); } catch (e2) { return null; } }
      return null;
    }
  };

  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const originalBtnText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Signing Up...`;

    const formData = new FormData();
    formData.append('action', 'signup');
    formData.append('role', 'tenant');
    formData.append('full_name', document.getElementById('fullname').value.trim());
    formData.append('username', document.getElementById('username').value.trim());
    formData.append('email', document.getElementById('email').value.trim());
    formData.append('password', document.getElementById('password').value.trim());
    formData.append('phone', document.getElementById('phone').value.trim());

    try {
      const res = await fetch(buildApiUrl('user'), { method: "POST", body: formData, credentials: 'include' });
      const rawResponse = await res.text();
      const result = parseServerResponse(rawResponse) || {};
      if (res.ok) {
        submitBtn.innerHTML = `<i class="bi bi-check-lg"></i> Success!`;
        submitBtn.classList.replace('btn-primary', 'btn-success');

        const modalEl = document.getElementById('successModal');
        if (modalEl) {
          const loginBtn = document.getElementById('goToLoginBtn');
          if (loginBtn) {
            loginBtn.onclick = () => { window.location.href = "user-login.html"; };
          }
          let modalShown = false;
          try {
            const successModal = new bootstrap.Modal(modalEl);
            successModal.show();
            modalShown = true;
          } catch (e) {}
          if (!modalShown) {
            modalEl.classList.add('show');
            modalEl.style.display = 'block';
            modalEl.removeAttribute('aria-hidden');
            modalEl.setAttribute('aria-modal', 'true');
            document.body.classList.add('modal-open');
            const backdrop = document.createElement('div');
            backdrop.className = 'modal-backdrop fade show';
            document.body.appendChild(backdrop);
          }
        } else {
          showMessage('Signup Successful! <a href="user-login.html" class="alert-link">Go to Login</a>', 'success');
        }
      } else {
        const errorMsg = result.message || `Signup failed (Status: ${res.status})`;
        const errorModalEl = document.getElementById('errorModal');
        if (errorModalEl) {
          document.getElementById('errorModalMessage').textContent = errorMsg;
          new bootstrap.Modal(errorModalEl).show();
        } else {
          alert(errorMsg);
        }
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnText;
      }
    } catch (err) {
      console.error(err);
      showMessage(`Network error. Please check your connection.`, 'danger');
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnText;
    }
  });

  // Password Toggle
  const togglePassword = document.getElementById('togglePassword');
  const passwordInput = document.getElementById('password');
  if (togglePassword && passwordInput) {
    togglePassword.addEventListener('click', () => {
      const isPassword = passwordInput.type === 'password';
      passwordInput.type = isPassword ? 'text' : 'password';
      togglePassword.querySelector('i').classList.toggle('bi-eye', isPassword);
      togglePassword.querySelector('i').classList.toggle('bi-eye-slash', !isPassword);
    });
  }
});
