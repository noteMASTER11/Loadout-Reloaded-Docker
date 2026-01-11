#!/usr/bin/env bash
set -euo pipefail

DOMAIN="${DOMAIN:-localhost}"
CERT_DIR="/etc/nginx/certs"
CERT_FILE="$CERT_DIR/fullchain.pem"
KEY_FILE="$CERT_DIR/privkey.pem"

mkdir -p "$CERT_DIR"

# Auto-generate a self-signed certificate (good for local/dev)
# If you want a real certificate (Let's Encrypt), replace the files in the certs volume.
if [[ ! -s "$CERT_FILE" || ! -s "$KEY_FILE" ]]; then
  echo "[nginx] No TLS cert found. Generating self-signed certificate for DOMAIN=$DOMAIN"
  openssl req -x509 -nodes -newkey rsa:2048 \
    -days 3650 \
    -keyout "$KEY_FILE" \
    -out "$CERT_FILE" \
    -subj "/CN=$DOMAIN" \
    -addext "subjectAltName=DNS:$DOMAIN,DNS:localhost,IP:127.0.0.1"
fi

exec "$@"
