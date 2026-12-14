import * as prettier from "prettier";
import * as phpPlugin from "@prettier/plugin-php";
import { splitPhp } from "./php-lexer.js";
import { HtmlScanner, tagSequence } from "./html-scanner.js";

/** Options forwarded to the PHP pass. */
const PHP_OPTIONS = [
  "printWidth",
  "tabWidth",
  "useTabs",
  "singleQuote",
  "trailingCommaPHP",
  "braceStyle",
  "phpVersion",
];

/** Options forwarded to the HTML pass (and to the CSS/JS embedded in it). */
const HTML_OPTIONS = [
  "printWidth",
  "tabWidth",
  "useTabs",
  "singleQuote",
  "semi",
  "trailingComma",
  "bracketSpacing",
  "bracketSameLine",
  "arrowParens",
  "quoteProps",
  "objectWrap",
  "htmlWhitespaceSensitivity",
  "embeddedLanguageFormatting",
  "singleAttributePerLine",
];

/** Raised when the HTML pass cannot be applied safely. */
export class HtmlPassSkipped extends Error {}

function pick(options, keys) {
  const out = {};
  for (const key of keys) if (options[key] !== undefined) out[key] = options[key];
  return out;
}

/** A placeholder prefix that does not already occur in the text. */
function choosePrefix(text) {
  for (let i = 0; ; i++) {
    const prefix = "_ph" + (i === 0 ? "" : i.toString(36) + "z");
    if (!new RegExp(prefix + "\\d").test(text)) return prefix;
  }
}

/**
 * Builds the placeholder for a PHP block in the given HTML context.
 * `insert` goes into the HTML; `search` is what to look for after formatting.
 * Placeholders are as wide as the PHP code, so line breaks are decided as if
 * the code were there; a multi-line block gets a full-width placeholder, so
 * that Prettier gives it lines of its own.
 */
function makePlaceholder(prefix, id, segment, context, printWidth) {
  const base = `${prefix}${id}_`;
  const width = segment.text.includes("\n") ? printWidth : segment.text.length;
  const pad = (extra) => base + "x".repeat(Math.max(0, width - base.length - extra));
  const padded = pad(0);
  const same = (s) => ({ insert: s, search: s });

  switch (context.kind) {
    case "text":
      return segment.echo ? same(padded) : same(`<!--${pad(7)}-->`);
    case "comment":
    case "rcdata":
    case "attr-name":
    case "attr-uq":
    case "attr-dq":
      return same(padded);
    case "tag":
      return { insert: ` ${padded} `, search: padded };
    case "attr-sq":
      // A `"` in the value makes Prettier keep the single quotes. Some
      // attributes (class) are always printed with double quotes: then the
      // `"` comes back as `&quot;` and the quotes are switched back.
      return { insert: padded + '"', search: padded + '"', requoted: padded + "&quot;" };
    case "script":
    case "style":
      // Inside a string, a quote of the other kind makes Prettier keep the
      // original quotes, so the PHP output lands in the same kind of string.
      if (context.quote === "'") return same(padded + '"');
      if (context.quote === '"') return same(padded + "'");
      if (context.quote === "`") return same(padded);
      return segment.echo ? same(padded) : same(`/*${pad(4)}*/`);
    default:
      throw new HtmlPassSkipped(
        `PHP block in an unsupported HTML position (${context.detail ?? context.kind}): ` +
          JSON.stringify(segment.text.slice(0, 40)),
      );
  }
}

/** Leading whitespace of the line containing `index`. */
function indentAt(text, index) {
  const lineStart = text.lastIndexOf("\n", index - 1) + 1;
  return /^[ \t]*/.exec(text.slice(lineStart))[0];
}

/**
 * Moves the continuation lines of a multi-line PHP block to the indentation
 * of the line where the block now starts, keeping their relative indentation.
 */
function reindent(segment, indent) {
  if (!segment.text.includes("\n") || segment.verbatim) return segment.text;
  const [first, ...rest] = segment.text.split("\n");
  const levels = rest.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)[0].length);
  const min = levels.length ? Math.min(...levels) : 0;
  return [first, ...rest.map((l) => (l.trim() ? indent + l.slice(min) : ""))].join("\n");
}

/** Re-indents each multi-line PHP block of a text to the line where it starts. */
function reindentBlocks(text) {
  let out = "";
  for (const segment of splitPhp(text)) {
    out += segment.type === "php" ? reindent(segment, indentAt(out, out.length)) : segment.text;
  }
  return out;
}

/**
 * Prettier moved a single-quoted attribute value containing the placeholder at
 * `index` to double quotes: switch it back. The value had no `"` of its own
 * (Prettier escaped ours as &quot;), so the nearest `"` on each side are the
 * attribute's quotes.
 */
function restoreSingleQuotes(text, index, placeholder) {
  const open = text.lastIndexOf('"', index);
  const close = text.indexOf('"', index + placeholder.length);
  if (open === -1 || close === -1 || text[open - 1] !== "=") {
    throw new HtmlPassSkipped("could not restore the quotes of an attribute containing PHP");
  }
  return text.slice(0, open) + "'" + text.slice(open + 1, close) + "'" + text.slice(close + 1);
}

/** PHP code with indentation ignored, to check that only whitespace changed. */
function phpFingerprint(text) {
  return splitPhp(text)
    .filter((s) => s.type === "php")
    .map((s) => s.text.replace(/\n[ \t]*/g, "\n"));
}

function sameList(a, b) {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/**
 * The HTML pass: replaces PHP blocks with placeholders, formats the result as
 * HTML, restores the blocks and checks that nothing but layout changed.
 * Throws HtmlPassSkipped when that cannot be done safely.
 */
async function formatHtmlPass(text, options) {
  const segments = splitPhp(text);
  const prefix = choosePrefix(text);
  const scanner = new HtmlScanner();
  const blocks = [];
  let html = "";

  for (const segment of segments) {
    if (segment.type === "html") {
      html += segment.text;
      scanner.feed(segment.text);
      continue;
    }
    const placeholder = makePlaceholder(
      prefix,
      blocks.length,
      segment,
      scanner.context,
      options.printWidth ?? 80,
    );
    blocks.push({ segment, ...placeholder });
    html += placeholder.insert;
    scanner.feed(placeholder.insert);
  }

  let formatted;
  try {
    formatted = await prettier.format(html, {
      ...pick(options, HTML_OPTIONS),
      parser: "html",
      endOfLine: "lf",
    });
  } catch (error) {
    throw new HtmlPassSkipped(`the HTML does not parse: ${error.message.split("\n")[0]}`);
  }

  if (!sameList(tagSequence(html), tagSequence(formatted))) {
    throw new HtmlPassSkipped(
      "Prettier would add or remove HTML tags (unbalanced HTML, e.g. tags opened in one PHP branch or file and closed in another)",
    );
  }

  for (const block of blocks) {
    if (block.requoted && formatted.includes(block.requoted)) {
      formatted = restoreSingleQuotes(formatted, formatted.indexOf(block.requoted), block.requoted);
      block.search = block.requoted;
    }
  }

  let out = "";
  let last = 0;
  for (const block of blocks) {
    const index = formatted.indexOf(block.search, last);
    if (index === -1 || formatted.indexOf(block.search, index + 1) !== -1) {
      throw new HtmlPassSkipped(
        `a PHP block was moved or altered by the HTML formatter: ${JSON.stringify(block.segment.text.slice(0, 40))}`,
      );
    }
    out += formatted.slice(last, index) + reindent(block.segment, indentAt(formatted, index));
    last = index + block.search.length;
  }
  out += formatted.slice(last);

  if (!sameList(phpFingerprint(text), phpFingerprint(out))) {
    throw new HtmlPassSkipped("the PHP code would change after the HTML pass");
  }
  try {
    await prettier.format(out, { parser: "php", plugins: [phpPlugin] });
  } catch (error) {
    throw new HtmlPassSkipped(`the result is not valid PHP: ${error.message.split("\n")[0]}`);
  }
  return out;
}

/**
 * Formats a PHP file: the PHP with @prettier/plugin-php, the HTML around it
 * (with its CSS and JS) with Prettier's HTML formatter.
 *
 * If the HTML pass cannot be applied safely, the file is returned with its
 * HTML unchanged and only its PHP formatted, and `skipped` says why.
 *
 * @param {string} source
 * @param {Record<string, unknown>} [options] Prettier options.
 * @returns {Promise<{ formatted: string, htmlFormatted: boolean, skipped?: string }>}
 */
export async function formatPhpHtml(source, userOptions = {}) {
  // One indentation for both languages; 4 is the PHP convention (PSR-12).
  const options = { ...userOptions, tabWidth: userOptions.tabWidth ?? 4 };
  const eol =
    options.endOfLine === "crlf" || (options.endOfLine === "auto" && source.includes("\r\n"))
      ? "\r\n"
      : options.endOfLine === "cr"
        ? "\r"
        : "\n";
  const text = source.replace(/\r\n?/g, "\n");
  const finish = (formatted, extra) => ({
    formatted: eol === "\n" ? formatted : formatted.replace(/\n/g, eol),
    ...extra,
  });

  const segments = splitPhp(text);

  // Pass 1: the PHP blocks.
  const phpFormatted = await formatPhpBlocks(segments, options);
  if (!segments.some((s) => s.type === "html" && s.text.trim())) {
    return finish(phpFormatted, { htmlFormatted: false });
  }

  // Pass 2: the HTML around the PHP.
  try {
    return finish(await formatHtmlPass(phpFormatted, options), { htmlFormatted: true });
  } catch (error) {
    if (!(error instanceof HtmlPassSkipped)) throw error;
    // Fallback: the HTML exactly as it was; the PHP blocks formatted, and
    // aligned with the line where they start.
    return finish(reindentBlocks(phpFormatted), { htmlFormatted: false, skipped: error.message });
  }
}

/** Stands for an HTML part in the skeleton given to plugin-php. */
const SKELETON_HTML = "\n<i>\n";

/** plugin-php would damage the file. */
export class PluginPhpError extends Error {}

/** Last characters of code after which `?>` needs no `;`. */
const NO_SEMICOLON_AFTER = new Set([";", "{", "}", ":"]);

/**
 * A PHP block as plugin-php needs it:
 * - a short open tag `<?` becomes `<?php`: plugin-php reads `<?` as HTML;
 * - a statement left open before `?>` gets its `;`. PHP reads `?>` as a `;`,
 *   so this changes nothing, but plugin-php's parser needs it: `<?php test ?>`
 *   (a bare name) makes it drop the rest of the file. Not after `{`, `}` or
 *   `:` (`if (...):`, `else:`), and not in an empty block or a comment.
 */
function preparePhpBlock(segment) {
  let text = segment.text;
  const last = segment.lastCode;
  if (segment.closed && segment.open !== "<?=" && last !== -1 && !NO_SEMICOLON_AFTER.has(text[last])) {
    text = text.slice(0, last + 1) + ";" + text.slice(last + 1);
  }
  if (segment.open === "<?") text = "<?php" + text.slice(2);
  return text;
}

/** The non-whitespace text of the HTML parts of a file. */
function htmlContent(segments) {
  return segments
    .filter((s) => s.type === "html")
    .map((s) => s.text.replace(/\s+/g, ""))
    .join("");
}

/**
 * Pass 1: formats the PHP blocks with plugin-php. Returns the file with its
 * PHP blocks formatted and its HTML unchanged.
 *
 * plugin-php works on a skeleton of the file, where each HTML part is replaced
 * by a marker. The blocks keep their whole-file context (`foreach (...) { ?>
 * ... <?php } ?>`), but the HTML around them has no effect: their line width
 * is not cut by the HTML before them on the same line (their final column is
 * only known after the HTML pass), and every block gets the same treatment.
 *
 * Where PHP sees no HTML, only the newline that `?>` swallows, the skeleton has
 * no marker either: `switch (...): ?>\n<?php case 1: ?>` is not valid with
 * HTML in between. And a marker always follows the last block: plugin-php adds
 * a blank line before a `?>` that ends the file at each run.
 */
async function formatPhpBlocks(segments, options) {
  const blocks = segments.filter((s) => s.type === "php");
  let skeleton = segments
    .map((s, i) => {
      if (s.type === "php") return preparePhpBlock(s);
      const swallowedNewlineOnly = s.text === "\n" && i > 0 && segments[i - 1].closed;
      return swallowedNewlineOnly ? "\n" : SKELETON_HTML;
    })
    .join("");
  if (blocks.at(-1)?.closed) skeleton += SKELETON_HTML;

  const output = await prettier.format(skeleton, {
    ...pick(options, PHP_OPTIONS),
    parser: "php",
    plugins: [phpPlugin],
    endOfLine: "lf",
  });

  // plugin-php must keep every block and every marker.
  const before = splitPhp(skeleton);
  const after = splitPhp(output);
  const formatted = after.filter((s) => s.type === "php");
  if (
    formatted.length !== blocks.length ||
    formatted.some((b, i) => b.closed !== blocks[i].closed) ||
    htmlContent(before) !== htmlContent(after)
  ) {
    throw new PluginPhpError(
      "@prettier/plugin-php would lose part of the file (a plugin-php bug): file left unformatted",
    );
  }

  let k = 0;
  return segments
    .map((s) => {
      if (s.type === "html") return s.text;
      const text = formatted[k++].text;
      // Give back their short open tag to the blocks that had one.
      return s.open === "<?" && text.startsWith("<?php") ? "<?" + text.slice(5) : text;
    })
    .join("");
}
