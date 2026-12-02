const { getSupabaseAdmin, getJsonBody, sendJson, requireAuth } = require('./_lib/security');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
  const sessionUser = requireAuth(req, res);
  if (!sessionUser) return;

  try {
    const body = await getJsonBody(req);
    const { fileName, contentType, base64Data, folder } = body;
    if (!fileName || !base64Data) {
      return sendJson(res, 400, { error: 'fileName and base64Data are required.' });
    }
    const cleanName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const safeFolder = String(folder || 'media').replace(/[^a-zA-Z0-9_-]/g, '');
    const storagePath = `${sessionUser.id}/${safeFolder}/${Date.now()}_${cleanName}`;
    const buffer = Buffer.from(base64Data, 'base64');

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.storage
      .from('wish-media')
      .upload(storagePath, buffer, {
        contentType: contentType || 'application/octet-stream',
        upsert: true
      });

    if (error) return sendJson(res, 500, { error: error.message });

    const { data: publicUrlData } = supabase.storage.from('wish-media').getPublicUrl(storagePath);
    return sendJson(res, 200, { url: publicUrlData.publicUrl, path: storagePath });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
};
