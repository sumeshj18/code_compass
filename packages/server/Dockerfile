FROM node:24-alpine

RUN apk add --no-cache git

WORKDIR /app

RUN npm install -g pnpm@12.3.4

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/server/package.json ./packages/server/

RUN pnpm install --frozen-lockfile

COPY packages/shared ./packages/shared
RUN pnpm --filter @codecompass/shared build

COPY packages/server ./packages/server

EXPOSE 3000

CMD ["pnpm", "--filter", "@codecompass/server", "dev"]
