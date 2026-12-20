# Etapa 1: Build de la aplicación Angular 17
FROM node:20-alpine AS builder
WORKDIR /app

# Copiar manifiestos
COPY package.json ./
RUN npm install

# Copiar código fuente y compilar para producción
COPY . .
RUN npm run build

FROM nginx:alpine AS proxmox
COPY nginx.proxmox.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist/farmacia-salud-frontend/browser /usr/share/nginx/html
EXPOSE 80

# Etapa 2: Servidor Web Nginx ligero
FROM nginx:alpine
WORKDIR /usr/share/nginx/html

# Copiar configuración de Nginx con soporte SPA y proxy /api/
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copiar los artefactos estáticos compilados de Angular
COPY --from=builder /app/dist/farmacia-salud-frontend/browser /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
