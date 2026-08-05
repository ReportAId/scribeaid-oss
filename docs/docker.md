# ReportScribe Docker Usage

Guida rapida per usare le immagini Docker di ReportScribe pubblicate su GitHub Container Registry.

## 🚀 Quick Start

```bash
# Pull e run dell'ultima versione
docker run -d \
  --name reportscribe \
  -p 3000:3000 \
  ghcr.io/reportaid/reportscribe-web:latest

# Accedi all'app
open http://localhost:3000
```

## 📦 Immagini Disponibili

### Registry: `ghcr.io/reportaid/reportscribe-web`

| Tag | Descrizione |
|-----|-------------|
| `latest` | Ultima versione stabile (branch main) |
| `develop` | Versione di sviluppo (branch develop) |
| `v1.0.0` | Versione specifica (da release) |
| `main` | Branch main |

## 🐳 Docker Compose

### Sviluppo (immagini pre-built)
```bash
# Usa immagini da GHCR (default tag: latest)
docker-compose up -d

# Opzionale: specifica il tag dell'immagine
IMAGE_TAG=develop BACKEND_IMAGE_TAG=develop docker-compose up -d
```

### Sviluppo (build locale)
```bash
# Build locale (con commit)
docker build \
  --build-arg GIT_COMMIT=$(git rev-parse --short HEAD) \
  --build-arg VITE_APP_VERSION=$(git rev-parse --short HEAD) \
  -t reportscribe-web:local ./app

docker run -d \
  --name reportscribe-local \
  -p 3000:3000 \
  reportscribe-web:local
```

## ⚙️ Configurazione

```bash
# Con variabili d'ambiente
docker run -d \
  --name reportscribe \
  -p 3000:3000 \
  -e VITE_ENABLE_MOCKS=false \
  -e NODE_ENV=production \
  ghcr.io/reportaid/reportscribe-web:latest
```

## 🔄 Aggiornamenti

```bash
# Pull nuova versione
docker pull ghcr.io/reportaid/reportscribe-web:latest

# Riavvia container
docker restart reportscribe

# Oppure ricrea completamente
docker stop reportscribe && docker rm reportscribe
docker run -d --name reportscribe -p 3000:3000 ghcr.io/reportaid/reportscribe-web:latest
```

## 📊 Monitoring

```bash
# Logs
docker logs -f reportscribe

# Status
docker ps | grep reportscribe

# Health check
curl http://localhost:3000/
```

---

**Nota**: Questa è la versione **standalone web** che usa localStorage per persistere i dati.
