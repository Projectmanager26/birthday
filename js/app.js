const urlParams = new URLSearchParams(window.location.search);
const isPreviewEmbed = urlParams.get('preview') === '1';
const rawPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();

function escHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

window.openLightbox = (url) => {
  if (!url) return;
  document.getElementById('lightboxImg').src = url;
  document.getElementById('lightbox').classList.remove('hidden');
};

if (isPreviewEmbed) {
  initPreviewFrame();
} else if (!rawPath) {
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

function initAdminApp() {
  document.title = 'Celestial Wish — Studio Dashboard';
  let token = localStorage.getItem('cw_token') || null;
  let currentUser = JSON.parse(localStorage.getItem('cw_user') || 'null');
  let templatesCache = [];
  let wishesCache = [];

  let builderPhotos = [];
  let builderCutouts = [];
  let builderModels3d = [];
  let builderMusicUrl = '';

  function collectDraftWish(replayCurtain = false) {
    return {
      slug: document.getElementById('wSlug').value.trim() || 'preview',
      recipient_name: document.getElementById('wRecipient').value.trim() || 'Birthday Star',
      birthdate: document.getElementById('wBirthdate').value || '2005-01-01T00:00:00',
      curtain_open_iso: document.getElementById('wCurtainTime').value || new Date().toISOString(),
      template_slug: document.getElementById('wTemplate').value || 'velvet-theater-gala',
      theme_config: {
        accent: document.getElementById('wAccent').value || '#38bdf8',
        secondary: document.getElementById('wSecondary').value || '#818cf8',
        bg: '#020617'
      },
      content_config: {
        vaultBadge: document.getElementById('txtVaultBadge').value.trim(),
        vaultSubtitle: document.getElementById('txtVaultSubtitle').value.trim(),
        vaultPlaceholder: document.getElementById('txtVaultPlaceholder').value.trim(),
        vaultBtn: document.getElementById('txtVaultBtn').value.trim(),
        curtainBadge: document.getElementById('txtCurtainBadge').value.trim(),
        curtainHeading: document.getElementById('txtCurtainHeading').value.trim(),
        curtainReady: document.getElementById('txtCurtainReady').value.trim(),
        curtainBtn: document.getElementById('txtCurtainBtn').value.trim(),
        heroBadge: document.getElementById('txtHeroBadge').value.trim(),
        ageSuffix: document.getElementById('txtAgeSuffix').value.trim(),
        cakeHeading: document.getElementById('txtCakeHeading').value.trim(),
        cakeSub: document.getElementById('txtCakeSub').value.trim(),
        micBtn: document.getElementById('txtMicBtn').value.trim(),
        cakeDone: document.getElementById('txtCakeDone').value.trim(),
        models3dHeading: document.getElementById('txt3dHeading').value.trim(),
        models3dSub: document.getElementById('txt3dSub').value.trim(),
        galleryHeading: document.getElementById('txtGalleryHeading').value.trim(),
        letterHeading: document.getElementById('txtLetterHeading').value.trim(),
        sealText: document.getElementById('txtSealText').value.trim(),
        letterGreeting: document.getElementById('wLetterGreeting').value,
        letterBody: document.getElementById('wLetterBody').value,
        letterSign: document.getElementById('wLetterSign').value,
        finaleTitle: document.getElementById('wFinaleTitle').value
      },
      media_config: {
        photos: builderPhotos.filter(p => p && p.url),
        cutouts: builderCutouts.filter(Boolean),
        models3d: builderModels3d.filter(m => m && m.url),
        musicUrl: builderMusicUrl,
        musicTitle: document.getElementById('wMusicTitle').value.trim()
      },
      _replayCurtain: replayCurtain
    };
  }

  function pushLivePreview(replayCurtain = false) {
    const draft = collectDraftWish(replayCurtain);
    const frame = document.getElementById('livePreviewFrame');
    if (frame && frame.contentWindow) {
      frame.contentWindow.postMessage({ type: 'CW_PREVIEW_UPDATE', wish: draft }, '*');
    }
    const modal = document.getElementById('fullPreviewModal');
    const modalFrame = document.getElementById('fullPreviewFrame');
    if (modal && !modal.classList.contains('hidden') && modalFrame.contentWindow) {
      modalFrame.contentWindow.postMessage({ type: 'CW_PREVIEW_UPDATE', wish: draft }, '*');
    }
  }

  function setupLivePreviewControls() {
    const liveFrame = document.getElementById('livePreviewFrame');
    liveFrame.src = '/?preview=1';
    liveFrame.addEventListener('load', () => pushLivePreview(false));

    document.getElementById('wishForm').addEventListener('input', () => pushLivePreview(false));
    document.getElementById('wishForm').addEventListener('change', () => pushLivePreview(false));

    document.getElementById('previewReplayCurtainBtn').addEventListener('click', () => {
      pushLivePreview(true);
    });

    document.getElementById('openFullPreviewBtn').addEventListener('click', () => {
      const modal = document.getElementById('fullPreviewModal');
      const modalFrame = document.getElementById('fullPreviewFrame');
      modal.classList.remove('hidden');
      modalFrame.src = '/?preview=1';
      modalFrame.onload = () => pushLivePreview(true);
    });

    document.getElementById('modalReplayCurtainBtn').addEventListener('click', () => {
      const modalFrame = document.getElementById('fullPreviewFrame');
      if (modalFrame.contentWindow) {
        modalFrame.contentWindow.postMessage({ type: 'CW_PREVIEW_UPDATE', wish: collectDraftWish(true) }, '*');
      }
    });

    document.getElementById('closeFullPreviewBtn').addEventListener('click', () => {
      document.getElementById('fullPreviewModal').classList.add('hidden');
    });

    document.getElementById('previewExpandBtn').addEventListener('click', () => {
      document.getElementById('openFullPreviewBtn').click();
    });
  }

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

  async function uploadFileToStorage(file, folder) {
    const signRes = await api('/api/upload', {
      method: 'POST',
      body: JSON.stringify({
        action: 'sign',
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        folder
      })
    });

    const putRes = await fetch(signRes.signedUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'true'
      },
      body: file
    });

    if (!putRes.ok) {
      throw new Error(`Storage upload failed (${putRes.status})`);
    }
    return signRes.publicUrl;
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

    setupLivePreviewControls();
    await Promise.all([loadTemplates(), loadWishes()]);
    if (currentUser.role !== 'user') loadUsers();
  }

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.remove('hidden');
      if (btn.dataset.tab === 'builder') pushLivePreview(false);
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
      <div class="card-section" style="margin:0;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
        <div>
          <div class="brand-badge">${t.is_builtin ? 'BUILT-IN' : 'CUSTOM'}</div>
          <h3>${escHtml(t.name)}</h3>
          <p class="muted small">Slug: <code>${escHtml(t.slug)}</code></p>
          <p class="muted small" style="margin-top:6px;">${escHtml(t.description || '')}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn-sm" onclick="editTemplate('${t.id}')">Edit</button>
          ${!t.is_builtin ? `<button type="button" class="btn-sm btn-danger" onclick="deleteTemplate('${t.id}')">Delete</button>` : ''}
        </div>
      </div>
    `).join('');
  }

  window.editTemplate = (id) => {
    const t = templatesCache.find(x => x.id === id);
    if (!t) return;
    document.getElementById('editTplId').value = t.id;
    document.getElementById('tplFormHeading').textContent = `Edit Template: ${t.name}`;
    document.getElementById('tName').value = t.name;
    document.getElementById('tSlug').value = t.slug;
    document.getElementById('tSlug').disabled = true;
    document.getElementById('tDesc').value = t.description || '';
    document.getElementById('tHtml').value = t.html_template || '';
    document.getElementById('cancelTplEditBtn').classList.remove('hidden');
  };

  document.getElementById('cancelTplEditBtn').addEventListener('click', () => {
    document.getElementById('editTplId').value = '';
    document.getElementById('tplFormHeading').textContent = 'Add New Template';
    document.getElementById('templateForm').reset();
    document.getElementById('tSlug').disabled = false;
    document.getElementById('cancelTplEditBtn').classList.add('hidden');
  });

  window.deleteTemplate = async (id) => {
    if (!confirm('Delete this custom template?')) return;
    try {
      await api(`/api/templates?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      loadTemplates();
    } catch (err) {
      alert(err.message);
    }
  };

  document.getElementById('templateForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('editTplId').value;
    try {
      await api('/api/templates', {
        method: editId ? 'PATCH' : 'POST',
        body: JSON.stringify({
          id: editId || undefined,
          name: document.getElementById('tName').value,
          slug: document.getElementById('tSlug').value,
          description: document.getElementById('tDesc').value,
          manifest: { allowUnlimitedPhotos: true, allow3DModels: true, hasMusic: true, hasLetter: true },
          html_template: document.getElementById('tHtml').value
        })
      });
      document.getElementById('cancelTplEditBtn').click();
      await loadTemplates();
      alert('Template saved!');
    } catch (err) {
      alert(err.message);
    }
  });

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

  function renderMediaBuilders() {
    document.getElementById('photoTotalCount').textContent = builderPhotos.length;
    const pGrid = document.getElementById('photoSlotsGrid');
    if (!builderPhotos.length) {
      pGrid.innerHTML = `<div class="muted small" style="grid-column:1/-1;padding:8px 0;">No photos added yet. Use <strong>Multi-Upload Photos</strong> to add unlimited photos.</div>`;
    } else {
      pGrid.innerHTML = builderPhotos.map((item, i) => `
        <div class="photo-slot">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="small muted">Photo #${i + 1}</span>
            <div style="display:flex;gap:4px;">
              ${i > 0 ? `<button type="button" class="btn-sm" onclick="movePhoto(${i}, -1)">←</button>` : ''}
              ${i < builderPhotos.length - 1 ? `<button type="button" class="btn-sm" onclick="movePhoto(${i}, 1)">→</button>` : ''}
              <button type="button" class="btn-sm btn-danger" onclick="removePhoto(${i})">✕</button>
            </div>
          </div>
          ${item.url ? `<img src="${escHtml(item.url)}" class="photo-preview" />` : `<div class="photo-preview">Empty slot</div>`}
          <input type="text" placeholder="Caption..." value="${escHtml(item.caption || '')}" oninput="updatePhotoCaption(${i}, this.value)" />
          <div class="slot-actions">
            <label class="btn-sm" style="cursor:pointer;">
              ${item.url ? 'Replace' : 'Upload'}
              <input type="file" accept="image/*" style="display:none;" onchange="replacePhotoFile(event, ${i})" />
            </label>
            ${item.url ? `<button type="button" class="btn-sm" onclick="openLightbox('${escHtml(item.url)}')">Preview</button>` : ''}
          </div>
        </div>
      `).join('');
    }

    const mGrid = document.getElementById('models3dGrid');
    if (!builderModels3d.length) {
      mGrid.innerHTML = `<div class="muted small" style="grid-column:1/-1;padding:8px 0;">No 3D models uploaded yet. Upload <code>.glb</code> or <code>.gltf</code> files.</div>`;
    } else {
      mGrid.innerHTML = builderModels3d.map((m, i) => `
        <div class="photo-slot">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="small muted">3D Model #${i + 1}</span>
            <button type="button" class="btn-sm btn-danger" onclick="remove3dModel(${i})">✕</button>
          </div>
          <model-viewer src="${escHtml(m.url)}" auto-rotate camera-controls style="width:100%;height:130px;background:#1e293b;border-radius:8px;"></model-viewer>
          <input type="text" placeholder="3D Model Label..." value="${escHtml(m.label || '')}" oninput="update3dLabel(${i}, this.value)" />
        </div>
      `).join('');
    }

    document.getElementById('cutoutTotalCount').textContent = builderCutouts.length;
    const cGrid = document.getElementById('cutoutSlotsGrid');
    if (!builderCutouts.length) {
      cGrid.innerHTML = `<div class="muted small" style="grid-column:1/-1;padding:8px 0;">No cutouts uploaded yet.</div>`;
    } else {
      cGrid.innerHTML = builderCutouts.map((url, i) => `
        <div class="photo-slot">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="small muted">Cutout #${i + 1}</span>
            <button type="button" class="btn-sm btn-danger" onclick="removeCutout(${i})">✕</button>
          </div>
          <img src="${escHtml(url)}" class="photo-preview" style="object-fit:contain;" />
          <div class="slot-actions">
            <button type="button" class="btn-sm" onclick="openLightbox('${escHtml(url)}')">Preview</button>
          </div>
        </div>
      `).join('');
    }
    pushLivePreview(false);
  }

  document.getElementById('addPhotoSlotBtn').addEventListener('click', () => {
    builderPhotos.push({ url: '', caption: '' });
    renderMediaBuilders();
  });

  window.updatePhotoCaption = (i, val) => { if (builderPhotos[i]) { builderPhotos[i].caption = val; pushLivePreview(false); } };
  window.removePhoto = (i) => { builderPhotos.splice(i, 1); renderMediaBuilders(); };
  window.movePhoto = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= builderPhotos.length) return;
    [builderPhotos[i], builderPhotos[j]] = [builderPhotos[j], builderPhotos[i]];
    renderMediaBuilders();
  };

  window.replacePhotoFile = async (e, i) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const url = await uploadFileToStorage(file, 'photos');
      builderPhotos[i] = { ...(builderPhotos[i] || {}), url };
      renderMediaBuilders();
    } catch (err) {
      alert('Photo upload failed: ' + err.message);
    }
  };

  document.getElementById('bulkPhotoInput').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    for (const file of files) {
      try {
        const url = await uploadFileToStorage(file, 'photos');
        builderPhotos.push({ url, caption: '' });
        renderMediaBuilders();
      } catch (err) {
        alert(`Failed to upload ${file.name}: ${err.message}`);
      }
    }
    e.target.value = '';
  });

  window.update3dLabel = (i, val) => { if (builderModels3d[i]) { builderModels3d[i].label = val; pushLivePreview(false); } };
  window.remove3dModel = (i) => { builderModels3d.splice(i, 1); renderMediaBuilders(); };

  document.getElementById('bulk3dInput').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    for (const file of files) {
      try {
        const url = await uploadFileToStorage(file, 'models3d');
        const cleanLabel = file.name.replace(/\.(glb|gltf)$/i, '').replace(/[_-]+/g, ' ');
        builderModels3d.push({ url, label: cleanLabel });
        renderMediaBuilders();
      } catch (err) {
        alert(`Failed to upload 3D model ${file.name}: ${err.message}`);
      }
    }
    e.target.value = '';
  });

  window.removeCutout = (i) => { builderCutouts.splice(i, 1); renderMediaBuilders(); };

  document.getElementById('bulkCutoutInput').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    for (const file of files) {
      try {
        const url = await uploadFileToStorage(file, 'cutouts');
        builderCutouts.push(url);
        renderMediaBuilders();
      } catch (err) {
        alert(`Failed to upload cutout ${file.name}: ${err.message}`);
      }
    }
    e.target.value = '';
  });

  function syncMusicPreview() {
    const wrap = document.getElementById('musicPreviewWrap');
    const audio = document.getElementById('builderAudioPreview');
    if (builderMusicUrl) {
      audio.src = builderMusicUrl;
      wrap.classList.remove('hidden');
    } else {
      audio.removeAttribute('src');
      wrap.classList.add('hidden');
    }
    pushLivePreview(false);
  }

  document.getElementById('wMusicFile').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    document.getElementById('wMusicStatus').textContent = 'Uploading audio to storage...';
    try {
      const url = await uploadFileToStorage(file, 'music');
      builderMusicUrl = url;
      document.getElementById('wMusicUrlInput').value = url;
      if (!document.getElementById('wMusicTitle').value) {
        document.getElementById('wMusicTitle').value = file.name.replace(/\.[^/.]+$/, '');
      }
      document.getElementById('wMusicStatus').textContent = 'Uploaded: ' + file.name;
      syncMusicPreview();
    } catch (err) {
      document.getElementById('wMusicStatus').textContent = 'Upload failed: ' + err.message;
    }
  });

  document.getElementById('wMusicUrlInput').addEventListener('input', (e) => {
    builderMusicUrl = e.target.value.trim();
    syncMusicPreview();
  });

  document.getElementById('removeMusicBtn').addEventListener('click', () => {
    builderMusicUrl = '';
    document.getElementById('wMusicUrlInput').value = '';
    document.getElementById('wMusicStatus').textContent = '';
    syncMusicPreview();
  });

  function resetBuilder() {
    document.getElementById('editWishId').value = '';
    document.getElementById('builderHeading').textContent = 'Create Birthday Wish';
    document.getElementById('wishForm').reset();
    document.getElementById('builderError').classList.add('hidden');
    builderPhotos = [];
    builderCutouts = [];
    builderModels3d = [];
    builderMusicUrl = '';
    document.getElementById('wMusicStatus').textContent = '';
    syncMusicPreview();
    renderMediaBuilders();
  }

  window.editWish = (id) => {
    const w = wishesCache.find(x => x.id === id);
    if (!w) return;
    const c = w.content_config || {};
    const m = w.media_config || {};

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

    document.getElementById('txtVaultBadge').value = c.vaultBadge || '';
    document.getElementById('txtVaultSubtitle').value = c.vaultSubtitle || '';
    document.getElementById('txtVaultPlaceholder').value = c.vaultPlaceholder || '';
    document.getElementById('txtVaultBtn').value = c.vaultBtn || '';
    document.getElementById('txtCurtainBadge').value = c.curtainBadge || '';
    document.getElementById('txtCurtainHeading').value = c.curtainHeading || '';
    document.getElementById('txtCurtainReady').value = c.curtainReady || '';
    document.getElementById('txtCurtainBtn').value = c.curtainBtn || '';
    document.getElementById('txtHeroBadge').value = c.heroBadge || '';
    document.getElementById('txtAgeSuffix').value = c.ageSuffix || '';
    document.getElementById('txtCakeHeading').value = c.cakeHeading || '';
    document.getElementById('txtCakeSub').value = c.cakeSub || '';
    document.getElementById('txtMicBtn').value = c.micBtn || '';
    document.getElementById('txtCakeDone').value = c.cakeDone || '';
    document.getElementById('txt3dHeading').value = c.models3dHeading || '';
    document.getElementById('txt3dSub').value = c.models3dSub || '';
    document.getElementById('txtGalleryHeading').value = c.galleryHeading || '';
    document.getElementById('txtLetterHeading').value = c.letterHeading || '';
    document.getElementById('txtSealText').value = c.sealText || '';

    document.getElementById('wLetterGreeting').value = c.letterGreeting || '';
    document.getElementById('wLetterBody').value = c.letterBody || '';
    document.getElementById('wLetterSign').value = c.letterSign || '';
    document.getElementById('wFinaleTitle').value = c.finaleTitle || '';

    builderPhotos = Array.isArray(m.photos) ? [...m.photos] : [];
    builderCutouts = Array.isArray(m.cutouts) ? [...m.cutouts] : [];
    builderModels3d = Array.isArray(m.models3d) ? [...m.models3d] : [];
    builderMusicUrl = m.musicUrl || '';
    document.getElementById('wMusicTitle').value = m.musicTitle || '';
    document.getElementById('wMusicUrlInput').value = builderMusicUrl;
    document.getElementById('wMusicStatus').textContent = builderMusicUrl ? 'Music attached' : '';
    syncMusicPreview();

    document.getElementById('builderError').classList.add('hidden');
    renderMediaBuilders();
    document.querySelector('[data-tab="builder"]').click();
  };

  document.getElementById('wishForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('builderError');
    errBox.classList.add('hidden');
    const saveBtn = document.getElementById('saveWishBtn');
    saveBtn.disabled = true;

    const id = document.getElementById('editWishId').value;
    const draft = collectDraftWish(false);
    const payload = {
      id: id || undefined,
      recipient_name: draft.recipient_name,
      slug: draft.slug,
      passcode: document.getElementById('wPasscode').value,
      template_slug: draft.template_slug,
      birthdate: draft.birthdate,
      curtain_open_iso: draft.curtain_open_iso,
      theme_config: draft.theme_config,
      content_config: draft.content_config,
      media_config: draft.media_config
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

function setupWishStageCore() {
  const wrapper = document.getElementById('view-wish');
  wrapper.classList.remove('hidden');

  const canvas = document.getElementById('skyCanvas');
  const ctx = canvas.getContext('2d');
  let stars = [];
  let particles = [];
  let ageInterval = null;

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

  function applyTheme(wish) {
    document.body.classList.remove('polaroid-mode');
    wrapper.classList.remove('theme-royal', 'theme-theater');
    if (wish.template_slug === 'polaroid-scrapbook') {
      document.body.classList.add('polaroid-mode');
    } else if (wish.template_slug === 'royal-velvet-gold') {
      wrapper.classList.add('theme-royal');
    } else if (wish.template_slug === 'velvet-theater-gala') {
      wrapper.classList.add('theme-theater');
    }
    if (wish.theme_config?.accent) document.documentElement.style.setProperty('--accent', wish.theme_config.accent);
    if (wish.theme_config?.secondary) document.documentElement.style.setProperty('--secondary', wish.theme_config.secondary);
  }

  function openCurtainsAndReveal(wish) {
    const curtainStage = document.getElementById('curtainStage');
    const celebrationMain = document.getElementById('celebrationMain');
    celebrationMain.classList.remove('hidden');
    curtainStage.classList.add('open');
    celebrateFireworks(5);
    renderWishContent(wish);
    setTimeout(() => {
      curtainStage.classList.add('fade-out');
      setTimeout(() => curtainStage.classList.add('hidden'), 600);
    }, 1150);
  }

  function showCurtainStage(wish, skipCountdown = false) {
    applyTheme(wish);
    document.getElementById('vaultStage').classList.add('hidden');

    const curtainStage = document.getElementById('curtainStage');
    curtainStage.classList.remove('hidden', 'open', 'fade-out');

    const c = wish.content_config || {};
    if (c.curtainBadge) document.getElementById('rCurtainBadge').textContent = c.curtainBadge;
    if (c.curtainHeading) document.getElementById('rCurtainHeading').textContent = c.curtainHeading;

    const openBtn = document.getElementById('openCurtainBtn');
    const timerEl = document.getElementById('countdownTimer');
    openBtn.textContent = c.curtainBtn || 'Open Curtains ✨';

    const freshBtn = openBtn.cloneNode(true);
    openBtn.parentNode.replaceChild(freshBtn, openBtn);
    freshBtn.addEventListener('click', () => openCurtainsAndReveal(wish));

    const unlockTime = skipCountdown ? Date.now() - 1000 : new Date(wish.curtain_open_iso || Date.now()).getTime();
    const updateTimer = () => {
      const diff = unlockTime - Date.now();
      if (diff <= 0) {
        timerEl.textContent = c.curtainReady || 'It is time! ✨';
        freshBtn.classList.remove('hidden');
        return true;
      }
      freshBtn.classList.add('hidden');
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      timerEl.textContent = `${h}h ${m}m ${s}s`;
      return false;
    };

    if (!updateTimer()) {
      const iv = setInterval(() => { if (updateTimer()) clearInterval(iv); }, 500);
    }
  }

  function renderWishContent(wish) {
    if (ageInterval) clearInterval(ageInterval);
    const c = wish.content_config || {};
    const m = wish.media_config || {};

    document.getElementById('rHeroBadge').textContent = c.heroBadge || 'HAPPY BIRTHDAY';
    document.getElementById('heroName').textContent = wish.recipient_name;

    const ageSuffix = c.ageSuffix || 'of Shining Bright';
    const birth = new Date(wish.birthdate || '2005-01-01T00:00:00').getTime();
    const tickAge = () => {
      const sec = Math.max(0, Math.floor((Date.now() - birth) / 1000));
      const yrs = Math.floor(sec / 31557600);
      const days = Math.floor((sec % 31557600) / 86400);
      const hrs = Math.floor((sec % 86400) / 3600);
      const mins = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      document.getElementById('ageCounter').textContent = `${yrs}y • ${days}d • ${hrs}h • ${mins}m • ${s}s ${ageSuffix}`;
    };
    tickAge();
    ageInterval = setInterval(tickAge, 1000);

    const dock = document.getElementById('musicDock');
    const audio = document.getElementById('bgAudio');
    if (m.musicUrl) {
      const oldBtn = document.getElementById('musicToggleBtn');
      const btn = oldBtn.cloneNode(true);
      oldBtn.parentNode.replaceChild(btn, oldBtn);
      const label = m.musicTitle ? `🎵 ${m.musicTitle}` : '🎵 Play Music';
      btn.textContent = label;
      dock.style.display = 'block';
      audio.src = m.musicUrl;
      audio.play().then(() => { btn.textContent = `⏸ ${m.musicTitle || 'Pause Music'}`; }).catch(() => {});
      btn.addEventListener('click', () => {
        if (audio.paused) { audio.play(); btn.textContent = `⏸ ${m.musicTitle || 'Pause Music'}`; }
        else { audio.pause(); btn.textContent = label; }
      });
    } else {
      dock.style.display = 'none';
      audio.pause();
    }

    document.getElementById('rCakeHeading').textContent = c.cakeHeading || 'Make a Wish & Blow Out the Candles 🎂';
    document.getElementById('rCakeSub').textContent = c.cakeSub || 'Tap the candles or use your microphone to blow them out!';
    const oldMicBtn = document.getElementById('micBlowBtn');
    const micBtn = oldMicBtn.cloneNode(true);
    oldMicBtn.parentNode.replaceChild(micBtn, oldMicBtn);
    micBtn.textContent = c.micBtn || '🎤 Blow Candles (Mic)';
    const cakeDoneMsg = c.cakeDone || '🎉 All candles blown out! May your wish come true!';
    document.getElementById('cakeStatus').textContent = '';

    const checkCandles = () => {
      const remaining = document.querySelectorAll('.candle:not(.out)').length;
      if (remaining === 0) {
        document.getElementById('cakeStatus').textContent = cakeDoneMsg;
        celebrateFireworks(6);
      }
    };

    const row = document.getElementById('candlesRow');
    row.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const candle = document.createElement('div');
      candle.className = 'candle';
      candle.innerHTML = '<div class="flame"></div>';
      candle.addEventListener('click', () => { candle.classList.add('out'); checkCandles(); });
      row.appendChild(candle);
    }

    micBtn.addEventListener('click', async () => {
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
            document.querySelectorAll('.candle').forEach(x => x.classList.add('out'));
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

    const models = (m.models3d || []).filter(x => x && x.url);
    const sec3d = document.getElementById('models3dSection');
    if (models.length) {
      document.getElementById('r3dHeading').textContent = c.models3dHeading || 'Interactive 3D Keepsakes 🧊';
      document.getElementById('r3dSub').textContent = c.models3dSub || 'Drag to rotate • Pinch or scroll to zoom';
      sec3d.classList.remove('hidden');
      document.getElementById('models3dShowcase').innerHTML = models.map(mod => `
        <div class="model-card">
          <model-viewer src="${escHtml(mod.url)}" auto-rotate camera-controls shadow-intensity="1"></model-viewer>
          ${mod.label ? `<p>${escHtml(mod.label)}</p>` : ''}
        </div>
      `).join('');
    } else {
      sec3d.classList.add('hidden');
    }

    const cutouts = (m.cutouts || []).filter(Boolean);
    const secCut = document.getElementById('cutoutsSection');
    if (cutouts.length) {
      const anims = ['cutout-comet', 'cutout-crown', 'cutout-ribbon'];
      secCut.classList.remove('hidden');
      secCut.innerHTML = cutouts.map((url, idx) => `<img src="${escHtml(url)}" class="${anims[idx % anims.length]}" alt="Cutout" />`).join('');
    } else {
      secCut.classList.add('hidden');
    }

    document.getElementById('rGalleryHeading').textContent = c.galleryHeading || 'Cherished Memories ✨';
    const photos = (m.photos || []).filter(p => p && p.url);
    document.getElementById('photoGallery').innerHTML = photos.map(p => `
      <div class="photo-card" onclick="openLightbox('${escHtml(p.url)}')">
        <img src="${escHtml(p.url)}" alt="Memory" loading="lazy" />
        ${p.caption ? `<p>${escHtml(p.caption)}</p>` : ''}
      </div>
    `).join('');

    document.getElementById('rLetterHeading').textContent = c.letterHeading || 'A Sealed Letter For You 💌';
    const oldSeal = document.getElementById('waxSeal');
    const seal = oldSeal.cloneNode(true);
    oldSeal.parentNode.replaceChild(seal, oldSeal);
    seal.textContent = c.sealText || 'TAP TO OPEN';
    seal.classList.remove('hidden');

    const paper = document.getElementById('letterPaper');
    paper.classList.add('hidden');
    document.getElementById('letterGreeting').textContent = c.letterGreeting || `Dearest ${wish.recipient_name},`;
    document.getElementById('letterBody').textContent = c.letterBody || 'Wishing you the most magical birthday filled with joy and laughter!';
    document.getElementById('letterSign').textContent = c.letterSign || 'With love ✨';
    document.getElementById('finaleTitle').textContent = c.finaleTitle || `Happy Birthday ${wish.recipient_name} 👑`;

    seal.addEventListener('click', () => {
      seal.classList.add('hidden');
      paper.classList.remove('hidden');
      celebrateFireworks(3);
    });
  }

  return { applyTheme, showCurtainStage, openCurtainsAndReveal, renderWishContent };
}

function initPreviewFrame() {
  const stage = setupWishStageCore();
  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || msg.type !== 'CW_PREVIEW_UPDATE') return;
    const wish = msg.wish || {};
    stage.applyTheme(wish);
    document.getElementById('vaultStage').classList.add('hidden');
    document.getElementById('celebrationMain').classList.remove('hidden');
    stage.renderWishContent(wish);
    if (wish._replayCurtain) {
      stage.showCurtainStage(wish, true);
    } else {
      document.getElementById('curtainStage').classList.add('hidden');
    }
  });
}

function initWishApp(slug) {
  document.title = 'A Special Birthday Wish ✨';
  const stage = setupWishStageCore();

  (async function loadMeta() {
    try {
      const res = await fetch(`/api/public-wish?slug=${encodeURIComponent(slug)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Not found');
      const c = data.meta.content_config || {};
      document.getElementById('vaultName').textContent = `For ${data.meta.recipient_name} ✨`;
      if (c.vaultBadge) document.getElementById('rVaultBadge').textContent = c.vaultBadge;
      if (c.vaultSubtitle) document.getElementById('rVaultSub').textContent = c.vaultSubtitle;
      if (c.vaultPlaceholder) document.getElementById('passcodeInput').placeholder = c.vaultPlaceholder;
      if (c.vaultBtn) document.getElementById('rVaultBtn').textContent = c.vaultBtn;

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

      const wish = data.wish;
      window.__WISH_DATA__ = wish;
      if (wish.custom_html) {
        document.open();
        document.write(wish.custom_html);
        document.close();
        return;
      }
      stage.showCurtainStage(wish, false);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });
}
