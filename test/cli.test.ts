import { Readable, Writable } from "node:stream";
import { describe, expect, it } from "vitest";

import { HELP, run } from "../src/cli.js";

class StringWritable extends Writable {
  data = "";
  override _write(chunk: Buffer | string, _enc: string, cb: (err?: Error | null) => void): void {
    this.data += typeof chunk === "string" ? chunk : chunk.toString("utf8");
    cb();
  }
}

function pipedStdin(input: string): Readable & { isTTY?: boolean } {
  const stream = Readable.from([input]) as Readable & { isTTY?: boolean };
  stream.isTTY = false;
  return stream;
}

function ttyStdin(): Readable & { isTTY?: boolean } {
  const stream = Readable.from([]) as Readable & { isTTY?: boolean };
  stream.isTTY = true;
  return stream;
}

describe("cli", () => {
  it("converts piped markdown to plaintext", async () => {
    const stdout = new StringWritable();
    const stderr = new StringWritable();

    const code = await run({
      argv: [],
      stdin: pipedStdin("This is **bold**."),
      stdout,
      stderr,
    });

    expect(code).toBe(0);
    expect(stdout.data).toBe("This is bold.\n");
    expect(stderr.data).toBe("");
  });

  it("preserves a trailing newline if the output already has one", async () => {
    const stdout = new StringWritable();
    const stderr = new StringWritable();

    const code = await run({
      argv: [],
      stdin: pipedStdin("hello\n"),
      stdout,
      stderr,
    });

    expect(code).toBe(0);
    expect(stdout.data).toBe("hello\n");
  });

  it("prints help and exits 0 when invoked on a TTY with no args", async () => {
    const stdout = new StringWritable();
    const stderr = new StringWritable();

    const code = await run({
      argv: [],
      stdin: ttyStdin(),
      stdout,
      stderr,
    });

    expect(code).toBe(0);
    expect(stdout.data).toBe(HELP);
  });

  it("prints help with --help", async () => {
    const stdout = new StringWritable();
    const stderr = new StringWritable();

    const code = await run({
      argv: ["--help"],
      stdin: pipedStdin("ignored"),
      stdout,
      stderr,
    });

    expect(code).toBe(0);
    expect(stdout.data).toBe(HELP);
  });

  it("prints version with --version", async () => {
    const stdout = new StringWritable();
    const stderr = new StringWritable();

    const code = await run({
      argv: ["--version"],
      stdin: pipedStdin("ignored"),
      stdout,
      stderr,
    });

    expect(code).toBe(0);
    expect(stdout.data).toMatch(/^\d+\.\d+\.\d+\n$/);
  });

  it("reads markdown from a file argument", async () => {
    const stdout = new StringWritable();
    const stderr = new StringWritable();
    const fixture = new URL("./fixtures/", import.meta.url);
    const fileArg = new URL("./" + (await pickAnyMdFixture(fixture)), fixture);

    const code = await run({
      argv: [fileArg.pathname],
      stdin: ttyStdin(),
      stdout,
      stderr,
    });

    expect(code).toBe(0);
    expect(stdout.data.length).toBeGreaterThan(0);
    expect(stderr.data).toBe("");
  });

  it("rejects multiple file arguments", async () => {
    const stdout = new StringWritable();
    const stderr = new StringWritable();

    const code = await run({
      argv: ["a.md", "b.md"],
      stdin: ttyStdin(),
      stdout,
      stderr,
    });

    expect(code).toBe(2);
    expect(stderr.data).toContain("expected at most one file");
  });
});

async function pickAnyMdFixture(dirUrl: URL): Promise<string> {
  const { readdir } = await import("node:fs/promises");
  const entries = await readdir(dirUrl);
  const md = entries.find((e) => e.endsWith(".md"));
  if (!md) throw new Error("no .md fixture found");
  return md;
}
