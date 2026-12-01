FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# Build metadata injected by the CI pipeline (docker build --build-arg ...)
ARG APP_VERSION=1.0.0
ARG BUILD_NUMBER=local
ARG GIT_COMMIT=unknown
ARG GIT_BRANCH=unknown
ARG PIPELINE=manual
ARG BUILT_AT=unknown
ENV APP_VERSION=$APP_VERSION BUILD_NUMBER=$BUILD_NUMBER GIT_COMMIT=$GIT_COMMIT \
    GIT_BRANCH=$GIT_BRANCH PIPELINE=$PIPELINE BUILT_AT=$BUILT_AT

USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://localhost:3000/api/health || exit 1
CMD ["node", "server.js"]
