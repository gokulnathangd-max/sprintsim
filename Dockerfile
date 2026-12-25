FROM node:22-slim

# Install Python 3 and pytest via apt (avoids PEP 668 externally-managed-environment)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-pytest \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json ./
RUN npm install --include=dev

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

CMD ["npm", "start"]
