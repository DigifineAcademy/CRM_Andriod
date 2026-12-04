import { buildApp } from "./app.js";
import { config } from "./config.js";
import { startJobs } from "./jobs.js";

const app = await buildApp();
await app.listen({ port: config.port, host: "0.0.0.0" });
if (config.runJobs) startJobs((msg, err) => app.log.error({ err }, msg));
