/**
 * Splits a PHP file into alternating HTML and PHP segments.
 *
 * A PHP segment goes from its opening tag (`<?php`, `<?=` or a short `<?`)
 * to its closing `?>` inclusive, or to the end of the file. Strings, comments
 * and heredocs are skipped so that a `?>` inside them does not end the block.
 *
 * @typedef {{ type: "html", text: string }} HtmlSegment
 * @typedef {{
 *   type: "php",
 *   text: string,
 *   open: "<?php" | "<?=" | "<?",
 *   closed: boolean,
 *   echo: boolean,
 *   verbatim: boolean,
 *   lastCode: number,
 * }} PhpSegment
 *
 * `verbatim`: the block contains text whose lines must not be re-indented, as
 * re-indenting would change it or plugin-php prints it as it is: a multi-line
 * string, a heredoc, a multi-line block comment not aligned on `*`.
 * @typedef {HtmlSegment | PhpSegment} Segment
 */

/**
 * Finds the next PHP opening tag at or after `from`.
 * @returns {{ index: number, open: PhpSegment["open"], length: number } | null}
 */
function findOpenTag(text, from) {
  let i = text.indexOf("<?", from);
  while (i !== -1) {
    // `<?php` must be followed by whitespace or the end of the file.
    if (/^php(?=\s|$)/i.test(text.slice(i + 2, i + 6))) {
      return { index: i, open: "<?php", length: 5 };
    }
    if (text[i + 2] === "=") return { index: i, open: "<?=", length: 3 };
    // Short open tag: only when followed by whitespace, so `<?xml` stays HTML.
    if (/\s/.test(text[i + 2] ?? "")) return { index: i, open: "<?", length: 2 };
    i = text.indexOf("<?", i + 2);
  }
  return null;
}

/**
 * Scans PHP code from `start` (just after the opening tag) to the closing `?>`.
 * @returns {{ end: number, closed: boolean, verbatim: boolean, lastCode: number }}
 *   `end` is the index just past `?>`, or text.length when unclosed;
 *   `lastCode` the index of the last character of code (not whitespace or
 *   comment) before the end, or -1 if there is none.
 */
function scanPhpCode(text, start) {
  let i = start;
  let verbatim = false;
  let lastCode = -1;
  const n = text.length;

  while (i < n) {
    const c = text[i];
    const next = text[i + 1];

    if (c === "?" && next === ">") return { end: i + 2, closed: true, verbatim, lastCode };

    // Line comments end at a newline or right before `?>`.
    if ((c === "/" && next === "/") || (c === "#" && next !== "[")) {
      i += c === "#" ? 1 : 2;
      while (i < n && text[i] !== "\n" && !(text[i] === "?" && text[i + 1] === ">")) i++;
      continue;
    }

    if (c === "/" && next === "*") {
      const close = text.indexOf("*/", i + 2);
      const end = close === -1 ? n : close + 2;
      // plugin-php re-aligns the lines of a docblock-like comment (each line
      // starts with `*`) but prints any other block comment as it is.
      const lines = text.slice(i, end).split("\n").slice(1);
      if (lines.some((line) => !/^\s*\*/.test(line))) verbatim = true;
      i = end;
      continue;
    }

    if (c === "'" || c === '"' || c === "`") {
      i++;
      while (i < n && text[i] !== c) {
        if (text[i] === "\\") i++;
        else if (text[i] === "\n") verbatim = true;
        i++;
      }
      lastCode = Math.min(i, n - 1);
      i++;
      continue;
    }

    if (c === "<" && text.startsWith("<<<", i)) {
      const m = /^<<<[ \t]*(["']?)([A-Za-z_\x80-￿][A-Za-z0-9_\x80-￿]*)\1\r?\n/.exec(
        text.slice(i, i + 200),
      );
      if (m) {
        verbatim = true;
        const label = m[2];
        i += m[0].length;
        // The closing label is the first token of a line (PHP 7.3+ allows indent)
        // and must not be followed by an identifier character.
        const re = new RegExp(`(^|\\n)[ \\t]*${label}(?![A-Za-z0-9_\\x80-\\uffff])`, "g");
        re.lastIndex = i - 1;
        const close = re.exec(text);
        i = close ? close.index + close[0].length : n;
        lastCode = i - 1;
        continue;
      }
    }

    if (!/\s/.test(c)) lastCode = i;
    i++;
  }

  return { end: n, closed: false, verbatim, lastCode };
}

/** True if the code of a PHP block prints a value (`<?=`, `echo`, `print`). */
function isEchoBlock(open, body) {
  if (open === "<?=") return true;
  return /^\s*(echo|print)\b/i.test(body);
}

/**
 * @param {string} text
 * @returns {Segment[]}
 */
export function splitPhp(text) {
  /** @type {Segment[]} */
  const segments = [];
  let pos = 0;

  while (pos < text.length) {
    const tag = findOpenTag(text, pos);
    if (!tag) break;
    if (tag.index > pos) segments.push({ type: "html", text: text.slice(pos, tag.index) });

    const codeStart = tag.index + tag.length;
    const { end, closed, verbatim, lastCode } = scanPhpCode(text, codeStart);
    const body = text.slice(codeStart, closed ? end - 2 : end);
    segments.push({
      type: "php",
      text: text.slice(tag.index, end),
      open: tag.open,
      closed,
      echo: isEchoBlock(tag.open, body),
      verbatim,
      lastCode: lastCode === -1 ? -1 : lastCode - tag.index,
    });
    pos = end;
  }

  if (pos < text.length) segments.push({ type: "html", text: text.slice(pos) });
  return segments;
}
