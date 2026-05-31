document.addEventListener('DOMContentLoaded', function() {
    const ownerName = document.getElementById('owner-name');
    const ownerEmail = document.getElementById('owner-email');
    const ownerPhone = document.getElementById('owner-phone');
    const businessTaxNumber = document.getElementById('business-tax-number'); // Bag-o
    const profileForm = document.getElementById('owner-profile-form');
    const logoutBtn = document.getElementById('logoutBtn');
    const submitButton = profileForm.querySelector('button[type="submit"]');
    const idPictureLink = document.getElementById('id-picture-link');
    const businessPermitLink = document.getElementById('business-permit-link');
    const idPictureContainer = document.getElementById('id-picture-link-container');
    const businessPermitContainer = document.getElementById('business-permit-link-container');
    const updatePermitBtn = document.getElementById('update-permit-btn');
    const newBusinessPermitInput = document.getElementById('new-business-permit');

    // Fetch owner data from the backend
    // Replace with your actual API endpoint
    fetch('/api/owner')
        .then(response => {
            if (!response.ok) {
                throw new Error('Network response was not ok');
            }
            return response.json();
        })
        .then(data => {
            ownerName.value = data.name || 'N/A';
            ownerEmail.value = data.email || 'N/A';
            ownerPhone.value = data.phone || '';
            businessTaxNumber.value = data.business_tax_number || 'N/A'; // Bag-o

            // [KRITIKAL NGA PAG-AYO] Idugang ang leading slash para mahimong absolute path.
            // Kini ang mosulbad sa 404 error kay sigurado nga ang path magsugod sa root sa domain.
            if (data.id_picture_path) {
                idPictureLink.href = '/' + data.id_picture_path;
            } else {
                idPictureContainer.style.display = 'none';
            }

            if (data.business_permit_path) {
                businessPermitLink.href = '/' + data.business_permit_path;
            } else {
                businessPermitContainer.style.display = 'none';
            }
        })
        .catch(error => {
            console.error('Error fetching owner data:', error);
            ownerName.value = 'Error loading data';
            ownerEmail.value = 'Error loading data';
            ownerPhone.value = 'Error loading data';
            businessTaxNumber.value = 'Error loading data'; // Bag-o
            idPictureContainer.style.display = 'none';
            businessPermitContainer.style.display = 'none';
        });

    updatePermitBtn.addEventListener('click', function() {
        const file = newBusinessPermitInput.files[0];
        if (!file) {
            alert('Please select a file to upload.');
            return;
        }

        const formData = new FormData();
        formData.append('business_permit', file);

        fetch('/api/owner/permit', {
            method: 'POST',
            body: formData
        })
        .then(response => response.json())
        .then(data => {
            if (data.status === 'Success') {
                alert('Business permit updated successfully!');
                // Optionally, refresh the page or update the link
                window.location.reload();
            } else {
                alert('Error updating permit: ' + data.message);
            }
        })
        .catch(error => {
            console.error('Error updating permit:', error);
            alert('An error occurred while updating the permit.');
        });
    });

    logoutBtn.addEventListener('click', function() {
        // Handle logout
        // Replace with your actual logout logic
        window.location.href = 'index.html';
    });
});