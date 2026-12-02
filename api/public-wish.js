const {
  getSupabaseAdmin, getQueryParams, getJsonBody, sendJson, verifySecret
} = require('./_lib/security');

module.exports = async function handler(req, res) {
  try {
    const supabase = getSupabaseAdmin();
    const query = getQueryParams(req);

    if (req.method === 'GET') {
      const slug = String(query.slug || '').trim().toLowerCase();
      if (!slug) return sendJson(res, 400, { error: 'Missing wish link.' });
      const { data, error } = await supabase
        .from('wishes')
        .select('slug, recipient_name, curtain_open_iso, theme_config, content_config, is_active')
        .eq('slug', slug)
        .maybeSingle();
      if (error) return sendJson(res, 500, { error: error.message });
      if (!data || !data.is_active) {
        return sendJson(res, 404, { error: 'Birthday wish not found.' });
      }
      return sendJson(res, 200, { meta: data });
    }

    if (req.method === 'POST') {
      const body = await getJsonBody(req);
      const { slug, passcode } = body;
      if (!slug || !passcode) return sendJson(res, 400, { error: 'Slug and passcode are required.' });

      const { data: wish, error } = await supabase
        .from('wishes')
        .select('*')
        .eq('slug', String(slug).trim().toLowerCase())
        .eq('is_active', true)
        .maybeSingle();

      if (error) return sendJson(res, 500, { error: error.message });
      if (!wish) return sendJson(res, 404, { error: 'Wish not found.' });

      if (!verifySecret(String(passcode).trim(), wish.passcode_hash, wish.passcode_salt)) {
        return sendJson(res, 401, { error: 'Incorrect passcode. Please try again.' });
      }

      await supabase
        .from('wishes')
        .update({ views_count: (wish.views_count || 0) + 1 })
        .eq('id', wish.id);

      const { data: tpl } = await supabase
        .from('templates')
        .select('html_template, is_builtin')
        .eq('slug', wish.template_slug)
        .maybeSingle();

      return sendJson(res, 200, {
        wish: {
          slug: wish.slug,
          recipient_name: wish.recipient_name,
          birthdate: wish.birthdate,
          curtain_open_iso: wish.curtain_open_iso,
          template_slug: wish.template_slug,
          theme_config: wish.theme_config,
          content_config: wish.content_config,
          media_config: wish.media_config,
          custom_html: tpl && !tpl.is_builtin ? tpl.html_template : null
        }
      });
    }

    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
};
