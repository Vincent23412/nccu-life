FROM node:22-alpine
WORKDIR /app
COPY backend/package*.json ./
RUN npm install --omit=dev
COPY backend/src ./src
COPY backend/test ./test
COPY backend/scripts ./scripts
COPY database/seeds/knowledge ./database/seeds/knowledge
COPY database/migrations ./migrations
EXPOSE 3000
CMD ["npm","start"]
