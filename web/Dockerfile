# Dev-friendly image for running Next.js with hot reload inside Docker.
FROM node:20-alpine

WORKDIR /app

# Next.js on Alpine needs this for some native deps.
RUN apk add --no-cache libc6-compat

# Install dependencies separately to leverage Docker cache.
COPY package.json package-lock.json ./
RUN npm ci

# Copy the rest of the app.
COPY . .

EXPOSE 3000
ENV PORT=3000
CMD ["npm", "run", "dev"]
