import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const place = process.argv[2], forever = [process.execPath, ["-e", "setTimeout(() => {}, 10000)"]];
writeFileSync("pid.txt", String(process.pid));
setTimeout(() => process.exit(0), 10000);
let browser = 0;
// Like speed.mjs, where Playwright closes its browser on the way out. One that is deaf ignores it.
process.on("SIGTERM", () => { if (place === "deaf") return; try { process.kill(browser, "SIGKILL"); } catch {} process.exit(1); });
console.log("started " + place);
if (place === "slow") setTimeout(() => console.log("✓ slow is within every limit"), 600);
else if (place === "leaky") { writeFileSync("browser.txt", String(spawn(...forever, { stdio: ["ignore", "inherit", "inherit"] }).pid)); setTimeout(() => console.log("✓ leaky is within every limit"), 100); setTimeout(() => process.exit(0), 150); }
else {
  // Like Playwright's browser, in a process group of its own.
  browser = spawn(...forever, { detached: true, stdio: "ignore" }).pid;
  writeFileSync("browser.txt", String(browser));
  setTimeout(() => console.log("said late " + place), 550);
  setTimeout(() => { writeFileSync("late.txt", "late"); console.log("measured " + place); }, 1500);
}