# Simple production-ish image for the V2 NodeJS API
FROM node:20-alpine

WORKDIR /app

# Install tiny helper for DB wait
RUN apk add --no-cache netcat-openbsd

# Copy dependency manifests first for better layer caching
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

# Copy the rest of the server
COPY . ./

# Make entrypoint executable
RUN chmod +x /app/docker-entrypoint.sh

EXPOSE 9880

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["npm", "start"]
