// Buzón de subidas de XV2 Suite (by Ekapo22)
// Recibe mods e imágenes desde la app, los guarda en GitHub (una release oculta por mes)
// y crea el aviso (issue) con el mismo formato que el formulario. El robot del repositorio hace el resto.
//
// Variables en Cloudflare (Settings → Variables and Secrets):
//   GITHUB_TOKEN  (secreto)  llave de GitHub con permiso de Contents y Issues en klore-hub
//   KLORE_KEY     (secreto)  tu clave para publicar en KLORE 2.0 desde la app
//   REPO          (texto)    ekapo22/klore-hub

const MAX = 100 * 1024 * 1024;
const EXT_OK = /\.(zip|x2m|rar|7z|png|jpe?g|webp)$/i;
const IMG = /\.(png|jpe?g|webp)$/i;
const LIMITE_HORA = 30; // archivos por persona y hora

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' } });

function gh(env, path, init = {}) {
  return fetch('https://api.github.com/repos/' + env.REPO + path, {
    ...init,
    headers: {
      authorization: 'Bearer ' + env.GITHUB_TOKEN,
      accept: 'application/vnd.github+json',
      'user-agent': 'XV2Suite-Buzon',
      'x-github-api-version': '2022-11-28',
      ...(init.headers || {}),
    },
  });
}

// Una release (prerelease, oculta para el aviso de actualizaciones) por mes: GitHub permite 1000 archivos por release.
async function releaseDelMes(env) {
  const tag = 'subidas-' + new Date().toISOString().slice(0, 7);
  let r = await gh(env, '/releases/tags/' + tag);
  if (r.status === 200) return (await r.json()).id;
  r = await gh(env, '/releases', {
    method: 'POST',
    body: JSON.stringify({ tag_name: tag, name: 'Subidas ' + tag.slice(8) + ' (no borrar)', prerelease: true, body: 'Archivos que la gente sube desde XV2 Suite. No borrar: los mods publicados se descargan de aquí.' }),
  });
  if (r.status !== 201) throw new Error('No se pudo crear la release de subidas: ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return (await r.json()).id;
}

async function limite(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  const key = new Request('https://limite.local/' + ip + '/' + new Date().toISOString().slice(0, 13));
  const cache = caches.default;
  const hit = await cache.match(key);
  const n = hit ? parseInt(await hit.text(), 10) || 0 : 0;
  if (n >= LIMITE_HORA) return false;
  await cache.put(key, new Response(String(n + 1), { headers: { 'cache-control': 'max-age=3600' } }));
  return true;
}

function limpio(nombre) {
  return (nombre || 'archivo').replace(/[^\w.\-]+/g, '_').replace(/_+/g, '_').slice(-80);
}

function txt(v, max) {
  return String(v || '').replace(/\r/g, '').slice(0, max).trim();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST' } });
    if (request.method === 'GET') return json({ ok: true, servicio: 'Buzón de XV2 Suite', maxMB: 100 });

    try {
      // 1) Subir un archivo (cuerpo binario tal cual). Devuelve su enlace de descarga.
      if (url.pathname === '/archivo' && request.method === 'POST') {
        const nombre = limpio(url.searchParams.get('nombre'));
        const len = parseInt(request.headers.get('content-length') || '0', 10);
        if (!EXT_OK.test(nombre)) return json({ error: 'Tipo de archivo no permitido (solo .zip/.x2m/.rar/.7z e imágenes).' }, 400);
        if (!len) return json({ error: 'Falta el tamaño del archivo.' }, 411);
        if (len > MAX) return json({ error: 'El archivo pasa de 100 MB. Súbelo a MEGA o Drive y pega el enlace.' }, 413);
        if (!(await limite(request))) return json({ error: 'Demasiadas subidas seguidas. Prueba dentro de una hora.' }, 429);

        const rel = await releaseDelMes(env);
        const unico = Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '-' + nombre;
        const { readable, writable } = new FixedLengthStream(len);
        request.body.pipeTo(writable);
        const up = await fetch('https://uploads.github.com/repos/' + env.REPO + '/releases/' + rel + '/assets?name=' + encodeURIComponent(unico), {
          method: 'POST',
          body: readable,
          headers: {
            authorization: 'Bearer ' + env.GITHUB_TOKEN,
            accept: 'application/vnd.github+json',
            'user-agent': 'XV2Suite-Buzon',
            'content-type': IMG.test(nombre) ? (nombre.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg') : 'application/octet-stream',
            'content-length': String(len),
          },
        });
        if (up.status !== 201) return json({ error: 'GitHub no aceptó el archivo (' + up.status + ').', detalle: (await up.text()).slice(0, 300) }, 502);
        const a = await up.json();
        return json({ url: a.browser_download_url, nombre });
      }

      // 2) Publicar: crea el aviso con los datos y los enlaces subidos.
      if (url.pathname === '/publicar' && request.method === 'POST') {
        const d = await request.json();
        const prefijo = 'https://github.com/' + env.REPO + '/releases/download/';
        const propio = u => typeof u === 'string' && u.startsWith(prefijo);
        const externo = u => typeof u === 'string' && /^https:\/\/(mega\.nz|drive\.google\.com|www\.mediafire\.com|mediafire\.com|gamebanana\.com|www\.nexusmods\.com|videogamemods\.com)\//i.test(u);
        const klore = d.seccion === 'klore';
        if (klore && (!env.KLORE_KEY || d.clave !== env.KLORE_KEY)) return json({ error: 'Clave de KLORE incorrecta. Solo Ekapo22 puede publicar en KLORE 2.0.' }, 403);
        const titulo = txt(d.titulo, 100);
        if (!titulo) return json({ error: 'Falta el título.' }, 400);
        const imagenes = (Array.isArray(d.imagenes) ? d.imagenes : []).filter(propio).slice(0, 6);
        if (imagenes.length === 0) return json({ error: 'Falta la imagen: todo lo que se sube lleva al menos una.' }, 400);
        const archivo = d.archivo && (propio(d.archivo.url) || externo(d.archivo.url)) ? d.archivo : null;
        const tipo = txt(d.tipo, 40) || 'Mod';
        const esMod = !klore || !/^(foto|novedad)$/i.test(tipo);
        if (esMod && !archivo) return json({ error: 'Falta el archivo del mod.' }, 400);
        if (!(await limite(request))) return json({ error: 'Demasiadas subidas seguidas. Prueba dentro de una hora.' }, 429);

        const sec = (t, v) => '### ' + t + '\n\n' + (v && String(v).trim() ? v : '_No response_') + '\n\n';
        let body = '';
        body += sec('Título', titulo);
        body += sec('Autor', txt(d.autor, 60) || 'Anónimo');
        body += sec('Tipo', tipo);
        body += sec('Versión', txt(d.version, 20));
        body += sec('Descripción', txt(d.descripcion, 3000));
        body += sec('Archivo del mod', archivo ? '[' + limpio(archivo.nombre || 'mod.zip') + '](' + archivo.url + ')' : '');
        body += sec('Imágenes', imagenes.map(u => '![imagen](' + u + ')').join('\n'));
        if (!klore) body += sec('Comprobación de XV2 Suite', '```text\n' + txt(d.comprobacion, 6000) + '\n```');
        body += '<sub>Subido desde XV2 Suite ' + txt(d.app, 12) + '</sub>\n';

        const r = await gh(env, '/issues', {
          method: 'POST',
          body: JSON.stringify({ title: (klore ? '[KLORE] ' : '[Mod] ') + titulo, body, labels: klore ? ['klore'] : ['mod-comunidad', 'pendiente'] }),
        });
        if (r.status !== 201) return json({ error: 'GitHub no creó el aviso (' + r.status + ').', detalle: (await r.text()).slice(0, 300) }, 502);
        const i = await r.json();
        return json({ ok: true, numero: i.number, enlace: i.html_url, seccion: klore ? 'klore' : 'community' });
      }

      return json({ error: 'Ruta no válida.' }, 404);
    } catch (e) {
      return json({ error: 'Error del buzón: ' + (e && e.message ? e.message : e) }, 500);
    }
  },
};
