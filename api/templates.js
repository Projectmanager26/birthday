const {
  getSupabaseAdmin, getQueryParams, getJsonBody, sendJson, requireAuth
} = require('./_lib/security');

const BUILTIN_TEMPLATES = [
  {
    slug: 'velvet-theater-gala',
    name: 'Velvet Theater Gala (Classic Curtain)',
    description: 'Classic midnight theater stage with smooth-opening curtains, starfield & moon, fireworks, candle-blowing cake, unlimited photos, 3D models & sealed letter.',
    manifest: { allowUnlimitedPhotos: true, allow3DModels: true, hasMusic: true, hasLetter: true },
    is_builtin: true
  },
  {
    slug: 'cosmic-moon-3d',
    name: 'Cosmic Moon Gala 3D',
    description: 'Deep space neon sky with moon glow, fireworks, interactive candle cake, unlimited photos, 3D models & sealed letter.',
    manifest: { allowUnlimitedPhotos: true, allow3DModels: true, hasMusic: true, hasLetter: true },
    is_builtin: true
  },
  {
    slug: 'polaroid-scrapbook',
    name: 'Polaroid Scrapbook Gallery',
    description: 'Tilted Polaroid memory cards with unlimited photos, 3D keepsake models, floating cutouts & sealed letter.',
    manifest: { allowUnlimitedPhotos: true, allow3DModels: true, hasMusic: true, hasLetter: true },
    is_builtin: true
  },
  {
    slug: 'royal-velvet-gold',
    name: 'Royal Velvet & Gold',
    description: 'Rich crimson & champagne gold celebration stage with unlimited photos, 3D models & sealed letter.',
    manifest: { allowUnlimitedPhotos: true, allow3DModels: true, hasMusic: true, hasLetter: true },
    is_builtin: true
  }
];

module.exports = async function handler(req, res) {
  try {
    const supabase = getSupabaseAdmin();
    const query = getQueryParams(req);

    await supabase.from('templates').upsert(BUILTIN_TEMPLATES, { onConflict: 'slug', ignoreDuplicates: true });

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('templates')
        .select('id, slug, name, description, manifest, html_template, is_builtin, created_at')
        .order('is_builtin', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) return sendJson(res, 500, { error: error.message });
      return sendJson(res, 200, { templates: data || [] });
    }

    const sessionUser = requireAuth(req, res);
    if (!sessionUser) return;
    if (sessionUser.role !== 'super_admin') {
      return sendJson(res, 403, { error: 'Only Super Admin can manage templates.' });
    }

    if (req.method === 'POST') {
      const body = await getJsonBody(req);
      const { slug, name, description, manifest, html_template } = body;
      if (!slug || !name) return sendJson(res, 400, { error: 'Template slug and name are required.' });
      const cleanSlug = String(slug).trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
      const { data, error } = await supabase
        .from('templates')
        .insert({
          slug: cleanSlug,
          name: String(name).trim(),
          description: description || '',
          manifest: manifest || { allowUnlimitedPhotos: true, allow3DModels: true, hasMusic: true, hasLetter: true },
          html_template: html_template || null,
          is_builtin: false,
          created_by: sessionUser.id
        })
        .select()
        .single();
      if (error) return sendJson(res, 400, { error: error.message });
      return sendJson(res, 201, { template: data });
    }

    if (req.method === 'PATCH') {
      const body = await getJsonBody(req);
      const { id, name, description, manifest, html_template } = body;
      if (!id) return sendJson(res, 400, { error: 'Template ID is required.' });
      const updates = {};
      if (name) updates.name = String(name).trim();
      if (description !== undefined) updates.description = description;
      if (manifest) updates.manifest = manifest;
      if (html_template !== undefined) updates.html_template = html_template || null;

      const { data, error } = await supabase.from('templates').update(updates).eq('id', id).select().single();
      if (error) return sendJson(res, 400, { error: error.message });
      return sendJson(res, 200, { template: data });
    }

    if (req.method === 'DELETE') {
      const id = query.id;
      if (!id) return sendJson(res, 400, { error: 'Template id required.' });
      const { error } = await supabase.from('templates').delete().eq('id', id).eq('is_builtin', false);
      if (error) return sendJson(res, 500, { error: error.message });
      return sendJson(res, 200, { success: true });
    }

    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
};
