# Emulador de Cloud Firestore para el docker-compose (no existe una imagen oficial).
# Firebase CLI necesita Java 21; el emulador se descarga al CONSTRUIR la imagen, para
# que arrancar el contenedor no dependa de internet.
#
# El contexto de build es el backend (ahi estan firestore.rules y los indices):
#   docker build -f docker/firestore-emulator.Dockerfile aprueba/aprueba_student_web/backend
FROM node:22-trixie-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openjdk-21-jre-headless ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Version fijada para que el build sea reproducible.
RUN npm install -g firebase-tools@14.27.0 && npm cache clean --force

WORKDIR /emulator

# Reglas e indices reales del proyecto, y una configuracion propia que escucha en
# 0.0.0.0 (el firebase.json del backend escucha solo en localhost, util fuera de Docker).
COPY firestore.rules firestore.indexes.json ./
RUN <<'EOF' cat > firebase.json
{
  "firestore": { "rules": "firestore.rules", "indexes": "firestore.indexes.json" },
  "emulators": {
    "firestore": { "host": "0.0.0.0", "port": 8080 },
    "ui": { "enabled": false },
    "singleProjectMode": true
  }
}
EOF

RUN firebase setup:emulators:firestore

EXPOSE 8080
CMD ["firebase", "emulators:start", "--only", "firestore", "--project", "demo-aprueba"]
