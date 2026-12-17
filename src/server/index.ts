import { serve } from '@hono/node-server';
import { createApp } from './app.js';

const port = Number(process.env.PORT ?? 3000);
const databasePath = process.env.DATABASE_PATH ?? './data/secret-santa.db';

const { app } = createApp(databasePath);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Secret Santa écoute sur le port ${info.port} (base : ${databasePath})`);
});
