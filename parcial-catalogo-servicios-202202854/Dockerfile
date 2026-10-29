FROM node:20-alpine AS integration
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY --chown=node:node . .
RUN mkdir -p /app/logs /app/storage && chown -R node:node /app
USER node
EXPOSE 3000
CMD ["npm", "start"]

FROM node:20-alpine AS production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY --chown=node:node . .
RUN mkdir -p /app/logs /app/storage && chown -R node:node /app
USER node
EXPOSE 3000
CMD ["npm", "start"]
