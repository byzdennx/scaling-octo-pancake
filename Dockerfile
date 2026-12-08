COPY package*.json ./
RUN npm ci --omit=dev
