// Vercel Serverless Function entry wrapping the Express app
const { createApp } = require('../server/dist/app.js');

const app = createApp();

module.exports = app;
