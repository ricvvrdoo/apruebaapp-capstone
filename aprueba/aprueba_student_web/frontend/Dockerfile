# Sitio web del alumno (React + Vite): se compila y se sirve con nginx.
#
#   docker build --build-arg VITE_API_URL=http://localhost:4100 \
#     -t aprueba-web aprueba/aprueba_student_web/frontend
#
# VITE_API_URL se fija al COMPILAR (Vite lo incrusta en el JavaScript): para
# apuntar a otra API hay que volver a construir la imagen.

# ── Etapa 1: compilar ──
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

ARG VITE_API_URL=http://localhost:4100
ENV VITE_API_URL=$VITE_API_URL

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

# ── Etapa 2: servir ──
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
