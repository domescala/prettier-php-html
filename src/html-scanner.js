/**
 * A small streaming HTML tokenizer. It does not build a tree: it only tracks
 * where the text fed so far ends (in text, inside a tag, inside an attribute
 * value, inside <script>...) and records the sequence of start and end tags.
 *
 * It is fed in chunks, so the formatter can ask for the context at the exact
 * point where a PHP block appears, then feed the placeholder that replaces it.
 */

const RAW_TEXT = new Set(["script", "style", "textarea", "title"]);

/**
 * @typedef {"text" | "comment" | "tag" | "attr-name" | "attr-uq" | "attr-dq" | "attr-sq"
 *   | "script" | "style" | "rcdata" | "unsupported"} ContextKind
 * @typedef {{ kind: ContextKind, quote?: string | null, detail?: string }} Context
 */

export class HtmlScanner {
  constructor() {
    this.state = "DATA";
    /** Tag tokens, e.g. "<div", "</div". */
    this.tags = [];
    this.tagName = "";
    this.isEndTag = false;
    this.dashes = 0;
    this.raw = "";
    this.tail = "";
    // String and comment tracking inside <script> and <style>.
    this.quote = null;
    this.escaped = false;
    this.comment = null;
    this.prev = "";
  }

  /** @param {string} text */
  feed(text) {
    for (const c of text) this.step(c);
  }

  /** @returns {Context} */
  get context() {
    switch (this.state) {
      case "DATA":
        return { kind: "text" };
      case "COMMENT":
        return { kind: "comment" };
      case "BEFORE_ATTR_NAME":
      case "AFTER_ATTR_NAME":
      case "AFTER_ATTR_VALUE":
        return { kind: "tag" };
      case "ATTR_NAME":
        return { kind: "attr-name" };
      case "BEFORE_ATTR_VALUE":
      case "ATTR_VALUE_UQ":
        return { kind: "attr-uq" };
      case "ATTR_VALUE_DQ":
        return { kind: "attr-dq" };
      case "ATTR_VALUE_SQ":
        return { kind: "attr-sq" };
      case "RAW":
        if (this.raw === "script" || this.raw === "style") {
          return this.comment
            ? { kind: "comment" }
            : { kind: this.raw, quote: this.quote };
        }
        return { kind: "rcdata" };
      default:
        return { kind: "unsupported", detail: this.state };
    }
  }

  /** @param {string} c */
  step(c) {
    const ws = /\s/.test(c);
    switch (this.state) {
      case "DATA":
        if (c === "<") this.state = "TAG_OPEN";
        break;

      case "TAG_OPEN":
        if (/[A-Za-z]/.test(c)) {
          this.state = "TAG_NAME";
          this.tagName = c.toLowerCase();
          this.isEndTag = false;
        } else if (c === "/") {
          this.state = "END_TAG_OPEN";
        } else if (c === "!") {
          this.state = "MARKUP";
        } else if (c === "?") {
          this.state = "BOGUS";
        } else {
          this.state = c === "<" ? "TAG_OPEN" : "DATA";
        }
        break;

      case "END_TAG_OPEN":
        if (/[A-Za-z]/.test(c)) {
          this.state = "TAG_NAME";
          this.tagName = c.toLowerCase();
          this.isEndTag = true;
        } else {
          this.state = "BOGUS";
        }
        break;

      case "TAG_NAME":
        if (ws || c === "/" || c === ">") {
          this.tags.push((this.isEndTag ? "</" : "<") + this.tagName);
          if (c === ">") this.endTag();
          else this.state = "BEFORE_ATTR_NAME";
        } else {
          this.tagName += c.toLowerCase();
        }
        break;

      case "BEFORE_ATTR_NAME":
      case "AFTER_ATTR_VALUE":
        if (c === ">") this.endTag();
        else if (!ws && c !== "/") this.state = "ATTR_NAME";
        else this.state = "BEFORE_ATTR_NAME";
        break;

      case "ATTR_NAME":
        if (c === ">") this.endTag();
        else if (c === "=") this.state = "BEFORE_ATTR_VALUE";
        else if (ws) this.state = "AFTER_ATTR_NAME";
        else if (c === "/") this.state = "BEFORE_ATTR_NAME";
        break;

      case "AFTER_ATTR_NAME":
        if (c === ">") this.endTag();
        else if (c === "=") this.state = "BEFORE_ATTR_VALUE";
        else if (!ws) this.state = c === "/" ? "BEFORE_ATTR_NAME" : "ATTR_NAME";
        break;

      case "BEFORE_ATTR_VALUE":
        if (c === '"') this.state = "ATTR_VALUE_DQ";
        else if (c === "'") this.state = "ATTR_VALUE_SQ";
        else if (c === ">") this.endTag();
        else if (!ws) this.state = "ATTR_VALUE_UQ";
        break;

      case "ATTR_VALUE_DQ":
        if (c === '"') this.state = "AFTER_ATTR_VALUE";
        break;

      case "ATTR_VALUE_SQ":
        if (c === "'") this.state = "AFTER_ATTR_VALUE";
        break;

      case "ATTR_VALUE_UQ":
        if (ws) this.state = "BEFORE_ATTR_NAME";
        else if (c === ">") this.endTag();
        break;

      case "MARKUP":
        this.state = c === "-" ? "MARKUP_DASH" : "BOGUS";
        if (c === ">") this.state = "DATA";
        break;

      case "MARKUP_DASH":
        if (c === "-") {
          this.state = "COMMENT";
          this.dashes = 0;
        } else {
          this.state = c === ">" ? "DATA" : "BOGUS";
        }
        break;

      case "COMMENT":
        if (c === ">" && this.dashes >= 2) this.state = "DATA";
        else this.dashes = c === "-" ? this.dashes + 1 : 0;
        break;

      case "BOGUS":
        if (c === ">") this.state = "DATA";
        break;

      case "RAW":
        this.stepRaw(c, ws);
        break;
    }
  }

  endTag() {
    if (!this.isEndTag && RAW_TEXT.has(this.tagName)) {
      this.state = "RAW";
      this.raw = this.tagName;
      this.tail = "";
      this.quote = null;
      this.escaped = false;
      this.comment = null;
      this.prev = "";
    } else {
      this.state = "DATA";
    }
  }

  stepRaw(c, ws) {
    // The raw text ends at `</name` followed by whitespace, `/` or `>`,
    // even inside a JS string: that is how browsers parse it.
    const end = "</" + this.raw;
    if ((ws || c === "/" || c === ">") && this.tail.endsWith(end)) {
      this.tags.push(end);
      this.isEndTag = true;
      this.tagName = this.raw;
      if (c === ">") this.state = "DATA";
      else this.state = "BEFORE_ATTR_NAME";
      return;
    }
    this.tail = (this.tail + c.toLowerCase()).slice(-end.length);

    if (this.raw === "script" || this.raw === "style") this.trackCode(c);
  }

  /** Tracks JS/CSS strings and comments, so placeholders can keep their quotes. */
  trackCode(c) {
    const prev = this.prev;
    this.prev = c;

    if (this.comment === "line") {
      if (c === "\n") this.comment = null;
      return;
    }
    if (this.comment === "block") {
      if (prev === "*" && c === "/") {
        this.comment = null;
        this.prev = "";
      }
      return;
    }
    if (this.quote) {
      if (this.escaped) this.escaped = false;
      else if (c === "\\") this.escaped = true;
      else if (c === this.quote) this.quote = null;
      else if (c === "\n" && this.quote !== "`") this.quote = null;
      return;
    }
    if (prev === "/" && c === "*") {
      this.comment = "block";
      this.prev = "";
    } else if (prev === "/" && c === "/" && this.raw === "script") {
      this.comment = "line";
    } else if (c === "'" || c === '"' || (c === "`" && this.raw === "script")) {
      this.quote = c;
    }
  }
}

/**
 * The sequence of tag tokens of an HTML text, e.g. ["<div", "<p", "</p", "</div"].
 * @param {string} html
 */
export function tagSequence(html) {
  const scanner = new HtmlScanner();
  scanner.feed(html);
  return scanner.tags;
}
