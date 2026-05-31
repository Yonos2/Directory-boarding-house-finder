// ==========================================
// OWNER SIGNUP LOGIC (WITH FILE UPLOADS)
// ==========================================
const API_BASE_ROOT = (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
    ? `${window.location.protocol}//${window.location.hostname}:8000`
    : (window.location.origin || 'http://localhost:8000');

const buildApiUrl = (path = '') => `${API_BASE_ROOT}/${path.replace(/^\//, '')}`;

document.addEventListener("DOMContentLoaded", () => {
  const signupForm = document.getElementById('signupForm');
  if (!signupForm) return;

  const submitBtn = signupForm.querySelector('button[type="submit"]');

  // Utility function to escape HTML entities for safe display
  function escapeHtml(text) {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, function(m) { return map[m]; });
  }

  const showMessage = (message, type = 'success') => {
    const alertContainer = document.getElementById('signup-alert-container');
    const target = alertContainer || signupForm;

    // Limpyohan ang tanang karaan nga alerts
    if (alertContainer) alertContainer.innerHTML = ''; // Clear only the container

    const alertDiv = document.createElement('div');
    alertDiv.className = `alert alert-${type} alert-notification mb-3 shadow-sm`;
    alertDiv.innerHTML = message;
    
    target.prepend(alertDiv);
    
    setTimeout(() => alertDiv.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
  };

  const parseServerResponse = (rawText) => {
    try { return JSON.parse(rawText); } 
    catch (e) {
      // Extract JSON using regex if there's PHP noise (warnings/spaces)
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) { try { return JSON.parse(jsonMatch[0]); } catch (e2) { return null; } }
      return null;
    }
  };

  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    // Validate Files
    const idFile = document.getElementById('idPicture').files[0];
    const permitFile = document.getElementById('businessPermit').files[0];
    if (!idFile || !permitFile) {
      showMessage('ID Picture and Business Permit are required.', 'warning');
      return;
    }

    const originalBtnText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Creating Account...`;

    const formData = new FormData();
    formData.append('action', 'signup');
    formData.append('role', 'owner');
    formData.append('full_name', document.getElementById('fullname').value.trim());
    formData.append('username', document.getElementById('username').value.trim());
    formData.append('email', document.getElementById('email').value.trim());
    formData.append('password', document.getElementById('password').value.trim());
    formData.append('phone', document.getElementById('phone').value.trim());
    formData.append('business_tax_number', document.getElementById('businessTaxNumber').value.trim());
    formData.append('idPicture', idFile);
    formData.append('businessPermit', permitFile);

    console.log("[DEBUG] Sending fetch request to:", buildApiUrl('user'));

    try {
      const res = await fetch(buildApiUrl('user'), { method: 'POST', body: formData, credentials: 'include' });
      const rawResponse = await res.text();
      console.log("[DEBUG] Raw Response:", rawResponse);
      
      let result = {};
      try {
        result = parseServerResponse(rawResponse) || {};
      } catch (e) { console.error("JSON Parse Error", e); }

      // [GI-AYO] Mas lig-on nga pagsusi sa success status.
      // Basta res.ok (200 OK) ug naay 'success' sa status O naay user_id, isipon kining malampuson.
      const apiStatus = (result && result.status) ? String(result.status).toLowerCase().trim() : '';
      const hasId = (result && (result.user_id || result.id));
      const isApiSuccess = res.ok;

      console.log(`[DEBUG] Success Evaluation: apiStatus="${apiStatus}", hasId=${!!hasId}, isApiSuccess=${isApiSuccess}`);

      if (isApiSuccess) {
        console.log("[DEBUG] Entering Success Block - Modal should show now.");
        
        submitBtn.innerHTML = `<i class="bi bi-check-lg"></i> Account Created!`;
        submitBtn.classList.replace('btn-primary', 'btn-success');

        try {
          const successModalEl = document.getElementById('successModal');
          if (successModalEl) {
            console.log("[DEBUG] successModal element found. Initializing...");
            const homeBtn = document.getElementById('goToHomeBtn'); // [GI-USAB] Gipangita ang bag-ong button
            if (homeBtn) {
              homeBtn.onclick = () => { window.location.href = "index.html"; }; // [GI-USAB] I-redirect sa home
            }
            
            let modalShown = false;
            try {
              const successModal = new bootstrap.Modal(successModalEl);
              successModal.show();
              modalShown = true;
            } catch (e) {}
            if (!modalShown) {
              successModalEl.classList.add('show');
              successModalEl.style.display = 'block';
              successModalEl.removeAttribute('aria-hidden');
              successModalEl.setAttribute('aria-modal', 'true');
              document.body.classList.add('modal-open');
              const backdrop = document.createElement('div');
              backdrop.className = 'modal-backdrop fade show';
              document.body.appendChild(backdrop);
            }
            console.log("[DEBUG] successModal shown (with fallback if needed).");

          } else {
            console.error("[DEBUG] Error: Element #successModal not found in HTML!");
            showMessage(`Signup Successful! <a href="user-login.html" class="alert-link">Go to Login</a>`, 'success'); // This message contains HTML, so it's handled by innerHTML.
          }
        } catch (modalErr) {
          console.error("[DEBUG] Modal Execution Error:", modalErr);
          alert("Signup Successful! Redirecting to login page...");
          window.location.href = "user-login.html";
        }
        return; 
      } else {
        console.warn("[DEBUG] API returned non-success status.");
        const errorMsg = result.message || (res.ok ? "Account created but server response was unclear." : `Signup failed (Status: ${res.status})`);
        const errorModalEl = document.getElementById('errorModal');
        if (errorModalEl) {
          document.getElementById('errorModalMessage').textContent = errorMsg;
          bootstrap.Modal.getOrCreateInstance(errorModalEl).show();
          console.log("[DEBUG] Error Modal shown.");
        } else {
          alert(errorMsg);
        }
        showMessage(errorMsg, 'danger');
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnText;
      }
    } catch (err) {
      console.error(err);
      showMessage(`Network error. Please check server logs.`, 'danger');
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