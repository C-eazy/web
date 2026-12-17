ARG NODE_IMAGE=192.168.1.78:8084/library/node:20.5.0
ARG NGINX_IMAGE=192.168.1.78:8084/library/nginx:1.25.3
# 与 docker-pack.sh 对齐；当前前端按同一产物构建，环境由容器启动变量决定。
ARG THEMETIS_PROFILES_ACTIVE=sit

FROM ${NODE_IMAGE} AS builder
WORKDIR /app
ARG NPM_REGISTRY=http://192.168.1.78:8081/repository/themetis-npm-public/
ARG THEMETIS_PROFILES_ACTIVE
RUN npm install -g pnpm@10.27.0 --registry="${NPM_REGISTRY}"
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,target=/pnpm/store \
    pnpm install --frozen-lockfile --store-dir=/pnpm/store --registry="${NPM_REGISTRY}"
COPY . .
ENV VITE_USE_MOCK=0
RUN pnpm build

FROM ${NGINX_IMAGE}
ENV API_REQUEST_ADDRESS=http://host.docker.internal:8086 \
    API_REQUEST_CONTEXT="" \
    NGINX_ENVSUBST_FILTER="^API_REQUEST_"
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=builder /app/dist/ /usr/share/nginx/html/
EXPOSE 8088
