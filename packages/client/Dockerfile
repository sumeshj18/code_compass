FROM node:24-alpine

WORKDIR /app

RUN npm install -g pnpm@12.3.4

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/client/package.json ./packages/client/

RUN pnpm install --frozen-lockfile --filter @codecompass/client...

COPY packages/shared ./packages/shared
RUN pnpm --filter @codecompass/shared build

COPY packages/client ./packages/client

EXPOSE 5173

CMD ["pnpm", "--filter", "@codecompass/client", "dev"]
