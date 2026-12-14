#!/usr/bin/env node
import { readFile, writeFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import * as prettier from "prettier";
import { formatPhpHtml } from "../src/format.js";

const USAGE = `Usage: prettier-php-html [--write | --check] [--verbose] <file|dir>...

  (no flag)   print the formatted file to stdout
  --write     rewrite the files in place
  --check     list the files that are not formatted; exit code 1 if any
  --verbose   say for which files the HTML was left as is, and why

Directories are searched for .php and .phtml files (node_modules and vendor
are skipped). Options come from the Prettier configuration (.prettierrc...).`;

const EXTENSIONS = new Set([".php", ".phtml"]);
const SKIP_DIRS = new Set(["node_modules", "vendor", ".git"]);

async function* collect(target) {
  const info = await stat(target);
  if (info.isFile()) {
    yield target;
    return;
  }
  for (const entry of await readdir(target, { withFileTypes: true })) {
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* collect(full);
    } else if (EXTENSIONS.has(path.extname(entry.name))) {
      yield full;
    }
  }
}

async function main(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith("--")));
  const targets = argv.filter((a) => !a.startsWith("--"));
  const unknown = [...flags].filter((f) => !["--write", "--check", "--verbose", "--help"].includes(f));

  if (flags.has("--help") || targets.length === 0 || unknown.length) {
    if (unknown.length) console.error(`Unknown option: ${unknown.join(", ")}`);
    console.error(USAGE);
    return flags.has("--help") ? 0 : 2;
  }

  const write = flags.has("--write");
  const check = flags.has("--check");
  const verbose = flags.has("--verbose");
  let unformatted = 0;
  let errors = 0;

  for (const target of targets) {
    for await (const file of collect(target)) {
      try {
        const source = await readFile(file, "utf8");
        const config = (await prettier.resolveConfig(file)) ?? {};
        const { formatted, skipped } = await formatPhpHtml(source, config);

        if (skipped && (verbose || !(write || check))) {
          console.error(`${file}: HTML left as is, only PHP formatted: ${skipped}`);
        }
        if (check) {
          if (formatted !== source) {
            console.log(file);
            unformatted++;
          }
        } else if (write) {
          if (formatted !== source) {
            await writeFile(file, formatted);
            console.log(`${file} (formatted)`);
          } else if (verbose) {
            console.log(`${file} (unchanged)`);
          }
        } else {
          process.stdout.write(formatted);
        }
      } catch (error) {
        errors++;
        console.error(`${file}: ${error.message}`);
      }
    }
  }

  if (errors) return 2;
  return check && unformatted ? 1 : 0;
}

process.exitCode = await main(process.argv.slice(2));
