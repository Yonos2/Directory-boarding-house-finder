// [BAG-O] Kini nga file para lang sa admin signup logic.

// [SAKTONG PAG-AYO] Himuong dynamic ang API URL base sa current hostname.
const API_BASE_ROOT = (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') 
    ? `http://${window.location.hostname}:8000`
    : 'http://localhost:8000';
const buildApiUrl = (path = '') => `${API_BASE_ROOT}/${path.replace(/^\//, '')}`;

document.addEventListener("DOMContentLoaded", () => {
  const signupForm = document.getElementById('signupForm');

  // [BAG-O] Helper function para sa alert messages (Green/Red)
  const showMessage = (message, type = 'success') => {
    const alertContainer = document.getElementById('signup-alert-container');
    if (alertContainer) alertContainer.innerHTML = '';

    const alertDiv = document.createElement('div');
    alertDiv.className = `alert alert-${type} alert-notification mb-3 shadow-sm`;
    alertDiv.innerHTML = message;
    
    if (alertContainer) {
      alertContainer.prepend(alertDiv);
    } else {
      signupForm.prepend(alertDiv); 
    }
    
    setTimeout(() => {
      alertDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  if (signupForm) {
    const submitBtn = signupForm.querySelector('button[type="submit"]');
    
    // [BAG-O] Initialize Modals
    const successModal = new bootstrap.Modal(document.getElementById('successModal'));
    const errorModal = new bootstrap.Modal(document.getElementById('errorModal'));
    const errorModalMessage = document.getElementById('errorModalMessage');

    // [GI-USAB] Gigamit ang 'submit' event sa form imbis nga 'click' sa button
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const formData = new FormData(); // [GI-AYO] I-declare ang formData
      const secretKey = document.getElementById('secret_key')?.value.trim();

      if (!secretKey) {
        alert('Admin Secret Key is required to create an admin account.');
        return; // Hunongon ang pag-submit kung walay secret key.
      }

      // Kuhaon ang mga values gikan sa form
      formData.append('action', 'signup');
      formData.append('full_name', document.getElementById('fullname').value.trim());
      formData.append('username', document.getElementById('username').value.trim());
      formData.append('email', document.getElementById('email').value.trim());
      formData.append('password', document.getElementById('password').value.trim());
      formData.append('role', 'admin'); // I-hardcode ang role sa 'admin'
      formData.append('secret_key', secretKey);

      // 1. Loading State
      const originalBtnText = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Creating Admin...`;

      try {
        const apiUrl = buildApiUrl('user');
        const res = await fetch(apiUrl, {
          method: "POST",
          body: formData,
          credentials: 'include'
        });

        const rawResponse = await res.text();
        let result = {};
        try {
          const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
          if (jsonMatch) result = JSON.parse(jsonMatch[0]);
        } catch (e) { console.error("Parse error:", e); }

        const apiStatus = (result && result.status) ? String(result.status).toLowerCase().trim() : '';

        if (res.ok && apiStatus === 'success') {
          // 2. Success State (Green Alert)
          submitBtn.innerHTML = `<i class="bi bi-check-lg"></i> Success!`;
          submitBtn.classList.replace('btn-primary', 'btn-success');

          // Ipakita ang Success Modal
          successModal.show();
          
          document.getElementById('goToLoginBtn').addEventListener('click', () => {
            window.location.href = "admin-login.html";
          });
        } else {
          // 3. Error State (Ipakita ang Error Modal)
          const errMsg = result.message || `Signup failed (Status: ${res.status})`;
          errorModalMessage.textContent = errMsg;
          errorModal.show();
          
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnText;
        }

      } catch (err) {
        console.error(err);
        alert("Network error: " + err.message + "\n\nCheck if the server/API is running and try again.");
      }
    });
  }

  // --- 👁️ Show/Hide Password & Secret Key Logic ---
  const showSecretKeyCheckbox = document.getElementById('showSecretKey');
  const secretKeyInput = document.getElementById('secret_key');
  const togglePasswordBtn = document.getElementById('togglePassword');
  const passwordInput = document.getElementById('password');

  if (showSecretKeyCheckbox && secretKeyInput) {
    showSecretKeyCheckbox.addEventListener('change', function() {
      secretKeyInput.type = this.checked ? 'text' : 'password';
    });
  }

  if (togglePasswordBtn && passwordInput) {
    const eyeIcon = togglePasswordBtn.querySelector('i');
    togglePasswordBtn.addEventListener('click', function() {
      const isPassword = passwordInput.type === 'password';
      passwordInput.type = isPassword ? 'text' : 'password';
      eyeIcon.classList.toggle('bi-eye-slash', !isPassword);
      eyeIcon.classList.toggle('bi-eye', isPassword);
    });
  }
});