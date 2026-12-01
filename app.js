const express = require('express');
const path = require('path');

const startedAt = new Date();

function buildInfo() {
  return {
    name: 'Relay',
    version: process.env.APP_VERSION || require('./package.json').version,
    build: process.env.BUILD_NUMBER || 'local',
    commit: (process.env.GIT_COMMIT || 'working-tree').slice(0, 7),
    branch: process.env.GIT_BRANCH || 'local',
    pipeline: process.env.PIPELINE || 'manual',
    environment: process.env.DEPLOY_ENV || 'development',
    builtAt: process.env.BUILT_AT || null,
    startedAt: startedAt.toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    node: process.version
  };
}

const app = express();
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});
app.get('/api/info', (req, res) => res.json(buildInfo()));

module.exports = app;
