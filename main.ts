// Package HUJAN HURUF — Letter Rain for submission.
// Run with: MAKEFUN_OUTPUT_DIR=out node main.ts
import { existsSync } from "node:fs";
import { cp, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const projectDirectory = dirname(fileURLToPath(import.meta.url));
const destination = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

const submissionLimits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

await mkdir(destination, { recursive: true });
await cp(join(projectDirectory, "game"), join(destination, "game"), {
  recursive: true,
});

const screenshotSource = join(projectDirectory, "screenshots");
if (existsSync(screenshotSource)) {
  await cp(screenshotSource, join(destination, "screenshots"), {
    recursive: true,
  });
}

try {
  const dossierContents = await buildDossier(destination, submissionLimits);
  await writeFile(join(destination, "dossier.json"), dossierContents, "utf8");
} catch (problem) {
  if (!(problem instanceof DossierError)) {
    throw problem;
  }
  console.error(`No dossier.json was written: ${problem.message}`);
  process.exitCode = 1;
}
