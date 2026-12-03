FROM node:22-alpine AS build
RUN npm i -g pnpm@12.16.1
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter @sortednow/server
RUN pnpm --filter @sortednow/server build
RUN pnpm --filter @sortednow/server deploy --prod --legacy /out && cp -r apps/api/dist /out/dist

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 hono
COPY --from=build /out ./
RUN mkdir -p logs uploads && chown -R hono:nodejs logs uploads
USER hono
EXPOSE 3000
CMD ["node", "dist/index.js"]
