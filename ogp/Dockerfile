# リポジトリの最上位をコンテキストにして作る(docker-compose.yml を参照)
# 版を細かく書くのは、Dependabot に更新の PR を出してもらうため
FROM node:24.24.0-slim AS build

WORKDIR /repo/ogp
COPY ogp/package.json ogp/package-lock.json ./
RUN npm ci
COPY ogp/scripts ./scripts
RUN npm run fonts

COPY src/utils /repo/src/utils
COPY src/types /repo/src/types
COPY shared /repo/shared
COPY site.config.ts /repo/site.config.ts
COPY ogp/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:24.24.0-slim

WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8002 FONTS_DIR=/app/fonts CACHE_DIR=/app/cache
# 年や直近12か月の区切りを、サイト(ブラウザ)と同じ日本時間で決める(groupService.ts の、どこにでも付く語)。
# Node は時刻帯のデータを持っているので、tzdata は要らない
ENV TZ=Asia/Tokyo

COPY --from=build /repo/ogp/package.json ./
COPY --from=build /repo/ogp/node_modules ./node_modules
COPY --from=build /repo/ogp/fonts ./fonts
COPY --from=build /repo/ogp/dist/server.js ./

RUN useradd --uid 10001 --user-group --no-create-home app \
    && install -d -o app -g app cache
USER app

EXPOSE 8002
CMD ["node", "server.js"]
