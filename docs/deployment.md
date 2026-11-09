# ReportScribe Deployment Guide

Guida completa per il deployment di ReportScribe in modalità standalone web.

## 📋 Prerequisiti

- Docker e Docker Compose installati
- Node.js 18+ (per sviluppo locale)
- Accesso a GitHub Container Registry (per deployment automatico)

## 🐳 Docker Deployment

### Build Locale

```bash
# Build dell'immagine Docker (dalla root del progetto)
docker build \
  --build-arg GIT_COMMIT=$(git rev-parse --short HEAD) \
  --build-arg VITE_APP_VERSION=$(git rev-parse --short HEAD) \
  -t reportscribe-web:latest ./app

# Run del container
docker run -d \
  --name reportscribe \
  -p 3000:3000 \
  -e VITE_ENABLE_MOCKS=false \
  reportscribe-web:latest
```

### Docker Compose

```bash
# Produzione
docker-compose up -d

# Sviluppo con hot-reload
docker-compose --profile dev up -d

# Con backend Python (opzionale)
docker-compose --profile backend up -d

# Con proxy Traefik
docker-compose --profile proxy up -d
```

## 🚀 Deployment

Le immagini sono pubblicate su GHCR da `.github/workflows/deploy.yml` a ogni push su
`main`: `ghcr.io/reportaid/scribeaid-web` e `ghcr.io/reportaid/scribeaid-backend`.

Per il deployment si usa Compose sulle immagini pubblicate:

```bash
# Avvia lo stack
make up          # equivale a: docker compose up -d

# Logs
make logs

# Ferma lo stack
make down
```

Per costruire le immagini in locale invece di scaricarle:

```bash
make build       # build-web + build-backend
```

## ⚙️ Variabili di Ambiente

### Build-time (Docker build args)

| Variabile | Default | Descrizione |
|-----------|---------|-------------|
| `VITE_ENABLE_MOCKS` | `false` | Abilita API mock per standalone |
| `VITE_API_URL` | - | URL del backend API (opzionale) |
| `VITE_APP_VERSION` | `1.0.0` | Versione dell'applicazione |
| `GIT_COMMIT` | - | Commit git (visualizzato in Impostazioni) |
| `DATA_STORAGE` | `server` | Dove stanno i dati clinici. `server`: Postgres tramite `/api/v1` (backend con `STORAGE_MODE=postgres` e `AUTH_MODE=trusted_proxy` dietro un proxy di login). `local`: localStorage del browser, solo per demo. Per lo sviluppo (`pnpm build:shared`) il default è `local`. |

### Runtime (Docker run)

| Variabile | Default | Descrizione |
|-----------|---------|-------------|
| `NODE_ENV` | `production` | Ambiente Node.js |
| `TZ` | `Europe/Rome` | Timezone del container |

## 🔄 GitHub Actions CI/CD

Il deployment automatico è configurato per:

### Trigger Events

- **Push su `main`**: Deploy in produzione
- **Push su `develop`**: Deploy in staging  
- **Pull Request**: Solo test
- **Release**: Deploy in produzione con tag versione

### Secrets Necessari

Configura questi secrets nel repository GitHub:

#### Staging
- `STAGING_HOST`: IP/hostname server staging
- `STAGING_USER`: Username SSH
- `STAGING_SSH_KEY`: Chiave privata SSH
- `STAGING_PORT`: Porta SSH (default: 22)

#### Production
- `PRODUCTION_HOST`: IP/hostname server produzione
- `PRODUCTION_USER`: Username SSH  
- `PRODUCTION_SSH_KEY`: Chiave privata SSH
- `PRODUCTION_PORT`: Porta SSH (default: 22)
- `PRODUCTION_URL`: URL produzione per health check

### Workflow Steps

1. **Test**: Linting e build di verifica
2. **Build & Push**: Creazione immagine Docker su GHCR
3. **Deploy**: Deployment automatico su staging/produzione
4. **Health Check**: Verifica che l'applicazione sia online
5. **Notification**: Notifiche di successo/errore

## 🏗️ Architettura Deployment

```
┌─────────────────┐    ┌─────────────────┐
│   GitHub Repo   │───▶│  GitHub Actions │
└─────────────────┘    └─────────────────┘
                                │
                                ▼
                       ┌─────────────────┐
                       │      GHCR       │
                       │ Container Reg.  │
                       └─────────────────┘
                                │
                                ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Staging       │    │   Production    │    │     Local       │
│  localhost:3001 │    │  localhost:3000 │    │  localhost:3002 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## 🔧 Configurazione Server

### Requisiti Server

- **OS**: Ubuntu 20.04+ / CentOS 8+ / Debian 11+
- **RAM**: Minimo 1GB, consigliato 2GB+
- **Storage**: Minimo 10GB liberi
- **Docker**: Versione 20.10+
- **Porte**: 3000 (produzione), 3001 (staging)

### Setup Iniziale Server

```bash
# Installa Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Installa Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/download/v2.24.0/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Configura firewall (se necessario)
sudo ufw allow 3000
sudo ufw allow 3001
```

## 📊 Monitoraggio

### Health Checks

L'applicazione espone un endpoint di health check:

```bash
# Verifica stato applicazione
curl http://localhost:3000/

# Risposta attesa: pagina HTML di ReportScribe
```

### Logs

```bash
# Logs container in tempo reale
docker logs -f reportscribe-prod

# Logs degli ultimi 100 messaggi
docker logs --tail 100 reportscribe-prod
```

### Metriche Container

```bash
# Utilizzo risorse
docker stats reportscribe-prod

# Informazioni container
docker inspect reportscribe-prod
```

## 🔄 Aggiornamenti

### Aggiornamento Manuale

```bash
# Pull nuova versione
docker pull ghcr.io/reportaid/reportscribe-web:latest

# Stop container attuale
docker stop reportscribe-prod

# Remove container
docker rm reportscribe-prod

# Run nuova versione
docker run -d \
  --name reportscribe-prod \
  --restart unless-stopped \
  -p 3000:3000 \
  ghcr.io/reportaid/reportscribe-web:latest
```

### Rollback

```bash
# Rollback alla versione precedente
docker run -d \
  --name reportscribe-prod \
  --restart unless-stopped \
  -p 3000:3000 \
  ghcr.io/reportaid/reportscribe-web:v1.0.0
```

## 🛠️ Troubleshooting

### Problemi Comuni

#### Container non si avvia
```bash
# Controlla logs
docker logs reportscribe-prod

# Verifica porta disponibile
netstat -tlnp | grep :3000
```

#### Problemi di memoria
```bash
# Aumenta memoria container
docker run -d \
  --name reportscribe-prod \
  --memory=2g \
  -p 3000:3000 \
  reportscribe-web:latest
```

#### Problemi di permessi
```bash
# Ricostruisci con user corretto
docker build --build-arg USER_ID=$(id -u) -t reportscribe-web .
```

### Debug Mode

Per abilitare il debug mode:

```bash
docker run -d \
  --name reportscribe-debug \
  -p 3000:3000 \
  -e NODE_ENV=development \
  -e DEBUG=* \
  reportscribe-web:latest
```

## 📞 Supporto

Per problemi di deployment:

1. Controlla i logs del container
2. Verifica la connettività di rete
3. Controlla le variabili di ambiente
4. Consulta la documentazione GitHub Actions
5. Apri un issue nel repository

---

**Nota**: Questa configurazione è ottimizzata per la modalità **standalone web** di ReportScribe che utilizza localStorage per il salvataggio dei dati.
