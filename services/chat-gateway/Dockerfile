FROM node:22-alpine AS dependencies
WORKDIR /gateway
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
FROM node:22-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3002
WORKDIR /gateway
COPY --from=dependencies /gateway/node_modules ./node_modules
COPY package.json server-secure.js authentication.js configuration.js delivery.js protocol.js ./
USER node
EXPOSE 3002
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:3002/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "server-secure.js"]
