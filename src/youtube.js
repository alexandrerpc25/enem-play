// Aceita os formatos de link mais comuns e devolve só o id do vídeo (11 caracteres)
function extrairIdDoYoutube(link) {
  if (typeof link !== 'string') return null;

  let url;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }

  const host = url.hostname.replace('www.', '').replace('m.', '');
  let id = null;

  if (host === 'youtu.be') {
    id = url.pathname.slice(1);
  } else if (host === 'youtube.com') {
    if (url.pathname === '/watch') {
      id = url.searchParams.get('v');
    } else if (url.pathname.startsWith('/embed/') || url.pathname.startsWith('/shorts/')) {
      id = url.pathname.split('/')[2];
    }
  }

  return /^[\w-]{11}$/.test(id || '') ? id : null;
}

module.exports = { extrairIdDoYoutube };
