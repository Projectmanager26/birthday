const {
  getSupabaseAdmin, ensureDefaultSuperAdmin, getQueryParams, getJsonBody,
  sendJson, hashSecret, verifySecret, signToken, requireAuth
} = require('./_lib/security');

module.exports = async function handler(req, res) {
  try {
    const supabase = getSupabaseAdmin();
    await ensureDefaultSuperAdmin(supabase);

    const query = getQueryParams(req);
    const body = req.method === 'POST' ? await getJsonBody(req) : {};
    const action = query.action || body.action || (req.method === 'GET' ? 'status' : '');

    if (req.method === 'GET' && action === 'status') {
      const { count, error } = await supabase
        .from('app_users')
        .select('id', { count: 'exact', head: true });
      if (error) return sendJson(res, 500, { error: error.message });
      return sendJson(res, 200, { initialized: (count || 0) > 0 });
    }

    if (req.method === 'POST' && action === 'login') {
      const { email, password } = body;
      if (!email || !password) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }
      const { data: user, error } = await supabase
        .from('app_users')
        .select('*')
        .eq('email', String(email).trim().toLowerCase())
        .maybeSingle();

      if (error) return sendJson(res, 500, { error: error.message });
      if (!user || !verifySecret(password, user.password_hash, user.password_salt)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      const safeUser = {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role
      };
      const token = signToken(safeUser);
      return sendJson(res, 200, { user: safeUser, token });
    }

    if (req.method === 'POST' && action === 'change-password') {
      const sessionUser = requireAuth(req, res);
      if (!sessionUser) return;
      const { current_password, new_password } = body;
      if (!current_password || !new_password || String(new_password).length < 6) {
        return sendJson(res, 400, { error: 'Current password and new password (min 6 chars) are required.' });
      }
      const { data: dbUser, error: fetchErr } = await supabase
        .from('app_users')
        .select('*')
        .eq('id', sessionUser.id)
        .maybeSingle();
      if (fetchErr || !dbUser) return sendJson(res, 404, { error: 'Account not found.' });
      if (!verifySecret(current_password, dbUser.password_hash, dbUser.password_salt)) {
        return sendJson(res, 400, { error: 'Current password is incorrect.' });
      }
      const { hash, salt } = hashSecret(new_password);
      const { error } = await supabase
        .from('app_users')
        .update({ password_hash: hash, password_salt: salt })
        .eq('id', sessionUser.id);
      if (error) return sendJson(res, 500, { error: error.message });
      return sendJson(res, 200, { success: true });
    }

    return sendJson(res, 405, { error: 'Unsupported method or action.' });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || 'Internal server error.' });
  }
};
