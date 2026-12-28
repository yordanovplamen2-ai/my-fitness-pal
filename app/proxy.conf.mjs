const port = process.env.API_PORT ?? 8787;

export default {
  '/api': { target: `http://127.0.0.1:${port}` },
};
