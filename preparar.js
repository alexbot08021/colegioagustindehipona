// Copia la pagina a /public y pone la direccion real del sitio en las etiquetas Open Graph.
const fs = require('fs');
const sitio = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
fs.mkdirSync('public', { recursive: true });
for (const f of fs.readdirSync('.')) {
  if (/\.(html|jpg|png)$/.test(f) || ['manifest.json', 'escena.js', 'modelos.js', 'three.min.js'].includes(f)) fs.copyFileSync(f, 'public/' + f);
}
if (sitio) {
  const html = fs.readFileSync('public/index.html', 'utf8').replaceAll('colegioagustindehipona.vercel.app', sitio);
  fs.writeFileSync('public/index.html', html);
  console.log('Vista previa lista para https://' + sitio);
} else console.warn('Sin direccion de Vercel: activa las System Environment Variables del proyecto.');
