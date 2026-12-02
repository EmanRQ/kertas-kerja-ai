# Kertas Kerja AI — Node + LibreOffice + python-docx.
# The deployer's generic Node image has no soffice or python-docx, so this app
# needs its own image. Debian slim is used instead of alpine because LibreOffice
# and its fonts are far better behaved on glibc.

FROM docker.io/library/node:20-slim

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_ENV=production \
    PORT=3000 \
    SOFFICE_PATH=/usr/bin/soffice \
    PYTHON_PATH=python3

# LibreOffice writer is enough for docx<->pdf; fonts-liberation keeps the
# generated PDFs from turning into boxes.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      python3 \
      python3-pip \
      libreoffice-writer \
      fonts-liberation \
      ca-certificates \
 && pip3 install --no-cache-dir --break-system-packages python-docx \
 && apt-get clean \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY . .

# The app writes here at runtime; the deployer mounts host directories over
# these paths so drafts survive a redeploy.
RUN mkdir -p /app/outputs /app/drafts /app/uploads

EXPOSE 3000

CMD ["node", "server.js"]
