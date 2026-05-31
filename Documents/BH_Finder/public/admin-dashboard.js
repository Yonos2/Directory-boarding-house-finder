// [GI-BALIK] Ibalik ang buildUrl function para sa saktong API requests.
// [SAKTONG PAG-AYO] Himuong dynamic ang API URL base sa current hostname.
const API_BASE_ROOT = (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') 
    ? `http://${window.location.hostname}:8000`
    : 'http://localhost:8000';
const buildUrl = (path = '') => {
  return `${API_BASE_ROOT}/${path.replace(/^\//, '')}`;
};
document.addEventListener('DOMContentLoaded', async () => {
  // --- [BAG-O NGA SOLUSYON] Pagsulbad sa Back-Forward Cache Issue ---
  // Kini ang mosiguro nga kung ang user mo-klik sa "Back" button human sa logout,
  // ang page mo-reload imbis nga magpakita og karaan (cached) nga data.
  window.addEventListener('pageshow', (event) => {
    // Ang `event.persisted` mahimong `true` kung ang page gikuha gikan sa bfcache.
    if (event.persisted) {
      console.log('[Cache] Page was loaded from back-forward cache. Forcing reload.');
      window.location.reload();
    }
  });

  /**
   * 🧠 [BAG-O] Function para i-verify ang session sa admin sa server.
   * Kini ang mosulbad sa problema sa pag-load sa data ug mo-secure sa page.
   */
  async function verifyAdminSession(retryCount = 0) {
    try {
      // [GI-AYO] Gidugang ang headers para dili i-cache sa browser ang response.
      // 🔧 FIXED: Use correct endpoint for admin session check
      const response = await fetch(buildUrl('admin/session'), {
        method: 'GET',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        },
        credentials: 'include', // Importante para mapadala ang session cookie
      });
      const result = await response.json();

      if (result.status === 'Success' && result.isLoggedIn && result.user && result.user.role === 'admin') {
        return result.user; // Ibalik ang user data kung valid admin
      } else {
        // [BAG-O] Kung mapakyas sa unang higayon, sulayan pag-usab kausa (retry) human sa 500ms.
        // Kini mosulbad sa "race condition" diin ang session wala pa hingpit ma-save sa server.
        if (retryCount < 3) { // 3 retries is usually enough with the new controller logic
          console.warn(`Session check failed (Attempt ${retryCount + 1}). Retrying in 500ms...`);
          await new Promise(resolve => setTimeout(resolve, 500));
          return verifyAdminSession(retryCount + 1);
        }

        // Kung dili admin o walay session, i-redirect
        sessionStorage.removeItem('currentUser');
        throw new Error(result.message || 'Invalid session for admin.');
      }
    } catch (error) {
      console.error('Admin session verification failed:', error);
      // [GI-AYO] Imbes nga mo-redirect dayon (nga murag "ni-close"), mangutana una sa user.
      // Kini makatabang aron makita ang error message sa console ug dili "mo-close" dayon.
      if (confirm('Session Check Failed (Admin):\n' + error.message + '\n\nPossible Reason: Cookies might be blocked or session expired.\n\nClick OK to return to login, or CANCEL to stay on this page for inspection.')) {
        window.location.replace('admin-login.html');
      }
      return null; // Dili na mopadayon
    }
  }

  // --- 🔑 [GI-AYO] Authentication Check ---
  const user = await verifyAdminSession();
  if (!user) return; // Hunongon ang script kung mapakyas ang verification

  const imageViewerModalEl = document.getElementById('imageViewerModal');
  const imageViewerModal = new bootstrap.Modal(imageViewerModalEl);
  const fullImageView = document.getElementById('fullImageView');
  // [BAG-O] Rejection Modal
  const rejectionModalEl = document.getElementById('rejectionModal');
  const rejectionModal = new bootstrap.Modal(rejectionModalEl);
  const confirmRejectBtn = document.getElementById('confirmRejectBtn');

  // [BAG-O] Logic para sa Terms & Regulations Modal
  const termsModalAdminEl = document.getElementById('termsModal-admin');
  const termsModalAdmin = new bootstrap.Modal(termsModalAdminEl);
  const termsModalBodyAdmin = document.getElementById('termsModalBody-admin');
  let currentBhTermsAdmin = ''; // Variable para i-store ang terms

  const viewTermsBtnAdmin = document.getElementById('viewTermsBtn-admin');
  if (viewTermsBtnAdmin) {
    viewTermsBtnAdmin.addEventListener('click', () => {
      if (termsModalBodyAdmin) {
        termsModalBodyAdmin.textContent = currentBhTermsAdmin || 'No terms and regulations provided.';
      }
      termsModalAdmin.show();
    });
  }

  document.getElementById('adminName').textContent = user.full_name || user.username || 'Admin';
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try { 
      await fetch(buildUrl('user?action=logout'), {
        method: 'DELETE',
        credentials: 'include'
      });
    } catch (error) {
      console.error('Logout error:', error);
    }
    sessionStorage.removeItem('currentUser'); // Tangtangon ang user data
    window.location.href = 'index.html'; //I-redirect sa homepage
  });

  // --- Elements ---
  const bhList = document.getElementById('bh-management-list');
  const userList = document.getElementById('user-management-list'); // 🟢 Bag-o
  const ownerApprovalList = document.getElementById('owner-approval-list'); // [BAG-O]
  const loadingSpinner = document.getElementById('loadingSpinner');
  const userLoadingSpinner = document.getElementById('userLoadingSpinner'); // 🟢 Bag-o
  const ownerApprovalSpinner = document.getElementById('ownerApprovalSpinner'); // [BAG-O]
  const pendingOwnerCountBadge = document.getElementById('pendingOwnerCount'); // [BAG-O]

  // --- Functions ---

  /**
   * [BAG-O] I-render ang usa ka owner approval item sa lista
   * @param {object} owner - Ang data sa owner nga naghulat og approval
   */
  const renderOwnerApprovalItem = (owner) => {
    const idPictureUrl = owner.id_picture_path ? buildUrl(owner.id_picture_path) : '#';
    const businessPermitUrl = owner.business_permit_path ? buildUrl(owner.business_permit_path) : '#';

    return `
      <li class="list-group-item" id="owner-approval-${owner.id}">
        <div class="d-flex justify-content-between align-items-center flex-wrap">
          <div class="me-3 mb-2 mb-md-0">
            <h6 class="mb-0">${owner.full_name} <small class="text-muted">(@${owner.username})</small></h6>
            <small class="text-muted d-block">Business Tax Number: <strong>${owner.business_tax_number || 'N/A'}</strong></small>
            <small class="text-muted">${owner.email}</small>
            <div class="mt-2">
              <a href="${idPictureUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-secondary ${!owner.id_picture_path ? 'disabled' : ''}"><i class="bi bi-person-vcard"></i> View ID</a>
              <a href="${businessPermitUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-outline-secondary ${!owner.business_permit_path ? 'disabled' : ''}"><i class="bi bi-file-earmark-text"></i> View Permit</a>
            </div>
          </div>
          <div class="btn-group">
            <button class="btn btn-sm btn-success approve-owner-btn" data-id="${owner.id}"><i class="bi bi-check-lg"></i> Approve</button>
            <button class="btn btn-sm btn-danger reject-owner-btn" data-id="${owner.id}"><i class="bi bi-x-lg"></i> Reject</button>
          </div>
        </div>
      </li>
    `;
  };

  /**
   * [BAG-O] I-load ang tanang owners nga naghulat og approval
   */
  const loadPendingOwners = async () => {
    if (!ownerApprovalList) return; // Safety check
    ownerApprovalSpinner.classList.remove('d-none');
    ownerApprovalList.innerHTML = '<li class="list-group-item text-center text-muted">Loading...</li>';
    pendingOwnerCountBadge.classList.add('d-none');

    try {
      const res = await fetch(buildUrl('admin/owners?status=pending'), { credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      
      const owners = await res.json();

      if (!owners || owners.length === 0) {
        ownerApprovalList.innerHTML = '<li class="list-group-item text-center text-muted">No pending owner approvals.</li>';
        pendingOwnerCountBadge.textContent = '0';
        pendingOwnerCountBadge.classList.remove('d-none', 'bg-danger');
        pendingOwnerCountBadge.classList.add('bg-success');
        return;
      }

      ownerApprovalList.innerHTML = owners.map(renderOwnerApprovalItem).join('');
      pendingOwnerCountBadge.textContent = owners.length;
      pendingOwnerCountBadge.classList.remove('d-none', 'bg-success');
      pendingOwnerCountBadge.classList.add('bg-danger');

    } catch (err) {
      console.error('Failed to load pending owners:', err);
      ownerApprovalList.innerHTML = `<li class="list-group-item text-center text-danger">Failed to load data. Error: ${err.message}</li>`;
    } finally {
      ownerApprovalSpinner.classList.add('d-none');
    }
  };


  /**
   * I-render ang usa ka boarding house item sa lista
   * @param {object} house - Ang data sa boarding house
   */
  const renderBhItem = (house) => {
    const statusBadge = {
      pending: '<span class="badge bg-warning text-dark">Pending</span>',
      approved: '<span class="badge bg-success">Approved</span>',
      rejected: '<span class="badge bg-danger">Rejected</span>',
    };

    const pendingButtons = `
      <button class="btn btn-sm btn-success approve-btn" data-id="${house.id}" title="Approve"><i class="bi bi-check-lg"></i></button>
      <button class="btn btn-sm btn-danger reject-btn" data-id="${house.id}" title="Reject"><i class="bi bi-x-lg"></i></button>
    `;

    return `
      <li class="list-group-item d-flex flex-column flex-sm-row justify-content-between align-items-start align-items-sm-center bh-list-item status-${house.status}" id="bh-item-${house.id}" data-house-data='${JSON.stringify(house)}'>
        <div class="mb-2 mb-sm-0">
          <h6 class="mb-0">${house.name}</h6>
          <small class="text-muted">${house.address} | Owner: ${house.owner_name}</small>
        </div>
        <div class="d-flex align-items-center flex-shrink-0">
          <div class="me-3">${statusBadge[house.status] || ''}</div>
          <div class="btn-group" role="group">
            <button class="btn btn-sm btn-outline-primary view-details-btn" data-id="${house.id}" title="View Details"><i class="bi bi-eye-fill"></i></button>
            ${house.status === 'pending' ? pendingButtons : ''}
          </div>
        </div>
      </li>
    `;
  };

  /**
   * I-load ang tanang boarding houses para sa admin
   */
  const loadAllBoardingHouses = async () => {
    loadingSpinner.classList.remove('d-none');
    bhList.innerHTML = '<li class="list-group-item text-center text-muted">Loading...</li>';

    try {
      // 🔧 FIXED: Use correct endpoint for admin boarding house list
      const res = await fetch(buildUrl('admin/boardinghouses'), {
        credentials: 'include'
      });
      
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      
      const houses = await res.json();

      if (!houses || houses.length === 0) {
        bhList.innerHTML = '<li class="list-group-item text-center text-muted">No boarding houses found.</li>';
        return;
      }

      bhList.innerHTML = houses.map(renderBhItem).join('');
    } catch (err) {
      console.error('Failed to load boarding houses:', err);
      bhList.innerHTML = '<li class="list-group-item text-center text-danger">Failed to load data.</li>';
    } finally {
      loadingSpinner.classList.add('d-none');
    }
  };

  /**
   * 🟢 [BAG-O] I-render ang usa ka user item sa lista
   * @param {object} user - Ang data sa user
   */
  const renderUserItem = (user) => {
    const roleBadge = {
      owner: '<span class="badge bg-info text-dark">Owner</span>',
      tenant: '<span class="badge bg-secondary">Tenant</span>',
      user: '<span class="badge bg-secondary">User</span>',
      admin: '<span class="badge bg-primary">Admin</span>',
    };

    // [BAG-O] Idugang ang "New" badge kung ang user.is_new kay true.
    const newBadge = user.is_new ? '<span class="badge bg-success ms-2 new-user-badge">New</span>' : '';

    // I-apil ang View button ug ayaw pagbutang og delete button para sa kaugalingong admin account
    const actionButtons = `
      <div class="btn-group" role="group">
        <button class="btn btn-sm btn-outline-primary view-user-btn" title="View Details"><i class="bi bi-eye-fill"></i></button>
        ${user.role !== 'admin' ? `<button class="btn btn-sm btn-outline-danger delete-user-btn" data-id="${user.id}" data-username="${user.username}" title="Delete User"><i class="bi bi-trash-fill"></i></button>` : ''}
      </div>
    `;

    return `
      <li class="list-group-item d-flex flex-column flex-sm-row justify-content-between align-items-start align-items-sm-center" data-user-data='${JSON.stringify(user)}'>
        <div class="mb-2 mb-sm-0">
          <div class="d-flex align-items-center">
            <h6 class="mb-0">${user.full_name || 'N/A'} <small class="text-muted">(@${user.username})</small></h6>
            ${newBadge}
          </div>
          <small class="text-muted">${user.email || 'No email'}</small>
        </div>
        <div class="d-flex align-items-center flex-shrink-0">
          <div class="me-3">${roleBadge[user.role] || ''}</div>
          ${actionButtons}
        </div>
      </li>
    `;
  };

  /**
   *  [BAG-O] I-load ang tanang users para sa admin
   */
  const loadAllUsers = async () => {
    userLoadingSpinner.classList.remove('d-none');
    userList.innerHTML = '<li class="list-group-item text-center text-muted">Loading users...</li>';
    try {
      //  [GI-AYO] I-change ang endpoint para motawag sa saktong controller
      const res = await fetch(buildUrl('admin/users'), {
        // [BAG-O] Idugang ang credentials para ma-authorize sa server
        credentials: 'include',
      });
      
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      
      const users = await res.json();
      
      if (!users || users.length === 0) {
        userList.innerHTML = '<li class="list-group-item text-center text-muted">No users found.</li>';
        return;
      }
      
      userList.innerHTML = users.map(renderUserItem).join('');
    } catch (err) {
      console.error('Failed to load users:', err);
      userList.innerHTML = '<li class="list-group-item text-center text-danger">Failed to load user data.</li>';
    } finally {
      userLoadingSpinner.classList.add('d-none');
    }
  };

  /**
   * 🟢 [BAG-O] Ipakita ang user details sa usa ka modal
   * @param {object} user - Ang data sa user
   */
  const showUserDetailsModal = (user) => {
    // Susiha kung naa nay modal, kung naa, tangtanga daan
    const existingModal = document.getElementById('userDetailModal');
    if (existingModal) {
      existingModal.remove();
    }

    const modalHTML = `
      <div class="modal fade" id="userDetailModal" tabindex="-1" aria-labelledby="userDetailModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header bg-primary text-white">
              <h5 class="modal-title" id="userDetailModalLabel">
                <i class="bi bi-person-circle me-2"></i> User Details
              </h5>
              <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body">
              <p><strong><i class="bi bi-person-badge-fill text-primary"></i> Full Name:</strong> ${user.full_name || 'N/A'}</p>
              <p><strong><i class="bi bi-at text-primary"></i> Username:</strong> ${user.username || 'N/A'}</p>
              <p><strong><i class="bi bi-envelope-fill text-primary"></i> Email:</strong> ${user.email || 'N/A'}</p>
              <p><strong><i class="bi bi-telephone-fill text-primary"></i> Phone:</strong> ${user.phone || 'Not provided'}</p>
              <p><strong><i class="bi bi-person-vcard text-primary"></i> Business Tax Number:</strong> ${user.business_tax_number || 'N/A'}</p>
              <p><strong><i class="bi bi-person-lines-fill text-primary"></i> Role:</strong> <span class="text-capitalize">${user.role || 'N/A'}</span></p>
              <p><strong><i class="bi bi-calendar-check-fill text-primary"></i> Joined:</strong> ${user.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}</p>
              <!-- [BAG-O] Ipakita ang mga link sa ID ug Business Permit kung owner -->
              ${user.role === 'owner' ? `
                <hr>
                <h6><i class="bi bi-files text-primary"></i> Owner Documents</h6>
                <p>
                  ${user.id_picture_path ? `<a href="${buildUrl(user.id_picture_path)}" target="_blank" rel="noopener noreferrer">View ID</a>` : 'No ID uploaded'}
                  <br>
                  ${user.business_permit_path ? `<a href="${buildUrl(user.business_permit_path)}" target="_blank" rel="noopener noreferrer">View Business Permit</a>` : 'No Business Permit uploaded'}
                </p>
              ` : ''}
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Close</button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHTML);

    const modalEl = document.getElementById('userDetailModal');
    const modal = new bootstrap.Modal(modalEl);
    modal.show();

    modalEl.addEventListener('hidden.bs.modal', () => modalEl.remove());
  };

  /**
   * [BAG-O] Ipakita ang boarding house details sa usa ka modal (Admin View)
   * @param {object} houseData - Ang kumpletong data sa boarding house
   */
  const showBhDetailsModal = (houseData) => {
    const detailsModalEl = document.getElementById('bhDetailsModal-admin');
    const detailsModal = bootstrap.Modal.getInstance(detailsModalEl) || new bootstrap.Modal(detailsModalEl);

    // --- I-populate ang Basic Info ---
    document.getElementById('bhDetailsModalLabel-admin').textContent = houseData.name || 'Boarding House Details';
    document.getElementById('modalBhAddressDetails-admin').textContent = houseData.address || 'N/A';
    document.getElementById('modalBhPhoneDetails-admin').textContent = houseData.owner_phone || houseData.phone_number || 'N/A';
    document.getElementById('modalBhRoomsDetails-admin').textContent = houseData.available_rooms || 'N/A';
    document.getElementById('modalBhBedsDetails-admin').textContent = houseData.beds_per_room || 'N/A';
    
    let genderTextAdmin = houseData.gender_allowed || 'N/A';
    if (genderTextAdmin.toLowerCase() === 'both') {
      genderTextAdmin = 'Male, Female & Member of LGBTQ+';
    }
    document.getElementById('modalBhGenderDetails-admin').textContent = genderTextAdmin;
    
    document.getElementById('modalBhPriceDetails-admin').textContent = `₱${Number(houseData.price_per_month || 0).toLocaleString()} (${houseData.pricing_type || 'Per Room'})`;
    
    const fbLinkAdmin = document.getElementById('modalBhFacebookDetails-admin');
    if (houseData.facebook_link) {
      fbLinkAdmin.innerHTML = `<p><i class="bi bi-facebook text-primary"></i> <strong>Facebook:</strong> <a href="${houseData.facebook_link}" target="_blank" rel="noopener noreferrer">View Profile</a></p>`;
      fbLinkAdmin.classList.remove('d-none');
    } else {
      fbLinkAdmin.classList.add('d-none');
    }

    // --- I-populate ang Amenities ---
    const amenitiesEl = document.getElementById('modalBhAmenitiesDetails-admin');
    if (amenitiesEl) {
        let amenitiesText = 'No amenities listed.';
        const amenitiesData = houseData.amenities;

        if (amenitiesData && amenitiesData !== 'null') {
            try {
                // Sulayan og parse isip JSON. Kung array, i-join. Kung dili, gamita as is.
                const parsedAmenities = JSON.parse(amenitiesData);
                amenitiesText = Array.isArray(parsedAmenities) ? parsedAmenities.join(', ') : String(parsedAmenities);
            } catch (e) {
                // Kung mapakyas ang pag-parse (dili valid JSON), i-assume nga plain text lang kini.
                amenitiesText = amenitiesData;
            }
        }
        amenitiesEl.textContent = amenitiesText;
    }

    // --- I-populate ang Owner Documents ---
    const ownerDocsContainer = document.getElementById('modalOwnerDocuments-admin');
    const idPath = houseData.id_picture_path ? buildUrl(houseData.id_picture_path) : null;
    const permitPath = houseData.business_permit_path ? buildUrl(houseData.business_permit_path) : null;
    let docsHtml = '<p class="text-muted small">No documents available.</p>';
    if (idPath || permitPath) {
      docsHtml = '';
      if (idPath) {
        docsHtml += `<a href="${idPath}" target="_blank" class="btn btn-sm btn-outline-secondary me-2"><i class="bi bi-person-vcard"></i> View ID</a>`;
      }
      if (permitPath) {
        docsHtml += `<a href="${permitPath}" target="_blank" class="btn btn-sm btn-outline-secondary"><i class="bi bi-file-earmark-text"></i> View Permit</a>`;
      }
    }
    ownerDocsContainer.innerHTML = docsHtml;

    // --- I-set up ang Carousel para sa mga hulagway ---
    const carouselContainer = document.getElementById('carousel-container-details-admin');
    let carouselHTML = '<p class="text-muted small text-center">No images available.</p>';
    if (Array.isArray(houseData.image_urls) && houseData.image_urls.length > 0) {
      const carouselId = `carousel-admin-${houseData.id}`;
      const indicators = houseData.image_urls.map((_, index) => `<button type="button" data-bs-target="#${carouselId}" data-bs-slide-to="${index}" class="${index === 0 ? 'active' : ''}"></button>`).join('');
      const items = houseData.image_urls.map((url, index) => `
        <div class="carousel-item ${index === 0 ? 'active' : ''}">
          <img src="${url}" class="d-block w-100 rounded" alt="Image ${index + 1}" style="height: 300px; object-fit: cover;">
        </div>`).join('');
      carouselHTML = `
        <div id="${carouselId}" class="carousel slide" data-bs-ride="carousel">
          <div class="carousel-indicators">${indicators}</div>
          <div class="carousel-inner">${items}</div>
          <button class="carousel-control-prev" type="button" data-bs-target="#${carouselId}" data-bs-slide="prev"><span class="carousel-control-prev-icon"></span></button>
          <button class="carousel-control-next" type="button" data-bs-target="#${carouselId}" data-bs-slide="next"><span class="carousel-control-next-icon"></span></button>
        </div>`;
    }
    carouselContainer.innerHTML = carouselHTML;

    // --- I-handle ang Terms and Regulations ---
    currentBhTermsAdmin = houseData.terms_and_regulations || 'No terms and regulations provided.';
    const termsEl = document.getElementById('modalBhTermsDetails-admin');
    if (termsEl) {
      termsEl.textContent = currentBhTermsAdmin;
    }

    // --- I-handle ang mga butones (Approve/Reject) ---
    const approveBtn = document.getElementById('modalApproveBtn-admin');
    const rejectBtn = document.getElementById('modalRejectBtn-admin');
    document.getElementById('modalBhId-admin').value = houseData.id;

    if (houseData.status === 'pending') {
      approveBtn.style.display = 'inline-block';
      rejectBtn.style.display = 'inline-block';
    } else {
      approveBtn.style.display = 'none';
      rejectBtn.style.display = 'none';
    }

    // --- I-initialize ang Mapa ---
    initializeDetailMap(houseData);

    detailsModal.show();
  };

  /**
   * [BAG-O] I-initialize ang mapa sa details modal.
   * @param {object} houseData - Ang data sa boarding house.
   */
  let detailMapInstance = null; // Variable para i-store ang instance sa mapa
  const initializeDetailMap = (houseData) => {
    const mapContainer = document.getElementById('detailMapAdmin');
    const mapMessage = document.getElementById('map-message-details-admin');

    // [GI-AYO] Safety check para masiguro nga anaa ang mga elements sa mapa
    if (!mapContainer || !mapMessage) {
      console.error('Map container (#detailMapAdmin) or message element (#map-message-details-admin) not found in the DOM.');
      return; // Hunongon ang function kung naay kulang
    }

    // Limpyohan daan ang mapa ug message
    if (detailMapInstance) {
      detailMapInstance.remove();
      detailMapInstance = null;
    }
    mapContainer.innerHTML = '';
    mapMessage.textContent = '';

    if (houseData.latitude && houseData.longitude) {
      mapContainer.style.display = 'block';
      mapContainer.style.height = '300px';
      mapMessage.textContent = 'Loading map...';
      
      // Gamay nga delay para ma-render sa sakto ang modal sa dili pa i-load ang mapa
      setTimeout(() => {
        try {
          detailMapInstance = L.map(mapContainer).setView([houseData.latitude, houseData.longitude], 16);
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          }).addTo(detailMapInstance);
          L.marker([houseData.latitude, houseData.longitude]).addTo(detailMapInstance);
          mapMessage.textContent = ''; // Hawanan ang loading message
        } catch (e) {
          console.error("Map initialization error:", e);
          mapMessage.textContent = 'Error loading map.';
          mapContainer.style.display = 'none';
        }
      }, 400); // 400ms delay
    } else {
      mapContainer.style.display = 'none';
      mapMessage.textContent = 'No location data provided.';
    }
  };

  /**
   * I-update ang status sa boarding house
   * @param {number} id - Ang ID sa boarding house
   * @param {string} status - Ang bag-ong status ('approved' or 'rejected')
   * @param {string|null} reason - Ang rason sa pag-reject (optional)
   * @param {HTMLElement} btnClicked - Ang button nga gi-click (para sa spinner)
   */
  const updateStatus = async (id, status, reason = null, btnClicked) => {
    // Add spinner to the clicked button
    const originalBtnHtml = btnClicked.innerHTML;
    btnClicked.disabled = true;
    btnClicked.innerHTML = `<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>`;

    try {
      const payload = { id, status, action: 'update_status', rejection_reason: reason };
      const res = await fetch(buildUrl('boardinghouse'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }

      const result = await res.json();
      if (result.status === 'Success') {
        alert(`Boarding house ${status}.`);
        loadAllBoardingHouses(); // Refresh the list
      } else {
        throw new Error(result.message || 'Failed to update status.');
      }
    } catch (err) {
      console.error('Update status error:', err);
      alert(`Error: ${err.message}`);
    } finally {
      // Remove spinner and re-enable button
      btnClicked.innerHTML = originalBtnHtml;
      btnClicked.disabled = false;
    }
  };

  // --- 👂 Event Listeners ---

  if (ownerApprovalList) {
    ownerApprovalList.addEventListener('click', async (e) => {
      const button = e.target.closest('button');
      if (!button) return;

      const ownerId = button.dataset.id;
      const action = button.classList.contains('approve-owner-btn') ? 'approve' : 'reject';

      if (confirm(`Are you sure you want to ${action} this owner (ID: ${ownerId})?`)) {
        
        const btnOriginalHtml = button.innerHTML;
        button.disabled = true;
        button.innerHTML = `<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>`;

        try {
          const url = buildUrl(`admin/owners/${ownerId}/status`); // SAKTONG URL
          const res = await fetch(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ status: action === 'approve' ? 'approved' : 'rejected' }), // Ang ID naa na sa URL, dili na kinahanglan sa body
          });

          const result = await res.json();
          if (result.status === 'Success') {
            alert(`Owner has been ${action}d.`);
            loadPendingOwners(); // I-refresh ang lista
          } else {
            throw new Error(result.message || `Failed to ${action} owner.`);
          }
        } catch (err) {
          console.error(`Error ${action}ing owner:`, err);
          alert(`Error: ${err.message}`);
          button.disabled = false;
          button.innerHTML = btnOriginalHtml;
        }
      }
    });
  }


  bhList.addEventListener('click', async (e) => {
    const button = e.target.closest('button');
    if (!button) return;

    const id = button.dataset.id;
    
    // [GI-AYO] Ipasa ang button element isip `btnClicked` sa `updateStatus`
    if (button.classList.contains('approve-btn')) {
      if (confirm(`Are you sure you want to approve this boarding house (ID: ${id})?`)) {
        await updateStatus(id, 'approved', null, button); // Ibutang ang `null` para sa `reason`
      }
    } else if (button.classList.contains('reject-btn') && !button.closest('.modal')) { // [GI-AYO] Sigurohon nga ang reject button sa lista ra ang mo-trigger ani
      document.getElementById('rejectionBhId').value = id;
      document.getElementById('rejectionReason').value = ''; // Limpyohan ang textarea
      rejectionModal.show();

    } else if (button.classList.contains('view-details-btn')) {
      const listItem = button.closest('.bh-list-item');
      const houseData = JSON.parse(listItem.dataset.houseData);

      // [GI-AYO] I-refactor ang logic para gamiton ang bag-ong function
      const detailsModalEl = document.getElementById('bhDetailsModal-admin');
      const detailsModal = bootstrap.Modal.getInstance(detailsModalEl) || new bootstrap.Modal(detailsModalEl);

      // I-reset ang modal ug ipakita ang loading state
      detailsModalEl.querySelector('.modal-title').textContent = 'Loading Details...';
      detailsModalEl.querySelector('#carousel-container-details-admin').innerHTML = '<div class="text-center p-5"><div class="spinner-border text-primary" role="status"></div></div>';
      detailsModal.show();

      try {
        // I-fetch ang kumpletong detalye kay ang naa sa list item kay summary ra
        const res = await fetch(buildUrl(`boardinghouse?id=${houseData.id}&view=admin`), { credentials: 'include' });
        if (!res.ok) throw new Error(`Server responded with status ${res.status}`);

        const fullHouseData = await res.json();
        if (fullHouseData && fullHouseData.id) {
          showBhDetailsModal(fullHouseData);
        } else {
          alert('Could not load boarding house details. ' + (fullHouseData.message || ''));
          detailsModal.hide();
        }
      } catch (err) {
        console.error('Failed to fetch details:', err);
        alert('Network error while fetching details.');
        detailsModal.hide();
      }
    }
  });


  //  [BAG-O] Event listener para sa User Management
  userList.addEventListener('click', async (e) => {
    const userItem = e.target.closest('.list-group-item');
    if (!userItem) return;

    const userData = JSON.parse(userItem.dataset.userData);

    // View User Details
    if (e.target.closest('.view-user-btn')) {
      showUserDetailsModal(userData);

      // [BAG-O] Kung ang user kay "new", tawagon ang API para i-update ang status
      // ug tangtangon ang "New" badge sa UI.
      if (userData.is_new) {
        try {
          const payload = { user_id: userData.id, action: 'mark_user_viewed' };
          const res = await fetch(buildUrl('admin'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(payload),
          });
          const result = await res.json();
          if (result.status === 'Success') {
            // Kung malampuson, tangtangon ang badge sa UI nga dili na mag-reload.
            const newBadgeEl = userItem.querySelector('.new-user-badge');
            if (newBadgeEl) newBadgeEl.remove();
          }
        } catch (err) {
          console.error('Failed to mark user as viewed:', err);
        }
      }
    }
    // Delete User
    else if (e.target.closest('.delete-user-btn')) {
      const { id, username } = userData;
      if (confirm(`Are you sure you want to DELETE the user "${username}" (ID: ${id})? This action cannot be undone.`)) {
        try {
          // [GI-AYO] I-point sa AdminController para sa user deletion
          const res = await fetch(buildUrl(`user?id=${id}`), { 
            method: 'DELETE',
            credentials: 'include'
          });
          
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}: ${res.statusText}`);
          }
          
          const result = await res.json();
          if (result.status === 'Success') {
            alert('User deleted successfully.');
            loadAllUsers(); // I-refresh ang user list human sa pag-delete
          } else {
            throw new Error(result.message || 'Failed to delete user.');
          }
        } catch (err) {
          console.error('Delete user error:', err);
          alert(`Error: ${err.message}`);
        }
      }
    }
  });

  // [BAG-O] Event listener para sa "Confirm Rejection" button sa modal
  confirmRejectBtn.addEventListener('click', async () => {
    const id = document.getElementById('rejectionBhId').value;
    const reason = document.getElementById('rejectionReason').value.trim();

    if (!reason) {
      alert('Please provide a reason for rejection.');
      return;
    }

    // Pangitaon ang original "Reject" button sa list para sa spinner
    const originalBtn = bhList.querySelector(`.reject-btn[data-id="${id}"]`);
    
    await updateStatus(id, 'rejected', reason, confirmRejectBtn);
    rejectionModal.hide();
  });

  // --- 🚀 Initial Load & Modal Event Listeners ---

  // [GI-AYO] I-load ang data kung ablihon ang modal, dili sa pagsugod
  const bhManagementModal = document.getElementById('bhManagementModal');
  if (bhManagementModal) {
    bhManagementModal.addEventListener('show.bs.modal', loadAllBoardingHouses);
  }

  const userManagementModal = document.getElementById('userManagementModal');
  if (userManagementModal) {
    userManagementModal.addEventListener('show.bs.modal', loadAllUsers);
  }

  const ownerApprovalModal = document.getElementById('ownerApprovalModal');
  if (ownerApprovalModal) {
    ownerApprovalModal.addEventListener('show.bs.modal', loadPendingOwners);
  }

  // [BAG-O] I-load dayon ang pending owners para makita ang count sa badge
  loadPendingOwners();

  // [BAG-O] Event listener para sa mga butones sa sulod sa details modal
  const detailsModalEl = document.getElementById('bhDetailsModal-admin');
  if (detailsModalEl) {
    detailsModalEl.addEventListener('click', async (e) => {
      const button = e.target.closest('button');
      if (!button) return;

      const bhId = detailsModalEl.querySelector('#modalBhId-admin').value;

      if (button.id === 'modalApproveBtn-admin') {
        if (confirm(`Are you sure you want to APPROVE this boarding house (ID: ${bhId})?`)) {
          await updateStatus(bhId, 'approved', null, button);
          bootstrap.Modal.getInstance(detailsModalEl).hide();
        }
      } else if (button.id === 'modalRejectBtn-admin') {
        // Ipakita ang rejection modal
        document.getElementById('rejectionBhId').value = bhId;
        document.getElementById('rejectionReason').value = '';

        // [GI-AYO] I-hide ang details modal para dili na kinahanglan i-close sa user manually
        const detailsModalInstance = bootstrap.Modal.getInstance(detailsModalEl);
        if (detailsModalInstance) detailsModalInstance.hide();

        rejectionModal.show();
      }
    });
  }

  // [GI-AYO] I-handle ang click sa document para sa pag-view sa image
  document.addEventListener('click', (e) => {
    // [GI-AYO] Gihimo nga mas specific ang selector para malikayan ang conflict
    if (e.target.matches('a.btn[target="_blank"]')) {
        const url = e.target.href;
        // Susiha kung ang link padulong sa hulagway
        if (url.match(/\.(jpeg|jpg|gif|png)$/i)) {
            e.preventDefault(); // Pugngan ang pag-abli sa bag-ong tab
            if (fullImageView && imageViewerModal) {
                fullImageView.src = url;
                imageViewerModal.show();
            }
        }
    }
  });
});