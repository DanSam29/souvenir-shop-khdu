# Build stage
FROM node:20-alpine AS build
WORKDIR /app
# Лише маніфести — шар зі встановленням залежностей кешується окремо від коду
COPY package.json package-lock.json ./
# npm ci — відтворювана збірка строго за package-lock.json
RUN npm ci --legacy-peer-deps
COPY . .
# REACT_APP_* вбудовуються у бандл на етапі збірки (create-react-app)
ARG REACT_APP_API_URL
ENV REACT_APP_API_URL=$REACT_APP_API_URL
RUN npm run build

# Production stage
FROM nginx:stable-alpine
# Конфіг із SPA-роутингом (React Router: будь-який шлях → index.html)
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
