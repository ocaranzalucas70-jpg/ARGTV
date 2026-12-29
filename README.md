# ARGTV
ARGTV televisión en vivo por lista m3u y EPG

## Despliegue en Cloudflare

El workflow de GitHub Actions despliega el Worker automáticamente al hacer
push a `main` cuando cambia `worker.js` o `wrangler.jsonc`. También se puede
ejecutar manualmente desde la pestaña **Actions**.

Configura estos secretos del repositorio en **Settings → Secrets and variables
→ Actions**:

- `CLOUDFLARE_API_TOKEN`: token con permisos para desplegar Workers.
- `CLOUDFLARE_ACCOUNT_ID`: ID de la cuenta de Cloudflare.

Sin ambos secretos, el workflow no puede autenticarse ni desplegar.
