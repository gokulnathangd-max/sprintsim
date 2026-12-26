FROM node:22-slim

# Install Python 3, venv, pytest, git, curl, and CA certificates
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    python3-venv \
    python3-pytest \
    git \
    curl \
    ca-certificates \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Install code-server and pre-install the official Python extension globally
ENV CODE_SERVER_EXTENSIONS_DIR=/usr/local/share/code-server/extensions
RUN curl -fsSL https://code-server.dev/install.sh | sh \
    && mkdir -p "${CODE_SERVER_EXTENSIONS_DIR}" \
    && code-server --extensions-dir "${CODE_SERVER_EXTENSIONS_DIR}" --install-extension ms-python.python

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

CMD ["npm", "start"]
