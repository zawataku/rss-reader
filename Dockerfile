# Node.js 22（Debian）イメージ。プラットフォーム向けのビルド済みバイナリが無い場合に
# better-sqlite3 のネイティブモジュールをコンパイルするため、ビルドツール（python/make/g++）が必要。
# sqlite3 CLI は開発中にデータベースを確認するのに便利。
FROM node:22-bookworm

RUN apt-get update \
    && export DEBIAN_FRONTEND=noninteractive \
    && apt-get install -y --no-install-recommends sqlite3 python3 make g++ \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace

# 5173 = Vite開発サーバー（UI）、3000 = Express API／本番サーバー。
EXPOSE 5173 3000
