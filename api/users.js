const {
  getSupabaseAdmin, getQueryParams, getJsonBody, sendJson, hashSecret, requireAuth
} = require('./_lib/security');

module.exports = async function handler(req, res) {
  const sessionUser = requireAuth(req, res);
  if (!sessionUser) return;

  if (sessionUser.role === 'user') {
    return sendJson(res, 403, { error: 'Forbidden: Users cannot manage accounts.' });
  }

  try {
    const supabase = getSupabaseAdmin();
    const query = getQueryParams(req);

    if (req.method === 'GET') {
      let q = supabase
        .from('app_users')
        .select('id, email, full_name, role, created_by, created_at')
        .order('created_at', { ascending: false });

      if (sessionUser.role === 'admin') {
        q = q.eq('role', 'user').eq('created_by', sessionUser.id);
      }

      const { data, error } = await q;
      if (error) return sendJson(res, 500, { error: error.message });
      return sendJson(res, 200, { users: data || [] });
    }

    if (req.method === 'POST') {
      const body = await getJsonBody(req);
      const { email, full_name, password, role } = body;
      if (!email || !full_name || !password || !role) {
        return sendJson(res, 400, { error: 'Name, email, password, and role are required.' });
      }
      if (String(password).length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }
      if (sessionUser.role === 'admin' && role !== 'user') {
        return sendJson(res, 403, { error: 'Admins can only create User accounts.' });
      }
      if (!['admin', 'user'].includes(role)) {
        return sendJson(res, 400, { error: 'Role must be admin or user.' });
      }
      const { hash, salt } = hashSecret(password);
      const { data, error } = await supabase
        .from('app_users')
        .insert({
          email: String(email).trim().toLowerCase(),
          full_name: String(full_name).trim(),
          role,
          password_hash: hash,
          password_salt: salt,
          created_by: sessionUser.id
        })
        .select('id, email, full_name, role, created_at')
        .single();
      if (error) return sendJson(res, 400, { error: error.message });
      return sendJson(res, 201, { user: data });
    }

    if (req.method === 'PATCH') {
      const body = await getJsonBody(req);
      const { id, new_password } = body;
      if (!id || !new_password || String(new_password).length < 6) {
        return sendJson(res, 400, { error: 'User ID and new password (min 6 chars) are required.' });
      }
      if (sessionUser.role !== 'super_admin') {
        const { data: target } = await supabase
          .from('app_users')
          .select('created_by, role')
          .eq('id', id)
          .maybeSingle();
        if (!target || target.role !== 'user' || target.created_by !== sessionUser.id) {
          return sendJson(res, 403, { error: 'Forbidden.' });
        }
      }
      const { hash, salt } = hashSecret(new_password);
      const { error } = await supabase
        .from('app_users')
        .update({ password_hash: hash, password_salt: salt })
        .eq('id', id);
      if (error) return sendJson(res, 500, { error: error.message });
      return sendJson(res, 200, { success: true });
    }

    if (req.method === 'DELETE') {
      const id = query.id;
      if (!id) return sendJson(res, 400, { error: 'User ID is required.' });
      if (id === sessionUser.id) return sendJson(res, 400, { error: 'You cannot delete your own account.' });

      if (sessionUser.role !== 'super_admin') {
        const { data: target } = await supabase
          .from('app_users')
          .select('created_by, role')
          .eq('id', id)
          .maybeSingle();
        if (!target || target.role !== 'user' || target.created_by !== sessionUser.id) {
          return sendJson(res, 403, { error: 'Forbidden.' });
        }
      }
      const { error } = await supabase.from('app_users').delete().eq('id', id);
      if (error) return sendJson(res, 500, { error: error.message });
      return sendJson(res, 200, { success: true });
    }

    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
};
