# 报表平台镜像

在项目根目录执行。Windows 请用 Git Bash 或已配置 bash 的终端。

```bash
pnpm docker:pack
# 或
bash docker-pack.sh
```

交互流程与 `themetis-integration-ui` 一致：

1. 选择打包来源：本地分支或远程分支
2. 输入构建环境（默认 `sit`，用于镜像 tag 前缀）
3. 确认镜像 tag（默认 `sit-时间戳`）
4. 是否推送后自动更新 Kuboard 镜像版本

脚本会自动检查并尝试启动 Docker，构建 `report-studio-web:latest`，登录 `192.168.1.78:8084` 后推送版本标签，并更新 Kuboard Deployment `engine-sit/report-studio-web`。后端地址不在构建时写死，由容器启动时注入。

## 启动

```bash
docker run --rm -p 8088:8088 \
  -e API_REQUEST_ADDRESS=http://report-server:8086 \
  report-studio-web:latest
```

把 `report-server` 替换为容器可解析的后端地址，访问 `http://localhost:8088`。Docker Desktop 调试宿主机 8086 服务时可省略环境变量。Linux 上使用默认 `host.docker.internal` 时需要 `--add-host=host.docker.internal:host-gateway`。

如后端另有路径前缀，加入 `-e API_REQUEST_CONTEXT=/report-server`，此时 `/api/reports` 会转发到 `http://report-server:8086/report-server/api/reports`。地址和路径末尾均不加 `/`。

无法使用内网基础镜像时可覆盖：

```bash
NODE_IMAGE=node:22-bookworm NGINX_IMAGE=nginx:stable-alpine \
NPM_REGISTRY=https://registry.npmjs.org/ bash docker-pack.sh
```

容器不提供 Vite Mock。当前登录仍是前端演示入口，正式开放前需要后端或网关落实身份验证和访问控制。
