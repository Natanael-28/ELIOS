// Va en un archivo propio y no en línea: Helmet aplica una política de
// seguridad de contenido con script-src 'self', que bloquea los scripts
// embebidos en el HTML. Relajarla por una portada no compensa.

document.getElementById('base').textContent = location.origin;

fetch('/api/v1/health')
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((d) => {
    document.getElementById('dot').className = 'dot ok';
    document.getElementById('estado').textContent =
      'Servicio operativo · ' + new Date(d.timestamp).toLocaleString('es-CO');
  })
  .catch(() => {
    document.getElementById('dot').className = 'dot bad';
    document.getElementById('estado').textContent = 'El servicio no responde';
  });
