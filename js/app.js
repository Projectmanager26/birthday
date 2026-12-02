const rawPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();

function escHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

// =========================================================================
// ROUTE DISPATCHER (Single HTML Entry Point)
// =========================================================================
if (!rawPath) {
  document.getElementById('view-portal').classList.remove('hidden');
  document.getElementById('portalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const s = document.getElementById('portalSlugInput').value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (s) window.location.href = '/' + s;
  });
} else if (rawPath === 'admin') {
  initAdminApp();
} else {
  initWishApp(rawPath);
}

// =========================================================================
// STUDIO ADMIN / USER DASHBOARD
// =========================================================================
function initAdminApp() {
  document.title = 'Celestial Wish — Studio Dashboard';
  let token = localStorage.getItem('cw_token') || null;
  let currentUser = JSON.parse(localStorage.getItem('cw_user') || 'null');
  let templatesCache = [];
  let wishesCache = [];

  let builderPhotos = [];
  let builderPhotoHistory = {};
  let builderCutouts = [];
  let builderMusicUrl = '';

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(path, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && token && !path.includes('/api/auth')) {
        localStorage.removeItem('cw_token');
        localStorage.removeItem('cw_user');
        location.reload();
      }
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function showAuthError(msg) {
    const el = document.getElementById('authError');
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  if (token && currentUser) {
    showDashboard();
  } else {
    document.getElementById('view-auth').classList.remove('hidden');
  }

  document.getElementById('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    document.getElementById('authError').classList.add('hidden');
    const btn = document.getElementById('authSubmitBtn');
    btn.disabled = true;
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    try {
      const data = await api('/api/auth?action=login', {
        method: 'POST',
        body: JSON.stringify({ action: 'login', email, password })
      });
      token = data.token;
      currentUser = data.user;
      localStorage.setItem('cw_token', token);
      localStorage.setItem('cw_user', JSON.stringify(currentUser));
      showDashboard();
    } catch (err) {
      showAuthError(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('cw_token');
    localStorage.removeItem('cw_user');
    location.reload();
  });

  async function showDashboard() {
    document.getElementById('view-auth').classList.add('hidden');
    document.getElementById('view-dashboard').classList.remove('hidden');
    document.getElementById('userRoleBadge').textContent = currentUser.role.replace('_', ' ');
    document.getElementById('userNameDisplay').textContent = currentUser.full_name;

    if (currentUser.role === 'super_admin') {
      document.getElementById('navTemplates').classList.remove('hidden');
      document.getElementById('navUsers').classList.remove('hidden');
      document.getElementById('creatorColHeader').classList.remove('hidden');
    } else if (currentUser.role === 'admin') {
      document.getElementById('navUsers').classList.remove('hidden');
    }

    const uRole = document.getElementById('uRole');
    uRole.innerHTML = currentUser.role === 'super_admin'
      ? '<option value="admin">Admin</option><option value="user">User</option>'
      : '<option value="user">User</option>';

    await Promise.all([loadTemplates(), loadWishes()]);
    if (currentUser.role !== 'user') loadUsers();
  }

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.remove('hidden');
    });
  });

  document.getElementById('newWishBtn').addEventListener('click', () => {
    resetBuilder();
    document.querySelector('[data-tab="builder"]').click();
  });
  document.getElementById('cancelEditBtn').addEventListener('click', () => {
    document.querySelector('[data-tab="wishes"]').click();
  });

  async function loadTemplates() {
    const { templates } = await api('/api/templates');
    templatesCache = templates;
    const sel = document.getElementById('wTemplate');
    sel.innerHTML = templates.map(t => `<option value="${escHtml(t.slug)}">${escHtml(t.name)}</option>`).join('');
    document.getElementById('templatesList').innerHTML = templatesCache.map(t => `
      <div class="card-section" style="margin:0;">
        <div class="brand-badge">${t.is_builtin ? 'BUILT-IN' : 'CUSTOM'}</div>
        <h3>${escHtml(t.name)}</h3>
        <p class="muted small">${escHtml(t.description || '')}</p>
        <p class="small" style="margin-top:8px;">Photos: ${t.manifest?.maxPhotos || 6} | Cutouts: ${t.manifest?.cutouts ?? 2}</p>
      </div>
    `).join('');
    renderMediaSlots();
  }

  async function loadWishes() {
    const { wishes } = await api('/api/wishes');
    wishesCache = wishes;
    const totalViews = wishes.reduce((a, w) => a + (w.views_count || 0), 0);
    document.getElementById('statsGrid').innerHTML = `
      <div class="stat-card"><div class="muted">Active Wishes</div><div class="val">${wishes.length}</div></div>
      <div class="stat-card"><div class="muted">Total Views</div><div class="val">${totalViews}</div></div>
      <div class="stat-card"><div class="muted">Your Role</div><div class="val" style="font-size:1.15rem;text-transform:uppercase;">${escHtml(currentUser.role.replace('_',' '))}</div></div>
    `;

    const tbody = document.getElementById('wishesTableBody');
    if (!wishes.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="muted" style="text-align:center;padding:30px;">No wishes yet. Click "+ New Birthday Wish" to create one.</td></tr>`;
      return;
    }

    tbody.innerHTML = wishes.map(w => {
      const liveUrl = `${location.origin}/${encodeURIComponent(w.slug)}`;
      const creatorCell = currentUser.role === 'super_admin'
        ? `<td><strong>${escHtml(w.creator?.full_name || 'Unknown')}</strong> ➔ ${escHtml(w.recipient_name)}</td>`
        : '';
      return `
        <tr>
          <td><strong>${escHtml(w.recipient_name)}</strong></td>
          ${creatorCell}
          <td><a href="${liveUrl}" target="_blank" style="color:var(--accent);">/${escHtml(w.slug)}</a></td>
          <td>${escHtml(w.template_slug)}</td>
          <td>${w.views_count || 0}</td>
          <td style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn-sm" onclick="copyUrl('${liveUrl}')">Copy Link</button>
            <button class="btn-sm" onclick="editWish('${w.id}')">Edit</button>
            <button class="btn-sm btn-danger" onclick="deleteWish('${w.id}')">Delete</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  window.copyUrl = (url) => {
    navigator.clipboard.writeText(url);
    alert('Copied: ' + url);
  };

  window.deleteWish = async (id) => {
    if (!confirm('Delete this birthday wish permanently?')) return;
    await api(`/api/wishes?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    loadWishes();
  };

  function getSelectedManifest() {
    const slug = document.getElementById('wTemplate').value;
    const tpl = templatesCache.find(t => t.slug === slug);
    return tpl?.manifest || { maxPhotos: 6, cutouts: 3 };
  }

  document.getElementById('wTemplate').addEventListener('change', renderMediaSlots);

  function renderMediaSlots() {
    const manifest = getSelectedManifest();
    const maxPhotos = manifest.maxPhotos || 6;
    const maxCutouts = manifest.cutouts ?? 3;
    document.getElementById('photoSlotCount').textContent = maxPhotos;

    const pGrid = document.getElementById('photoSlotsGrid');
    pGrid.innerHTML = '';
    for (let i = 0; i < maxPhotos; i++) {
      const item = builderPhotos[i] || { url: '', caption: '' };
      const prevUrl = builderPhotoHistory[i] || '';
      const slot = document.createElement('div');
      slot.className = 'photo-slot';
      slot.innerHTML = `
        <div class="small muted">Photo #${i + 1}</div>
        ${item.url ? `<img src="${escHtml(item.url)}" class="photo-preview" />` : `<div class="photo-preview">No photo</div>`}
        <input type="text" placeholder="Caption..." value="${escHtml(item.caption || '')}" onchange="updateCaption(${i}, this.value)" />
        <div class="slot-actions">
          <label class="btn-sm" style="cursor:pointer;">
            ${item.url ? 'Change' : 'Upload'}
            <input type="file" accept="image/*" style="display:none;" onchange="uploadSlotFile(event, 'photo', ${i})" />
          </label>
          ${item.url ? `<button type="button" class="btn-sm" onclick="openLightbox('${escHtml(item.url)}')">Preview</button>` : ''}
          ${prevUrl ? `<button type="button" class="btn-sm" onclick="restorePrevPhoto(${i})">Restore Prev</button>` : ''}
        </div>
      `;
      pGrid.appendChild(slot);
    }

    const cGrid = document.getElementById('cutoutSlotsGrid');
    cGrid.innerHTML = '';
    for (let i = 0; i < maxCutouts; i++) {
      const url = builderCutouts[i] || '';
      const slot = document.createElement('div');
      slot.className = 'photo-slot';
      slot.innerHTML = `
        <div class="small muted">Cutout #${i + 1}</div>
        ${url ? `<img src="${escHtml(url)}" class="photo-preview" style="object-fit:contain;" />` : `<div class="photo-preview">Optional PNG</div>`}
        <div class="slot-actions">
          <label class="btn-sm" style="cursor:pointer;">
            ${url ? 'Change' : 'Upload PNG'}
            <input type="file" accept="image/png,image/webp" style="display:none;" onchange="uploadSlotFile(event, 'cutout', ${i})" />
          </label>
          ${url ? `<button type="button" class="btn-sm" onclick="openLightbox('${escHtml(url)}')">Preview</button>` : ''}
        </div>
      `;
      cGrid.appendChild(slot);
    }
  }

  window.updateCaption = (i, val) => {
    if (!builderPhotos[i]) builderPhotos[i] = { url: '', caption: '' };
    builderPhotos[i].caption = val;
  };

  window.openLightbox = (url) => {
    document.getElementById('lightboxImg').src = url;
    document.getElementById('lightbox').classList.remove('hidden');
  };

  window.restorePrevPhoto = (i) => {
    const prev = builderPhotoHistory[i];
    if (!prev) return;
    const current = builderPhotos[i]?.url || '';
    builderPhotos[i] = { ...(builderPhotos[i] || {}), url: prev };
    builderPhotoHistory[i] = current;
    renderMediaSlots();
  };

  function compressImage(file, keepPng = false) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxDim = 1500;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        c.getContext('2d').drawImage(img, 0, 0, width, height);
        const mime = keepPng ? 'image/png' : 'image/jpeg';
        const dataUrl = c.toDataURL(mime, 0.84);
        resolve({ base64Data: dataUrl.split(',')[1], contentType: mime });
      };
      img.onerror = reject;
      img.src = url;
    });
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  window.uploadSlotFile = async (e, type, index) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const { base64Data, contentType } = await compressImage(file, type === 'cutout');
      const { url } = await api('/api/upload', {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, contentType, base64Data, folder: type + 's' })
      });
      if (type === 'photo') {
        if (builderPhotos[index]?.url) builderPhotoHistory[index] = builderPhotos[index].url;
        builderPhotos[index] = { ...(builderPhotos[index] || {}), url };
      } else {
        builderCutouts[index] = url;
      }
      renderMediaSlots();
    } catch (err) {
      alert('Upload failed: ' + err.message);
    }
  };

  document.getElementById('wMusicFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 3.5 * 1024 * 1024) {
      document.getElementById('wMusicStatus').textContent = 'Audio must be under 3.5 MB.';
      return;
    }
    document.getElementById('wMusicStatus').textContent = 'Uploading music...';
    try {
      const base64Data = await fileToBase64(file);
      const { url } = await api('/api/upload', {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, contentType: file.type || 'audio/mpeg', base64Data, folder: 'music' })
      });
      builderMusicUrl = url;
      document.getElementById('wMusicStatus').textContent = 'Uploaded: ' + file.name;
    } catch (err) {
      document.getElementById('wMusicStatus').textContent = 'Upload failed: ' + err.message;
    }
  });

  function resetBuilder() {
    document.getElementById('editWishId').value = '';
    document.getElementById('builderHeading').textContent = 'Create Birthday Wish';
    document.getElementById('wishForm').reset();
    document.getElementById('builderError').classList.add('hidden');
    builderPhotos = [];
    builderPhotoHistory = {};
    builderCutouts = [];
    builderMusicUrl = '';
    document.getElementById('wMusicStatus').textContent = '';
    renderMediaSlots();
  }

  window.editWish = (id) => {
    const w = wishesCache.find(x => x.id === id);
    if (!w) return;
    document.getElementById('editWishId').value = w.id;
    document.getElementById('builderHeading').textContent = `Edit Wish: ${w.recipient_name}`;
    document.getElementById('wRecipient').value = w.recipient_name;
    document.getElementById('wSlug').value = w.slug;
    document.getElementById('wPasscode').value = '';
    document.getElementById('wTemplate').value = w.template_slug;
    document.getElementById('wBirthdate').value = (w.birthdate || '').slice(0, 16);
    document.getElementById('wCurtainTime').value = (w.curtain_open_iso || '').slice(0, 16);
    document.getElementById('wAccent').value = w.theme_config?.accent || '#38bdf8';
    document.getElementById('wSecondary').value = w.theme_config?.secondary || '#818cf8';
    document.getElementById('wLetterGreeting').value = w.content_config?.letterGreeting || '';
    document.getElementById('wLetterBody').value = w.content_config?.letterBody || '';
    document.getElementById('wLetterSign').value = w.content_config?.letterSign || '';
    document.getElementById('wFinaleTitle').value = w.content_config?.finaleTitle || '';

    builderPhotos = w.media_config?.photos || [];
    builderPhotoHistory = w.media_config?.photoHistory || {};
    builderCutouts = w.media_config?.cutouts || [];
    builderMusicUrl = w.media_config?.musicUrl || '';
    document.getElementById('wMusicStatus').textContent = builderMusicUrl ? 'Music attached' : '';
    document.getElementById('builderError').classList.add('hidden');
    renderMediaSlots();
    document.querySelector('[data-tab="builder"]').click();
  };

  document.getElementById('wishForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('builderError');
    errBox.classList.add('hidden');
    const saveBtn = document.getElementById('saveWishBtn');
    saveBtn.disabled = true;

    const id = document.getElementById('editWishId').value;
    const payload = {
      id: id || undefined,
      recipient_name: document.getElementById('wRecipient').value.trim(),
      slug: document.getElementById('wSlug').value.trim(),
      passcode: document.getElementById('wPasscode').value,
      template_slug: document.getElementById('wTemplate').value,
      birthdate: document.getElementById('wBirthdate').value || '2005-01-01T00:00:00',
      curtain_open_iso: document.getElementById('wCurtainTime').value || new Date().toISOString(),
      theme_config: {
        accent: document.getElementById('wAccent').value,
        secondary: document.getElementById('wSecondary').value,
        bg: '#020617'
      },
      content_config: {
        letterGreeting: document.getElementById('wLetterGreeting').value,
        letterBody: document.getElementById('wLetterBody').value,
        letterSign: document.getElementById('wLetterSign').value,
        finaleTitle: document.getElementById('wFinaleTitle').value
      },
      media_config: {
        photos: builderPhotos,
        photoHistory: builderPhotoHistory,
        cutouts: builderCutouts,
        musicUrl: builderMusicUrl
      }
    };

    try {
      await api('/api/wishes', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      await loadWishes();
      document.querySelector('[data-tab="wishes"]').click();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      saveBtn.disabled = false;
    }
  });

  document.getElementById('templateForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('tName').value,
          slug: document.getElementById('tSlug').value,
          description: document.getElementById('tDesc').value,
          manifest: {
            minPhotos: 1,
            maxPhotos: Number(document.getElementById('tMaxPhotos').value),
            cutouts: Number(document.getElementById('tCutouts').value),
            hasMusic: true,
            hasLetter: true
          },
          html_template: document.getElementById('tHtml').value
        })
      });
      e.target.reset();
      loadTemplates();
      alert('Template uploaded!');
    } catch (err) {
      alert(err.message);
    }
  });

  async function loadUsers() {
    const { users } = await api('/api/users');
    document.getElementById('usersTableBody').innerHTML = users.map(u => `
      <tr>
        <td>${escHtml(u.full_name)}</td>
        <td>${escHtml(u.email)}</td>
        <td><span class="role-pill">${escHtml(u.role)}</span></td>
        <td style="display:flex;gap:6px;">
          <button class="btn-sm" onclick="resetUserPass('${u.id}')">Reset Pass</button>
          ${u.id !== currentUser.id ? `<button class="btn-sm btn-danger" onclick="deleteUser('${u.id}')">Delete</button>` : ''}
        </td>
      </tr>
    `).join('');
  }

  document.getElementById('addUserForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          full_name: document.getElementById('uName').value,
          email: document.getElementById('uEmail').value,
          password: document.getElementById('uPass').value,
          role: document.getElementById('uRole').value
        })
      });
      e.target.reset();
      loadUsers();
    } catch (err) {
      alert(err.message);
    }
  });

  window.resetUserPass = async (id) => {
    const np = prompt('Enter new password (min 6 characters):');
    if (!np || np.length < 6) return;
    try {
      await api('/api/users', { method: 'PATCH', body: JSON.stringify({ id, new_password: np }) });
      alert('Password updated.');
    } catch (err) {
      alert(err.message);
    }
  };

  window.deleteUser = async (id) => {
    if (!confirm('Delete this user?')) return;
    try {
      await api(`/api/users?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      loadUsers();
    } catch (err) {
      alert(err.message);
    }
  };

  document.getElementById('changePassForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('cpMsg');
    msg.classList.add('hidden');
    try {
      await api('/api/auth?action=change-password', {
        method: 'POST',
        body: JSON.stringify({
          action: 'change-password',
          current_password: document.getElementById('cpCurrent').value,
          new_password: document.getElementById('cpNew').value
        })
      });
      msg.textContent = 'Password updated successfully!';
      msg.classList.remove('hidden');
      e.target.reset();
    } catch (err) {
      alert(err.message);
    }
  });
}

// =========================================================================
// RECIPIENT BIRTHDAY WISH EXPERIENCE (/:slug)
// =========================================================================
function initWishApp(slug) {
  document.title = 'A Special Birthday Wish ✨';
  document.getElementById('view-wish').classList.remove('hidden');

  const canvas = document.getElementById('skyCanvas');
  const ctx = canvas.getContext('2d');
  let stars = [];
  let particles = [];

  function resizeSky() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    stars = Array.from({ length: 130 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: Math.random() * 1.8 + 0.4,
      a: Math.random()
    }));
  }
  window.addEventListener('resize', resizeSky);
  resizeSky();

  function launchFirework(x, y) {
    const colors = ['#38bdf8', '#818cf8', '#f472b6', '#fbbf24', '#34d399'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    for (let i = 0; i < 36; i++) {
      const angle = (Math.PI * 2 * i) / 36;
      const speed = Math.random() * 3.8 + 1.5;
      particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color });
    }
  }

  function celebrateFireworks(bursts = 4) {
    for (let i = 0; i < bursts; i++) {
      setTimeout(() => {
        launchFirework(canvas.width * (0.2 + Math.random() * 0.6), canvas.height * (0.18 + Math.random() * 0.35));
      }, i * 320);
    }
  }

  (function animateSky() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of stars) {
      s.a += 0.015;
      ctx.fillStyle = `rgba(255,255,255,${0.25 + Math.abs(Math.sin(s.a)) * 0.75})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      p.life -= 0.018;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(animateSky);
  })();

  (async function loadMeta() {
    try {
      const res = await fetch(`/api/public-wish?slug=${encodeURIComponent(slug)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Not found');
      document.getElementById('vaultName').textContent = `For ${data.meta.recipient_name} ✨`;
      if (data.meta.theme_config?.accent) document.documentElement.style.setProperty('--accent', data.meta.theme_config.accent);
      if (data.meta.theme_config?.secondary) document.documentElement.style.setProperty('--secondary', data.meta.theme_config.secondary);
    } catch {
      document.getElementById('vaultName').textContent = 'Wish Not Found';
      document.getElementById('passcodeForm').classList.add('hidden');
    }
  })();

  document.getElementById('passcodeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('vaultError');
    errEl.classList.add('hidden');
    const passcode = document.getElementById('passcodeInput').value;
    try {
      const res = await fetch('/api/public-wish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, passcode })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid passcode');
      startExperience(data.wish);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });

  function startExperience(wish) {
    window.__WISH_DATA__ = wish;
    if (wish.custom_html) {
      document.open();
      document.write(wish.custom_html);
      document.close();
      return;
    }

    if (wish.template_slug === 'polaroid-scrapbook-10') {
      document.body.classList.add('polaroid-mode');
    }

    document.getElementById('vaultStage').classList.add('hidden');
    const curtainStage = document.getElementById('curtainStage');
    curtainStage.classList.remove('hidden');

    const unlockTime = new Date(wish.curtain_open_iso || Date.now()).getTime();
    const openBtn = document.getElementById('openCurtainBtn');
    const timerEl = document.getElementById('countdownTimer');

    const updateTimer = () => {
      const diff = unlockTime - Date.now();
      if (diff <= 0) {
        timerEl.textContent = 'It is time! ✨';
        openBtn.classList.remove('hidden');
        return true;
      }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      timerEl.textContent = `${h}h ${m}m ${s}s`;
      return false;
    };
    if (!updateTimer()) {
      const iv = setInterval(() => { if (updateTimer()) clearInterval(iv); }, 500);
    }

    openBtn.addEventListener('click', () => {
      curtainStage.classList.add('open');
      document.getElementById('celebrationMain').classList.remove('hidden');
      celebrateFireworks(5);
      setTimeout(() => curtainStage.classList.add('hidden'), 1500);
      renderWishContent(wish);
    });
  }

  function renderWishContent(wish) {
    document.getElementById('heroName').textContent = wish.recipient_name;

    const birth = new Date(wish.birthdate || '2005-01-01T00:00:00').getTime();
    const tickAge = () => {
      const sec = Math.max(0, Math.floor((Date.now() - birth) / 1000));
      const yrs = Math.floor(sec / 31557600);
      const days = Math.floor((sec % 31557600) / 86400);
      const hrs = Math.floor((sec % 86400) / 3600);
      const mins = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      document.getElementById('ageCounter').textContent = `${yrs}y • ${days}d • ${hrs}h • ${mins}m • ${s}s of Shining Bright`;
    };
    tickAge();
    setInterval(tickAge, 1000);

    if (wish.media_config?.musicUrl) {
      const dock = document.getElementById('musicDock');
      const audio = document.getElementById('bgAudio');
      const btn = document.getElementById('musicToggleBtn');
      dock.style.display = 'block';
      audio.src = wish.media_config.musicUrl;
      audio.play().then(() => { btn.textContent = '⏸ Pause Music'; }).catch(() => {});
      btn.addEventListener('click', () => {
        if (audio.paused) { audio.play(); btn.textContent = '⏸ Pause Music'; }
        else { audio.pause(); btn.textContent = '🎵 Play Music'; }
      });
    }

    const row = document.getElementById('candlesRow');
    row.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const c = document.createElement('div');
      c.className = 'candle';
      c.innerHTML = '<div class="flame"></div>';
      c.addEventListener('click', () => { c.classList.add('out'); checkCandles(); });
      row.appendChild(c);
    }

    document.getElementById('micBlowBtn').addEventListener('click', async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const actx = new (window.AudioContext || window.webkitAudioContext)();
        const analyser = actx.createAnalyser();
        actx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        document.getElementById('cakeStatus').textContent = 'Listening... blow into your mic!';
        const check = () => {
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((a, b) => a + b, 0) / data.length;
          if (avg > 42) {
            document.querySelectorAll('.candle').forEach(c => c.classList.add('out'));
            checkCandles();
            stream.getTracks().forEach(t => t.stop());
            return;
          }
          requestAnimationFrame(check);
        };
        check();
      } catch {
        document.getElementById('cakeStatus').textContent = 'Mic blocked — tap each candle to blow it out!';
      }
    });

    const cutouts = (wish.media_config?.cutouts || []).filter(Boolean);
    if (cutouts.length) {
      const anims = ['cutout-comet', 'cutout-crown', 'cutout-ribbon'];
      const sec = document.getElementById('cutoutsSection');
      sec.classList.remove('hidden');
      sec.innerHTML = cutouts.map((url, idx) => `<img src="${url}" class="${anims[idx % anims.length]}" alt="Cutout" />`).join('');
    }

    const photos = (wish.media_config?.photos || []).filter(p => p && p.url);
    document.getElementById('photoGallery').innerHTML = photos.map(p => `
      <div class="photo-card">
        <img src="${p.url}" alt="Memory" loading="lazy" />
        ${p.caption ? `<p>${escHtml(p.caption)}</p>` : ''}
      </div>
    `).join('');

    document.getElementById('letterGreeting').textContent = wish.content_config?.letterGreeting || `Dearest ${wish.recipient_name},`;
    document.getElementById('letterBody').textContent = wish.content_config?.letterBody || 'Wishing you the most magical birthday filled with joy and laughter!';
    document.getElementById('letterSign').textContent = wish.content_config?.letterSign || 'With love ✨';
    document.getElementById('finaleTitle').textContent = wish.content_config?.finaleTitle || `Happy Birthday ${wish.recipient_name} 👑`;

    document.getElementById('waxSeal').addEventListener('click', () => {
      document.getElementById('waxSeal').classList.add('hidden');
      document.getElementById('letterPaper').classList.remove('hidden');
      celebrateFireworks(3);
    });
  }

  function checkCandles() {
    const remaining = document.querySelectorAll('.candle:not(.out)').length;
    if (remaining === 0) {
      document.getElementById('cakeStatus').textContent = '🎉 All candles blown out! May your wish come true!';
      celebrateFireworks(6);
    }
  }
}
