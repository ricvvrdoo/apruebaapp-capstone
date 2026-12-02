# API de Aprueba (Express). Misma app que corre en Vercel (api/index.js), aqui como
# servidor estandar: node src/index.js.
#
#   docker build -t aprueba-api aprueba/aprueba_student_web/backend
#
# Variables de configuracion: ver .env.example. Para levantar la API junto con el
# sitio web y el emulador de Firestore, usar el docker-compose.yml de la raiz.
FROM node:22-alpine

ENV PORT=4100
WORKDIR /app

# Dependencias primero: la capa se reutiliza mientras no cambien los package*.json.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY public ./public

# El driver en memoria escribe en .data/: el usuario sin privilegios necesita poder crearlo.
RUN mkdir -p .data && chown -R node:node /app
USER node

EXPOSE 4100
CMD ["node", "src/index.js"]
