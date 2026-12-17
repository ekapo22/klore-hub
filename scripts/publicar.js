// Convierte un issue (formulario) en una entrada del catálogo que lee XV2 Suite.
// Lo usa .github/workflows/publicar.yml. También se puede probar en local con node.

function secciones(body) {
  const out = {};
  const parts = ('\n' + (body || '')).split(/\n### /);
  for (const p of parts.slice(1)) {
    const nl = p.indexOf('\n');
    const head = (nl < 0 ? p : p.slice(0, nl)).trim();
    let val = (nl < 0 ? '' : p.slice(nl + 1)).trim();
    if (val === '_No response_') val = '';
    out[head] = val;
  }
  return out;
}

function enlaces(texto) {
  const urls = [];
  const re = /(?:\]\(|src=")(https?:\/\/[^)"\s]+)/g;
  let m;
  while ((m = re.exec(texto || ''))) urls.push(m[1]);
  const bare = /(^|\s)(https?:\/\/\S+)/g;
  while ((m = bare.exec(texto || ''))) if (!urls.includes(m[2])) urls.push(m[2]);
  return urls;
}

function nombreArchivo(texto) {
  const m = /\[([^\]]+)\]\(https?:\/\//.exec(texto || '');
  return m ? m[1] : '';
}

function entrada(issue, seccion) {
  const s = secciones(issue.body);
  const tipo = (s['Tipo'] || '').trim();
  const kindMap = { foto: 'foto', novedad: 'novedad' };
  const kind = seccion === 'klore' ? (kindMap[tipo.toLowerCase()] || 'mod') : 'mod';
  const archivo = enlaces(s['Archivo del mod']);
  return {
    id: String(issue.number),
    kind,
    title: s['Título'] || issue.title.replace(/^\[(Mod|KLORE)\]\s*/i, ''),
    author: s['Autor'] || issue.user.login,
    type: seccion === 'klore' && kind !== 'mod' ? tipo : (tipo || 'Mod'),
    version: s['Versión'] || '',
    description: s['Descripción'] || '',
    download: archivo[0] || '',
    file: nombreArchivo(s['Archivo del mod']),
    images: enlaces(s['Imágenes']).filter(u => !/\.(zip|x2m|rar|7z)(\?|$)/i.test(u)),
    date: new Date(issue.created_at || Date.now()).toISOString().slice(0, 10),
    issue: issue.html_url
  };
}

function aplicar(indice, item, quitar) {
  const items = (indice.items || []).filter(i => i.id !== item.id);
  if (!quitar) items.push(item);
  return { updated: new Date().toISOString(), items };
}

module.exports = { secciones, enlaces, entrada, aplicar };
