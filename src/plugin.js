/**
 * Prettier plugin: parser "php-html" for .php and .phtml files.
 *
 * The parser keeps the file as one node; the printer formats it through
 * formatPhpHtml (an async embed, since it calls prettier.format twice).
 */
import { doc } from "prettier";
import * as phpPlugin from "@prettier/plugin-php";
import { formatPhpHtml } from "./format.js";

const { join, literalline } = doc.builders;

export const languages = [
  {
    name: "PHP+HTML",
    parsers: ["php-html"],
    extensions: [".php", ".phtml"],
    vscodeLanguageIds: ["php"],
  },
];

export const parsers = {
  "php-html": {
    parse: (text) => ({ type: "php-html-root", text }),
    astFormat: "php-html",
    locStart: () => 0,
    locEnd: (node) => node.text.length,
  },
};

export const printers = {
  "php-html": {
    print: () => "",
    getVisitorKeys: () => [],
    embed(path, options) {
      const node = path.node;
      if (node.type !== "php-html-root") return undefined;
      return async () => {
        // Prettier itself applies endOfLine to the printed document.
        const { formatted } = await formatPhpHtml(node.text, { ...options, endOfLine: "lf" });
        // literalline: no trimming of trailing whitespace (heredocs keep it).
        return join(literalline, formatted.split("\n"));
      };
    },
  },
};

// phpVersion, braceStyle, trailingCommaPHP... as in @prettier/plugin-php.
export const options = phpPlugin.options;

export const defaultOptions = { tabWidth: 4 };

export default { languages, parsers, printers, options, defaultOptions };
