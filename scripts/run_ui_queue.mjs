// =============================================================================
// run_ui_queue.mjs — runs the slow tests for run_tests.mjs, each in its own process, a few at a time
//
// A worker thread: workerData = { queue: ["file.mjs arguments", ...], atOnce }. Sends one message when all have ended: [{ status, output }, ...] in
// the order of the queue. Status 1: a test failed, or the process crashed or took more than 3 minutes.
// =============================================================================
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parentPort, workerData } from "node:worker_threads";

const { queue, atOnce } = workerData;
const results = [];
let next = 0;

const run = line => new Promise(resolve => {
  const [name, ...args] = line.split(" ");
  execFile(process.execPath, [fileURLToPath(new URL(`../js/tests/harness/${name}`, import.meta.url)), ...args], { timeout: 180000, maxBuffer: 1e8 },
    (error, stdout, stderr) => resolve({ status: error ? 1 : 0, output: stdout + stderr + (error ? `\n❌ ${line}: ${error.killed ? "stopped after 3 minutes" : `exit code ${error.code}`}` : "") }));
});
async function slot() { while (next < queue.length) { const i = next++; results[i] = await run(queue[i]); } }

await Promise.all(Array.from({ length: atOnce }, slot));
parentPort.postMessage(results);
