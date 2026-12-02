const { getSupabaseAdmin, getJsonBody, sendJson, requireAuth } = require('./_lib/security');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
  const sessionUser = requireAuth(req, res);
  if (!sessionUser) return;

  try {
    const body = await getJsonBody(req);
    const { action, fileName, contentType, base64Data, folder } = body;
    if (!fileName) {
      return sendJson(res, 400, { error: 'fileName is required.' });
    }

    const cleanName = String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    const safeFolder = String(folder || 'media').replace(/[^a-zA-Z0-9_-]/g, '');
    const storagePath = `${sessionUser.id}/${safeFolder}/${Date.now()}_${cleanName}`;
    const supabase = getSupabaseAdmin();

    // Mode 1: Signed Direct Upload URL (supports large MP3s, 3D .glb/.gltf models up to 50MB+)
    if (action === 'sign' || !base64Data) {
      const { data: signed, error } = await supabase.storage
        .from('wish-media')
        .createSignedUploadUrl(storagePath);

      if (error) return sendJson(res, 500, { error: error.message });

      const { data: publicUrlData } = supabase.storage.from('wish-media').getPublicUrl(storagePath);
      return sendJson(res, 200, {
        signedUrl: signed.signedUrl,
        token: signed.token,
        path: storagePath,
        publicUrl: publicUrlData.publicUrl
      });
    }

    // Mode 2: Direct base64 fallback
    const buffer = Buffer.from(base64Data, 'base64');
    const { error } = await supabase.storage
      .from('wish-media')
      .upload(storagePath, buffer, {
        contentType: contentType || 'application/octet-stream',
        upsert: true
      });

    if (error) return sendJson(res, 500, { error: error.message });

    const { data: publicUrlData } = supabase.storage.from('wish-media').getPublicUrl(storagePath);
    return sendJson(res, 200, { url: publicUrlData.publicUrl, publicUrl: publicUrlData.publicUrl, path: storagePath });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
};
