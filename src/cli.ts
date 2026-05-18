import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type { Readable, Writable } from "node:stream";
import { fileURLToPath } from "node:url";

import { markdownToBoring } from "./index.js";

const require = createRequire(import.meta.url);
const pkg = require("../package.json") as { version: string };

export const HELP = `Usage:
  markdown2boring [file]
  markdown2boring < file
  cmd | markdown2boring

Reads markdown from <file> or stdin and writes plaintext to stdout.

Options:
  -h, --help     Show this help and exit
  -v, --version  Show version and exit

Examples:
  pbpaste | markdown2boring | pbcopy
  markdown2boring notes.md
  echo "**bold**" | markdown2boring
`;

export interface RunIO {
  argv: string[];
  stdin: Readable & { isTTY?: boolean };
  stdout: Writable;
  stderr: Writable;
}

async function readAll(stream: Readable): Promise<string> {
  let data = "";
  stream.setEncoding("utf8");
  for await (const chunk of stream) {
    data += chunk;
  }
  return data;
}

export async function run(io: RunIO): Promise<number> {
  const { argv, stdin, stdout, stderr } = io;

  if (argv.includes("-h") || argv.includes("--help")) {
    stdout.write(HELP);
    return 0;
  }
  if (argv.includes("-v") || argv.includes("--version")) {
    stdout.write(`${pkg.version}\n`);
    return 0;
  }

  const positional = argv.filter((a) => !a.startsWith("-"));
  if (positional.length > 1) {
    stderr.write(`markdown2boring: expected at most one file, got ${positional.length}\n`);
    stderr.write(HELP);
    return 2;
  }

  let input: string;
  if (positional.length === 1) {
    input = await readFile(positional[0]!, "utf8");
  } else if (stdin.isTTY) {
    stdout.write(HELP);
    return 0;
  } else {
    input = await readAll(stdin);
  }

  const output = markdownToBoring(input);
  stdout.write(output);
  if (output.length > 0 && !output.endsWith("\n")) {
    stdout.write("\n");
  }
  return 0;
}

const isEntryPoint =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isEntryPoint) {
  run({
    argv: process.argv.slice(2),
    stdin: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
  }).then(
    (code) => process.exit(code),
    (err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      process.stderr.write(`markdown2boring: ${message}\n`);
      process.exit(1);
    },
  );
}
