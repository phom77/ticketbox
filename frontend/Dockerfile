FROM node:24-alpine AS build

WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV VITE_API_BASE_URL=/
ARG VITE_SUPPORT_URL
ARG VITE_SUPPORT_EMAIL
ARG VITE_TERMS_URL
ARG VITE_ACCOUNT_TERMS_URL
ARG VITE_PRIVACY_URL
RUN npm run build

FROM nginx:1.28-alpine
# The entrypoint renders the gateway configuration at start. The filter keeps
# envsubst away from nginx's own variables such as $uri.
ENV NGINX_RESOLVER=127.0.0.11 \
    UPSTREAM_SUFFIX= \
    NGINX_ENVSUBST_OUTPUT_DIR=/etc/nginx \
    NGINX_ENVSUBST_FILTER="^(NGINX_RESOLVER|UPSTREAM_SUFFIX)$"
COPY nginx/nginx.conf.template /etc/nginx/templates/nginx.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
