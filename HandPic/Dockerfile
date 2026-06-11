FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
# npm install (not ci) avoids lockfile sync issues across Mac vs Linux optional deps
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
