import { buildServer } from './server.js';

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? '0.0.0.0';
const useInMemoryDb = process.env.AEGIS_IN_MEMORY === '1';
const dataFilePath = process.env.AEGIS_DATA_FILE ?? './data/aegis-store.json';
const storageDir = process.env.AEGIS_STORAGE_DIR ?? './data/blobs';
const databaseUrl = process.env.DATABASE_URL;

if (databaseUrl) {
  console.log('DATABASE_URL detected; PgStore schema adapter ready (local JSON cache active unless pg driver is attached).');
}

const app = await buildServer({
  useInMemoryDb,
  dataFilePath,
  storageDir,
});
await app.ready();
const url = await app.listen({ port, host });
console.log(`AegisQuest backend listening at ${url}`);

const shutdown = async () => {
  await app.close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
