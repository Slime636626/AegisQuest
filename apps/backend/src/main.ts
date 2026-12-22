import { buildServer } from './server.js';

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? '0.0.0.0';
const useInMemoryDb = process.env.AEGIS_IN_MEMORY === '1';

const app = await buildServer({ useInMemoryDb });
await app.ready();
const url = await app.listen({ port, host });
console.log(`AegisQuest backend listening at ${url}`);
