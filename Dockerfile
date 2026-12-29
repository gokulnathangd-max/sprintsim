FROM node:22-slim

# Install Python 3, pip, venv, pytest, git, curl, and CA certificates
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    git \
    python3 \
    python-is-python3 \
    python3-venv \
    python3-pip \
    python3-pytest \
    && ln -sf /usr/bin/pip3 /usr/local/bin/pip \
    && git config --system user.name "SprintSim Student" \
    && git config --system user.email "student@sprintsim.io" \
    && git config --system init.defaultBranch main \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Install code-server and prepare writable data & extensions directories
ENV CODE_SERVER_DATA_DIR=/app/.vscode-server/data
ENV CODE_SERVER_EXTENSIONS_DIR=/app/.vscode-server/extensions
RUN curl -fsSL https://code-server.dev/install.sh | sh \
    && mkdir -p "${CODE_SERVER_DATA_DIR}" "${CODE_SERVER_EXTENSIONS_DIR}" \
    && chmod -R 777 /app/.vscode-server \
    && code-server --extensions-dir "${CODE_SERVER_EXTENSIONS_DIR}" --install-extension ms-python.python

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .

# Install built-in SprintSim Lab side panel extension into global extensions dir
RUN mkdir -p "${CODE_SERVER_EXTENSIONS_DIR}/sprintsim.sprintsim-panel-1.0.0" \
    && cp -r vscode-extension/sprintsim-panel/. "${CODE_SERVER_EXTENSIONS_DIR}/sprintsim.sprintsim-panel-1.0.0/" \
    && chmod -R 755 "${CODE_SERVER_EXTENSIONS_DIR}/sprintsim.sprintsim-panel-1.0.0"

RUN npm run build

ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

CMD ["npm", "start"]
