const {
  getSupabaseAdmin, getQueryParams, getJsonBody, sendJson, hashSecret, requireAuth
} = require('./_lib/security');

module.exports = async function handler(req, res) {
  const sessionUser = requireAuth(req, res);
  if (!sessionUser) return;

  try {
    const supabase = getSupabaseAdmin();
    const query = getQueryParams(req);

    if (req.method === 'GET') {
      if (sessionUser.role === 'super_admin') {
        const { data, error } = await supabase
          .from('wishes')
          .select('id, slug, recipient_name, birthdate, curtain_open_iso, template_slug, theme_config, content_config, media_config, is_active, views_count, created_by, created_at, updated_at, creator:app_users!wishes_created_by_fkey(full_name, email, role)')
          .order('created_at', { ascending: false });
        if (error) return sendJson(res, 500, { error: error.message });
        return sendJson(res, 200, { wishes: data || [] });
      } else {
        const { data, error } = await supabase
          .from('wishes')
          .select('id, slug, recipient_name, birthdate, curtain_open_iso, template_slug, theme_config, content_config, media_config, is_active, views_count, created_at, updated_at')
          .eq('created_by', sessionUser.id)
          .order('created_at', { ascending: false });
        if (error) return sendJson(res, 500, { error: error.message });
        return sendJson(res, 200, { wishes: data || [] });
      }
    }

    if (req.method === 'POST') {
      const body = await getJsonBody(req);
      const {
        slug, recipient_name, birthdate, curtain_open_iso, passcode,
        template_slug, theme_config, content_config, media_config
      } = body;

      if (!slug || !recipient_name || !passcode) {
        return sendJson(res, 400, { error: 'Custom URL slug, recipient name, and passcode are required.' });
      }
      const cleanSlug = String(slug).trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
      if (['admin', 'api', 'css', 'js', 'index', 'wish'].includes(cleanSlug)) {
        return sendJson(res, 400, { error: 'That URL slug is reserved. Please pick another.' });
      }
      const { hash, salt } = hashSecret(String(passcode).trim());

      const { data, error } = await supabase
        .from('wishes')
        .insert({
          slug: cleanSlug,
          recipient_name: String(recipient_name).trim(),
          birthdate: birthdate || '2005-01-01T00:00:00',
          curtain_open_iso: curtain_open_iso || new Date().toISOString(),
          passcode_hash: hash,
          passcode_salt: salt,
          template_slug: template_slug || 'velvet-theater-gala',
          theme_config: theme_config || { accent: '#38bdf8', secondary: '#818cf8', bg: '#020617' },
          content_config: content_config || {},
          media_config: media_config || { photos: [], cutouts: [], models3d: [], musicUrl: '', musicTitle: '' },
          created_by: sessionUser.id
        })
        .select()
        .single();

      if (error) return sendJson(res, 400, { error: error.message });
      return sendJson(res, 201, { wish: data });
    }

    if (req.method === 'PATCH') {
      const body = await getJsonBody(req);
      const {
        id, slug, recipient_name, birthdate, curtain_open_iso, passcode,
        template_slug, theme_config, content_config, media_config, is_active
      } = body;
      if (!id) return sendJson(res, 400, { error: 'Wish ID is required.' });

      const { data: existing } = await supabase
        .from('wishes')
        .select('created_by')
        .eq('id', id)
        .maybeSingle();
      if (!existing) return sendJson(res, 404, { error: 'Wish not found.' });
      if (sessionUser.role !== 'super_admin' && existing.created_by !== sessionUser.id) {
        return sendJson(res, 403, { error: 'Forbidden: You can only edit your own wishes.' });
      }

      const updates = { updated_at: new Date().toISOString() };
      if (slug) {
        const cleanSlug = String(slug).trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
        if (['admin', 'api', 'css', 'js', 'index', 'wish'].includes(cleanSlug)) {
          return sendJson(res, 400, { error: 'That URL slug is reserved.' });
        }
        updates.slug = cleanSlug;
      }
      if (recipient_name) updates.recipient_name = String(recipient_name).trim();
      if (birthdate !== undefined) updates.birthdate = birthdate;
      if (curtain_open_iso !== undefined) updates.curtain_open_iso = curtain_open_iso;
      if (template_slug) updates.template_slug = template_slug;
      if (theme_config) updates.theme_config = theme_config;
      if (content_config) updates.content_config = content_config;
      if (media_config) updates.media_config = media_config;
      if (typeof is_active === 'boolean') updates.is_active = is_active;
      if (passcode && String(passcode).trim().length > 0) {
        const { hash, salt } = hashSecret(String(passcode).trim());
        updates.passcode_hash = hash;
        updates.passcode_salt = salt;
      }

      const { data, error } = await supabase.from('wishes').update(updates).eq('id', id).select().single();
      if (error) return sendJson(res, 400, { error: error.message });
      return sendJson(res, 200, { wish: data });
    }

    if (req.method === 'DELETE') {
      const id = query.id;
      if (!id) return sendJson(res, 400, { error: 'Wish ID is required.' });
      const { data: existing } = await supabase
        .from('wishes')
        .select('created_by')
        .eq('id', id)
        .maybeSingle();
      if (!existing) return sendJson(res, 404, { error: 'Wish not found.' });
      if (sessionUser.role !== 'super_admin' && existing.created_by !== sessionUser.id) {
        return sendJson(res, 403, { error: 'Forbidden.' });
      }
      const { error } = await supabase.from('wishes').delete().eq('id', id);
      if (error) return sendJson(res, 500, { error: error.message });
      return sendJson(res, 200, { success: true });
    }

    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
};
