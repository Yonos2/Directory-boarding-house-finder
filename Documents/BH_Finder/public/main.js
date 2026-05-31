// Utility function to escape HTML entities for safe display
function escapeHtml(text) {
  if (typeof text !== 'string') {
    return '';
  }
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}

const sanitizeUrl = (url) => {
  if (!url || typeof url !== 'string') return '#';
  if (url.startsWith('data:image')) return url;
  return url.startsWith('http://') || url.startsWith('https://') ? url : '#';
};

const API_BASE_ROOT = (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') 
    ? `http://${window.location.hostname}:8000`
    : 'http://localhost:8000';

const buildUrl = (path = '') => `${API_BASE_ROOT}/${path.replace(/^\//, '')}`;

// JRMSU Dapitan Campus Coordinates
const JRMSU_COORDS = [8.6588, 123.4211];

async function checkLoginStatus() {
  try {
    const response = await fetch(buildUrl('user/session'), {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include'
    });
    const data = await response.json();
    return { isLoggedIn: data.isLoggedIn, role: data.role };
  } catch (error) {
    console.error("Error checking login status:", error);
    return { isLoggedIn: false, role: null };
  }
}

window.loadBoardingHouses = async function(filters = {}) {
  const bhList = document.querySelector("#bh-list");
  if (!bhList) {
    console.error("Element with ID '#bh-list' not found. Stopping BH list load.");
    return;
  }

  const { minPrice, maxPrice } = filters;
  bhList.innerHTML = `<div class="col-12 text-center py-5"><div class="spinner-border text-primary" role="status"><span class="visually-hidden">Loading...</span></div><p class="mt-2 text-muted">Loading boarding houses...</div>`;

  let apiUrl = buildUrl('boardinghouse');
  const params = new URLSearchParams();
  if (minPrice != null && minPrice > 0) params.append('min_price', minPrice);
  if (maxPrice != null && maxPrice < 999999) params.append('max_price', maxPrice);
  if (params.toString()) {
    apiUrl += `?${params.toString()}`;
  }

  try {
    const response = await fetch(apiUrl);
    if (!response.ok) {
      throw new Error(`Server Error ${response.status}`);
    }
    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("Unexpected data format from server.");
    }

    if (data.length === 0) {
      bhList.innerHTML = `<div class="col-12 text-center text-muted py-5"><p>No available boarding houses found at the moment.</p></div>`;
      return;
    }

    bhList.innerHTML = "";
    data.forEach(house => {
      const col = document.createElement("div");
      col.className = "col-md-6 col-lg-4 mb-4";
      const firstImage = (Array.isArray(house.image_urls) && house.image_urls.length > 0 && house.image_urls[0])
        ? house.image_urls[0]
        : 'images/sample-bh.jpg';
      col.innerHTML = `
        <div class="card h-100">
          <img src="${sanitizeUrl(firstImage)}" class="card-img-top" alt="${escapeHtml(house.name || 'Boarding House Image')}">
          <div class="card-body d-flex flex-column">
            <h5 class="card-title">${escapeHtml(house.name || 'N/A')}</h5>
            <p class="card-text text-muted small mb-2"><i class="bi bi-geo-alt-fill"></i> ${escapeHtml(house.address || 'Dapitan City')}</p>
              ${house.last_updated_at ? `<p class="card-text text-muted small mb-2">Last Updated: <span class="text-primary">${new Date(house.last_updated_at).toLocaleDateString()}</span></p>` : ''}
              <div class="mt-auto">
                <p class="card-text h5 fw-bold text-primary mb-3">
                  ₱${Number(house.price_per_month || 0).toLocaleString()}
                <span class="fw-normal fs-6 text-muted">/${house.pricing_type === 'Per Head' ? 'head' : 'room'}</span>
              </p>
              <button class="btn btn-outline-primary w-100 view-details-btn" data-bh-id="${house.id || ''}">View Details</button>
            </div>
          </div>
        </div>
      `;
      bhList.appendChild(col);
    });
  } catch (err) {
    console.error("Error loading boarding houses:", err);
    bhList.innerHTML = `<div class="col-12 text-center text-danger py-5"><p>Failed to load boarding houses. Please check your internet connection.</p></div>`;
  }
}

function initializeTenantMap() {
  const mapView = document.getElementById('map-view');
  if (!mapView) return;

  const dapitanBounds = L.latLngBounds([8.55, 123.35], [8.75, 123.50]);
  const map = L.map('full-map-container', {
    center: [8.655, 123.424],
    zoom: 14,
    maxBounds: dapitanBounds,
    minZoom: 13
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);
  const markers = L.markerClusterGroup();
  map.addLayer(markers);

  document.getElementById('mapViewBtn').addEventListener('click', () => {
    document.body.classList.add('map-is-active');
    setTimeout(() => map.invalidateSize(), 300);
  });
  document.getElementById('backToListBtn').addEventListener('click', () => {
    document.body.classList.remove('map-is-active');
  });

  const loadMarkers = async () => {
    try {
      const response = await fetch(buildUrl('boardinghouse?view=map'));
      const boardingHouses = await response.json();
      if (!Array.isArray(boardingHouses)) return;
      markers.clearLayers();
      boardingHouses.forEach(bh => {
        if (bh.latitude && bh.longitude) {
          const bhCoords = L.latLng(bh.latitude, bh.longitude);
          const distanceInMeters = bhCoords.distanceTo(L.latLng(JRMSU_COORDS));
          const distanceInKm = (distanceInMeters / 1000).toFixed(2);

          const marker = L.marker(bhCoords);
          const firstImage = (Array.isArray(bh.image_urls) && bh.image_urls.length > 0) ? bh.image_urls[0] : 'images/sample-bh.jpg';
          const popupContent = `
            <div style="width: 200px;">
              <img src="${sanitizeUrl(firstImage)}" alt="${escapeHtml(bh.name)}" style="width:100%; height: 120px; object-fit: cover; border-radius: 5px;">
              <h6 class="mt-2 mb-1">${escapeHtml(bh.name)}</h6>
              <p class="mb-1 small text-muted">${escapeHtml(bh.address)}</p>
              <div class="mb-1 text-muted small"><i class="bi bi-geo-alt-fill text-danger"></i> ${distanceInKm} km from JRMSU</div>
              <strong class="text-primary">₱${Number(bh.price_per_month || 0).toLocaleString()} / month</strong>
            </div>
          `;
          marker.bindPopup(popupContent);
          markers.addLayer(marker);
        }
      });
    } catch (error) {
      console.error('Error loading map markers:', error);
    }
  };
  loadMarkers();
}

document.addEventListener("DOMContentLoaded", () => {
  const bhList = document.getElementById('bh-list');
  const detailModalEl = document.getElementById('bhDetailModal');
  const imageViewerModal = new bootstrap.Modal(document.getElementById('imageViewerModal'));
  const fullImageView = document.getElementById('fullImageView');
  const detailModalInstance = detailModalEl ? new bootstrap.Modal(detailModalEl) : null;

  // [BAG-O] Logic para sa Terms & Regulations Modal sa Main Page
  const termsModalMainEl = document.getElementById('termsModal-main');
  const termsModalMain = termsModalMainEl ? new bootstrap.Modal(termsModalMainEl) : null;
  const termsModalBodyMain = document.getElementById('termsModalBody-main');
  let currentBhTermsMain = ''; // Variable para i-store ang terms

  const viewTermsBtnMain = document.getElementById('viewTermsBtn-main');
  if (viewTermsBtnMain && termsModalMain) {
    viewTermsBtnMain.addEventListener('click', () => {
      if (termsModalBodyMain) {
        termsModalBodyMain.textContent = currentBhTermsMain || 'No terms and regulations provided.';
      }
      termsModalMain.show();
    });
  }

  if (bhList && detailModalInstance) {
    bhList.addEventListener('click', async (e) => {
      const viewButton = e.target.closest('.view-details-btn');
      if (!viewButton) return;

      e.preventDefault();
      const bhId = viewButton.dataset.bhId;
      if (!bhId) return;

      document.getElementById('bhDetailModalLabel').textContent = 'Loading Details...';
      detailModalInstance.show();

      try {
        const res = await fetch(buildUrl(`boardinghouse?id=${bhId}&view=public`));
        if (!res.ok) throw new Error(`Server responded with status ${res.status}`);
        const house = await res.json();
        if (!house) throw new Error('Boarding house not found.');

        document.getElementById('bhDetailModalLabel').textContent = house.name || 'Boarding House Details';
        
        // [GI-AYO] I-display ang pricing type sa modal
        const price = `₱${Number(house.price_per_month || 0).toLocaleString()}`;
        const pricingType = house.pricing_type ? `(${house.pricing_type})` : '(Per Room)'; // Default kung null
        document.getElementById('bhDetailPrice').innerHTML = `<strong class="text-primary h5">${price} ${pricingType}</strong>`;

        document.getElementById('bhDetailAddress').textContent = house.address || 'N/A';
        document.getElementById('bhDetailRooms').textContent = house.available_rooms || 'N/A';
        document.getElementById('bhDetailBeds').textContent = house.beds_per_room || 'N/A';
        
        let genderText = house.gender_allowed ? (house.gender_allowed.toLowerCase() === 'both' ? 'Male, Female & Member of LGBTQ+' : house.gender_allowed) : 'N/A';
        document.getElementById('bhDetailGender').textContent = genderText;

        let amenities = house.amenities || 'No details provided.';
        if (typeof amenities === 'string' && amenities.startsWith('[')) {
          try { amenities = JSON.parse(amenities).join(', '); } catch (err) {}
        } else if (Array.isArray(amenities)) {
          amenities = amenities.join(', ');
        }
        document.getElementById('bhDetailAmenities').textContent = amenities;

        // [BAG-O] I-save ang terms sa variable para magamit sa laing modal
        currentBhTermsMain = house.terms_and_regulations || 'No terms and regulations provided.';
        // The original text is replaced by a button, assuming the HTML for bhDetailTerms's parent is ready for it.
        const bhDetailTermsEl = document.getElementById('bhDetailTerms');
        if (bhDetailTermsEl) {
          bhDetailTermsEl.innerHTML = `<button id="viewTermsBtn-main" class="btn btn-sm btn-outline-secondary">View Terms & Regulations</button>`;
        }

        document.getElementById('bhDetailPhone').textContent = house.owner_phone || house.phone_number || 'N/A';
        
        const facebookEl = document.getElementById('bhDetailFacebook');
        if(house.facebook_link) {
            facebookEl.innerHTML = `<i class="bi bi-facebook text-primary me-2"></i><strong>Facebook:</strong> <a href="${sanitizeUrl(house.facebook_link)}" target="_blank">View Profile/Page</a>`;
            facebookEl.style.display = 'block';
        } else {
            facebookEl.style.display = 'none';
        }

        const websiteEl = document.getElementById('bhDetailWebsite');
        if(house.website_link && websiteEl) {
            websiteEl.innerHTML = `<i class="bi bi-globe text-primary me-2"></i><strong>Website:</strong> <a href="${sanitizeUrl(house.website_link)}" target="_blank">Visit Website</a>`;
            websiteEl.style.display = 'block';
        } else if (websiteEl) {
            websiteEl.style.display = 'none';
        }

        // --- Logic para sa Room Rates Collapse ---
        const viewRatesBtn = document.getElementById('viewRoomRatesBtn');
        const ratesCollapseEl = document.getElementById('roomRatesCollapse');
        const ratesContainer = document.getElementById('roomRatesContainer');

        // Reset collapse state
        const bsCollapse = bootstrap.Collapse.getInstance(ratesCollapseEl);
        if (bsCollapse) bsCollapse.hide();

        // Clone button to remove old listeners
        const newViewRatesBtn = viewRatesBtn.cloneNode(true);
        viewRatesBtn.parentNode.replaceChild(newViewRatesBtn, viewRatesBtn);

        newViewRatesBtn.addEventListener('click', async () => {
          const collapse = new bootstrap.Collapse(ratesCollapseEl, { toggle: false });
          if (ratesCollapseEl.classList.contains('show')) {
            collapse.hide();
            return;
          }

          ratesContainer.innerHTML = '<p class="text-muted p-3">Loading rooms...</p>';
          try {
            // Use the same house object if rooms data is already there, or fetch if needed
            let rooms = house.rooms;
            if (typeof rooms === 'string') rooms = JSON.parse(rooms);

            if (!rooms || rooms.length === 0) {
              ratesContainer.innerHTML = '<p class="text-muted p-3">No other specific room rates listed.</p>';
            } else {
              ratesContainer.innerHTML = '';
              rooms.forEach(r => {
                // [GI-AYO] Mas resilient nga pag-kuha sa presyo (check multiple keys)
                const price = r.price ?? r.price_per_month ?? 0;
                const name = escapeHtml(r.name || 'Room');
                const imageUrls = Array.isArray(r.image_urls) ? r.image_urls.filter(Boolean) : [];
                const thumbs = imageUrls.length
                  ? `<div class="d-flex flex-wrap gap-2 me-3">
                      ${imageUrls.slice(0, 3).map(url => `<img src="${sanitizeUrl(url)}" alt="${name}" class="room-thumbnail" style="width:60px;height:45px;object-fit:cover;border-radius:4px;cursor:pointer;">`).join('')}
                     </div>`
                  : '';

                const item = document.createElement('div');
                item.className = 'list-group-item d-flex justify-content-between align-items-center';
                item.innerHTML = `
                  <div class="d-flex align-items-center">
                    ${thumbs}
                    <div>
                      <strong>${name}</strong>
                      <div class="text-muted small">${escapeHtml(r.description || '')}</div>
                    </div>
                  </div>
                  <span class="text-primary fw-bold">₱${Number(price).toLocaleString()}</span>
                `;
                ratesContainer.appendChild(item);
              });
              }
            collapse.show();
          } catch (err) {
            ratesContainer.innerHTML = '<p class="text-danger p-3">Error loading rooms.</p>';
            collapse.show();
          }
        });

        const carouselContainer = document.getElementById('bhDetailCarousel');
        carouselContainer.innerHTML = '';
        if (Array.isArray(house.image_urls) && house.image_urls.length > 0) {
            const carouselId = `carousel-bh-${house.id}`;
            let carouselHTML = `
              <div id="${carouselId}" class="carousel slide" data-bs-ride="carousel">
                <div class="carousel-inner">`;
            house.image_urls.forEach((url, index) => {
              carouselHTML += `
                <div class="carousel-item ${index === 0 ? 'active' : ''}">
                  <img src="${sanitizeUrl(url)}" class="d-block w-100" alt="Boarding house image ${index + 1}">
                </div>`;
            });
            carouselHTML += `
                </div>
                <button class="carousel-control-prev" type="button" data-bs-target="#${carouselId}" data-bs-slide="prev">
                  <span class="carousel-control-prev-icon" aria-hidden="true"></span>
                  <span class="visually-hidden">Previous</span>
                </button>
                <button class="carousel-control-next" type="button" data-bs-target="#${carouselId}" data-bs-slide="next">
                  <span class="carousel-control-next-icon" aria-hidden="true"></span>
                  <span class="visually-hidden">Next</span>
                </button>
              </div>`;
            carouselContainer.innerHTML = carouselHTML;
        } else {
          carouselContainer.innerHTML = `<img src="images/sample-bh.jpg" class="d-block w-100" alt="Default boarding house image">`;
        }

        // Thumbnail click handler for room images
        ratesContainer.addEventListener('click', (e) => {
          if (e.target.classList.contains('room-thumbnail')) {
            fullImageView.src = sanitizeUrl(e.target.src);
            imageViewerModal.show();
          }
        });

        const detailMapContainer = document.getElementById('bhDetailMap');
        if (window.detailMapInstance) {
          window.detailMapInstance.remove();
          window.detailMapInstance = null;
        }
        if (house.latitude && house.longitude) {
          detailMapContainer.style.display = 'block';
          const mapMessage = document.getElementById('map-message-details');
          
          const bhCoords = L.latLng(house.latitude, house.longitude);
          const distanceInKm = (bhCoords.distanceTo(L.latLng(JRMSU_COORDS)) / 1000).toFixed(2);
          
          if (mapMessage) mapMessage.innerHTML = `<i class="bi bi-geo-alt-fill text-danger"></i> ${distanceInKm} km from JRMSU Campus`;

          detailMapContainer.innerHTML = '';
          setTimeout(() => {
            try {
              window.detailMapInstance = L.map(detailMapContainer).setView(bhCoords, 16);
              L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(window.detailMapInstance);
              L.marker([house.latitude, house.longitude]).addTo(window.detailMapInstance);
              detailModalEl.addEventListener('shown.bs.modal', () => window.detailMapInstance.invalidateSize(), { once: true });
            } catch(mapError) {
              console.error("Error initializing detail map:", mapError);
              detailMapContainer.style.display = 'none';
            }
          }, 200);
        } else {
          detailMapContainer.style.display = 'none';
        }

      } catch (err) {
        console.error("Error fetching details:", err);
        document.getElementById('bhDetailModalLabel').textContent = 'Error';
      }
    });
  }

  if (bhList) {
    loadBoardingHouses();
  }
  
  if (document.getElementById('map-view')) {
      initializeTenantMap();
  }

  // --- [BAG-O] Logic para sa Price Range Filter Buttons ---
  const priceRangeButtons = document.querySelectorAll('.price-range-btn');
  priceRangeButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      
      // I-update ang "active" state sa mga buttons para sa visual feedback
      priceRangeButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Kuhaon ang min ug max price gikan sa data attributes sa button
      const minPrice = btn.dataset.min;
      const maxPrice = btn.dataset.max;

      // Tawagon ang function para i-load ang boarding houses base sa napili nga range
      loadBoardingHouses({ minPrice, maxPrice });
    });
  });

  // Initialize Lightbox2 with options to allow HTML in titles
  if (typeof lightbox !== 'undefined') {
    lightbox.option({
      'alwaysShowNavOnTouchDevices': true,
      'disableScrolling': true,
      'wrapAround': true,
      'fadeDuration': 300,
      'imageFadeDuration': 300,
      // This is the key part: it processes the title attribute
      'title': function() {
        const title = this.getAttribute('data-title');
        // Replace escaped HTML entities back to their original form
        return title ? title.replace(/&lt;/g, '<').replace(/&gt;/g, '>') : '';
      }
    });
  }
});
//# sourceMappingURL=app.js.map