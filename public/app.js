const API_URL = '/api';

// Load and display bookings
async function loadAndDisplayBookings() {
    try {
        const response = await fetch(API_URL + '/bookings');
        const bookings = await response.json();
        displayBookings(bookings);
    } catch (error) {
        console.error('Error loading bookings:', error);
    }
}

function displayBookings(bookings) {
    const grid = document.querySelector('.appointments-grid');
    if (!bookings || bookings.length === 0) {
        grid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 2rem; color: #999;">No bookings yet. Book an appointment to get started!</div>';
        return;
    }
    grid.innerHTML = bookings.map(booking => {
        const patient = booking.name || 'Unknown';
        const doctor = booking.department || 'Not assigned';
        const dateStr = booking.appointmentDate ? new Date(booking.appointmentDate).toLocaleDateString() : 'Unknown Date';
        const timeStr = booking.appointmentTime || 'Not specified';
        const avatar = (patient || '--').split(' ').slice(0, 2).map(n => n[0] || '').join('').toUpperCase();
        return `
        <div class="appointment-card">
            <div class="doctor-info">
                <div class="doctor-avatar">${avatar}</div>
                <div class="doctor-details">
                    <h4>${doctor}</h4>
                    <p>${patient}</p>
                </div>
            </div>
            <div style="padding: 0 1.5rem;">
                <p>📅 ${dateStr}, ${timeStr}</p>
            </div>
            <span class="appointment-status status-confirmed">Confirmed</span>
        </div>
        `;
    }).join('');
}

// Show booking form
async function showBookingForm() {
    try {
        const res = await fetch('/api/doctors');
        const doctors = await res.json();
        const select = document.getElementById('bookDept');
        select.innerHTML = '<option value="">Select doctor</option>' + doctors.map(d => `<option value="${d.id}" data-fee="${d.fee}">${d.name} — ${d.speciality}</option>`).join('');
        select.onchange = function() {
            const opt = select.options[select.selectedIndex];
            const fee = opt ? opt.dataset.fee : null;
            document.getElementById('bookFee').textContent = fee ? 'PKR ' + fee : '—';
            document.getElementById('bookDoctorId').value = opt ? opt.value : '';
        };
        const modal = new bootstrap.Modal(document.getElementById('bookModal'));
        modal.show();
    } catch (err) {
        console.error('Could not load doctors', err);
        alert('Unable to load booking form.');
    }
}

// Handle booking form submission
document.addEventListener('DOMContentLoaded', function() {
    const bookingForm = document.getElementById('bookingForm');
    if (bookingForm) {
        bookingForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            try {
                const payload = {
                    name: document.getElementById('bookName').value,
                    phone: document.getElementById('bookPhone').value,
                    age: document.getElementById('bookAge').value,
                    departmentId: document.getElementById('bookDoctorId').value,
                    department: document.getElementById('bookDept').selectedOptions[0]?.text || '',
                    appointmentDate: document.getElementById('bookDate').value,
                    appointmentTime: document.getElementById('bookTime').value || '10:00 AM',
                    symptoms: document.getElementById('bookNotes').value,
                    status: 'confirmed'
                };
                const response = await fetch(API_URL + '/bookings', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (!response.ok) throw new Error('Failed to book');
                const booking = await response.json();
                alert(`✓ Appointment confirmed!\n\nBooking ID: ${booking.id}`);
                const modal = bootstrap.Modal.getInstance(document.getElementById('bookModal'));
                if (modal) modal.hide();
                document.getElementById('bookingForm').reset();
                loadAndDisplayBookings();
            } catch (error) {
                console.error('Booking error:', error);
                alert('Error booking appointment.');
            }
        });
    }

    loadAndDisplayBookings();

    // Smooth scrolling for navigation links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                target.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        });
    });
});

// Simple chat sender that posts to /chat (if chat UI exists on page)
async function sendMessage() {
    const input = document.getElementById('messageInput');
    if (!input) return; // chat UI not present on this page
    const message = input.value;
    if (!message) return;

    try {
        const resp = await fetch('/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message })
        });
        const data = await resp.json();
        const chatBox = document.getElementById('chatBox');
        if (chatBox) {
            chatBox.innerHTML += `<div><strong>You:</strong> ${message}</div><div><strong>Bot:</strong> ${data.reply}</div>`;
            chatBox.scrollTop = chatBox.scrollHeight;
        }
        input.value = '';
    } catch (e) {
        console.error('Chat send failed', e);
        alert('Failed to send message');
    }
}
