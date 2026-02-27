let requests = JSON.parse(localStorage.getItem('mediride_requests')) || [];

function saveRequests() {
  localStorage.setItem('mediride_requests', JSON.stringify(requests));
}

const isPatientPage   = document.getElementById('patientName') !== null;
const isDashboardPage = document.getElementById('requestsList') !== null;
// pickupTime
if (isPatientPage) {

  window.addEventListener('DOMContentLoaded', () => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    document.getElementById('pickupTime').value = now.toISOString().slice(0,16);
  });

  function submitRequest() {
    // Read form values
    const name        = document.getElementById('patientName').value.trim();
    const phone       = document.getElementById('phone').value.trim();
    const pickup      = document.getElementById('pickup').value.trim();
    const destination = document.getElementById('destination').value.trim();
    const pickupTime  = document.getElementById('pickupTime').value;
    const passengers  = document.getElementById('patients').value;
    const notes       = document.getElementById('notes').value.trim();
    const urgencyEl   = document.querySelector('input[name="urgency"]:checked');
    const urgency     = urgencyEl ? urgencyEl.value : 'medium';

    // Validate
    const errorEl = document.getElementById('formError');
    if (!name)        { errorEl.textContent = '⚠️ Please enter the patient name.'; return; }
    if (!phone)       { errorEl.textContent = '⚠️ Please enter a phone number.'; return; }
    if (!pickup)      { errorEl.textContent = '⚠️ Please enter pickup location.'; return; }
    if (!destination) { errorEl.textContent = '⚠️ Please enter the destination hospital.'; return; }
    if (!pickupTime)  { errorEl.textContent = '⚠️ Please select pickup time.'; return; }
    errorEl.textContent = '';

    // Generate request ID
    const reqId = 'MR-' + Math.floor(1000 + Math.random() * 9000);

    // Build request object
    const newRequest = {
      id: reqId,
      name,
      phone,
      pickup,
      destination,
      pickupTime,
      passengers,
      urgency,
      notes,
      status: 'pending',
      createdAt: new Date().toISOString(),
      coordinates: null // will fill if user allows GPS
    };

    // GET USER LOCATION
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        position => {
          newRequest.coordinates = {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          };
          saveAndShow(newRequest);
        },
        error => {
          console.warn('GPS denied or failed, saving without location.');
          saveAndShow(newRequest);
        }
      );
    } else {
      saveAndShow(newRequest);
    }
  }

  // Helper to save and show success
  function saveAndShow(newRequest) {
    requests.push(newRequest);
    saveRequests();

    document.querySelector('.form-card').classList.add('hidden');
    document.getElementById('confirmedPhone').textContent = newRequest.phone;
    document.getElementById('reqId').textContent = newRequest.id;
    document.getElementById('successMsg').classList.remove('hidden');
  }

  function resetForm() {
    ['patientName','phone','pickup','destination','notes'].forEach(id => {
      document.getElementById(id).value = '';
    });
    document.getElementById('formError').textContent = '';
    document.querySelector('.form-card').classList.remove('hidden');
    document.getElementById('successMsg').classList.add('hidden');
  }
}

// =============================================
// 4. DASHBOARD PAGE LOGIC
// =============================================
if (isDashboardPage) {

  let currentTab = 'all';

  window.addEventListener('DOMContentLoaded', renderDashboard);

  function setTab(tab, btn) {
    currentTab = tab;
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderDashboard();
  }

  function acceptRequest(id) {
    const req = requests.find(r => r.id === id);
    if (req) req.status = 'accepted';
    saveRequests();
    renderDashboard();
  }

  function markDone(id) {
    const req = requests.find(r => r.id === id);
    if (req) req.status = 'done';
    saveRequests();
    renderDashboard();
  }

  function deleteRequest(id) {
    requests = requests.filter(r => r.id !== id);
    saveRequests();
    renderDashboard();
  }

  function clearAllDone() {
    requests = requests.filter(r => r.status !== 'done');
    saveRequests();
    renderDashboard();
  }

  // Haversine distance function to calculate km between two points
  function distance(lat1,lng1,lat2,lng2) {
    const R = 6371; // km
    const dLat = (lat2-lat1)*Math.PI/180;
    const dLng = (lng2-lng1)*Math.PI/180;
    const a = Math.sin(dLat/2)**2 +
              Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180) *
              Math.sin(dLng/2)**2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // km
  }

  function renderDashboard() {
    // reload fresh data
    requests = JSON.parse(localStorage.getItem('mediride_requests')) || [];

    const searchQuery = document.getElementById('dashSearch').value.toLowerCase();
    const listEl      = document.getElementById('requestsList');

    // Update stats
    document.getElementById('statTotal').textContent    = requests.length;
    document.getElementById('statPending').textContent  = requests.filter(r => r.status==='pending').length;
    document.getElementById('statCritical').textContent = requests.filter(r => r.urgency==='high').length;
    document.getElementById('statDone').textContent     = requests.filter(r => r.status==='done').length;

    // Filter by tab
    let filtered = [...requests];
    if(currentTab==='pending') filtered = filtered.filter(r=>r.status==='pending');
    if(currentTab==='accepted') filtered = filtered.filter(r=>r.status==='accepted');
    if(currentTab==='done') filtered = filtered.filter(r=>r.status==='done');

    // Filter by search
    if(searchQuery) {
      filtered = filtered.filter(r =>
        r.name.toLowerCase().includes(searchQuery) ||
        r.pickup.toLowerCase().includes(searchQuery) ||
        r.destination.toLowerCase().includes(searchQuery)
      );
    }

    // Sort: critical first, then by pickupTime, optionally by distance if coordinates exist
    const urgencyOrder = { high:0, medium:1, low:2 };
    filtered.sort((a,b)=>{
      if(urgencyOrder[a.urgency]!==urgencyOrder[b.urgency])
        return urgencyOrder[a.urgency]-urgencyOrder[b.urgency];
      return new Date(a.pickupTime)-new Date(b.pickupTime);
    });

    // Empty state
    if(filtered.length===0){
      listEl.innerHTML = `<div class="dash-empty">No requests found. 🚑<br/>New patient requests will appear here.</div>`;
      return;
    }

    // Build cards
    listEl.innerHTML = filtered.map(req=>{
      const timeStr = new Date(req.pickupTime).toLocaleString('en-US', {
        weekday:'short', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit'
      });

      const urgencyLabels = { low:'Normal', medium:'Urgent', high:'🔴 Critical' };
      const statusLabels  = { pending:'Pending', accepted:'✅ Accepted', done:'Completed' };

      let actionBtns = '';
      if(req.status==='pending'){
        actionBtns = `
          <button class="btn-accept" onclick="acceptRequest('${req.id}')">Accept Ride</button>
          <button class="btn-delete-req" onclick="deleteRequest('${req.id}')">Delete</button>`;
      } else if(req.status==='accepted'){
        actionBtns = `
          <button class="btn-done" onclick="markDone('${req.id}')">Mark Done</button>
          <button class="btn-delete-req" onclick="deleteRequest('${req.id}')">Delete</button>`;
      } else {
        actionBtns = `<button class="btn-delete-req" onclick="deleteRequest('${req.id}')">Delete</button>`;
      }

      // Optional: show distance if coordinates exist
      let distanceStr = '';
      if(req.coordinates && navigator.geolocation){
        navigator.geolocation.getCurrentPosition(pos=>{
          const dist = distance(pos.coords.latitude,pos.coords.longitude,
                                req.coordinates.lat, req.coordinates.lng).toFixed(2);
          const elem = document.querySelector(`#req-distance-${req.id}`);
          if(elem) elem.textContent = `· 📍 ${dist} km away`;
        });
        distanceStr = `<span id="req-distance-${req.id}"></span>`;
      }

      return `
      <div class="req-card urgency-${req.urgency} status-${req.status}">
        <div class="req-info">
          <div class="req-name">${req.name} <span style="font-weight:400;font-size:0.85rem;color:#888">${req.phone}</span></div>
          <div class="req-route">📍 ${req.pickup} → 🏥 ${req.destination} ${distanceStr}</div>
          <div class="req-meta">⏰ ${timeStr} · 👤 ${req.passengers} passenger(s) · ID: ${req.id}</div>
          <div class="tags">
            <span class="tag tag-${req.urgency}">${urgencyLabels[req.urgency]}</span>
            <span class="tag tag-${req.status}">${statusLabels[req.status]}</span>
          </div>
          ${req.notes ? `<div class="req-notes">📝 ${req.notes}</div>` : ''}
        </div>
        <div class="req-actions">${actionBtns}</div>
      </div>`;
    }).join('');
  }
}