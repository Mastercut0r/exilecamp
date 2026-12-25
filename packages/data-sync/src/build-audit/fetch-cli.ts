import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { fetchBuilds } from "./fetch.js";
import { FetchFailure } from "./snapshot-http.js";

const cache = fileURLToPath(new URL("../../.cache/build-audit/", import.meta.url));
process.chdir(resolve(cache, "../../../.."));
try {
  const report = await fetchBuilds(process.argv.slice(2), cache, process.env.BUILD_SNAPSHOT_URL);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(error instanceof FetchFailure ? error.message : "Check arguments, input file and snapshot cache.");
  process.exitCode = 1;
}
