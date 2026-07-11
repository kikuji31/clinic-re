// Local development entry point only. On Vercel, api/index.js exports the
// same Express app from app.js as a serverless function instead.
const app = require('./app');

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Clinic dashboard server running at http://localhost:${port}`);
});
