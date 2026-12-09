// The repository root, from this file's own place in it, so a script finds the tree whatever its working directory.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
