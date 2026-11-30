# VoiceSplit — Node 20 Alpine: install, build, serve the production build on port 3000.
FROM node:20-alpine

WORKDIR /app

# Install dependencies first so this layer is cached between code changes.
COPY package*.json ./
RUN npm install

# Build the static app. No .env file or API key is needed.
COPY . .
RUN npm run build

EXPOSE 3000

CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "3000"]
