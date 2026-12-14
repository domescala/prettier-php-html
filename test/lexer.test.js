import { test } from "node:test";
import assert from "node:assert/strict";
import { splitPhp } from "../src/php-lexer.js";
import { HtmlScanner, tagSequence } from "../src/html-scanner.js";

const phpTexts = (text) => splitPhp(text).filter((s) => s.type === "php").map((s) => s.text);

test("a ?> inside strings and block comments does not close PHP", () => {
  assert.deepEqual(phpTexts(`a<?php echo '?>'; /* ?> */ echo "?>" ?>b`), [
    `<?php echo '?>'; /* ?> */ echo "?>" ?>`,
  ]);
});

test("a line comment ends at ?>", () => {
  assert.deepEqual(phpTexts(`<?php // note ?>x<?= $a ?>`), [`<?php // note ?>`, `<?= $a ?>`]);
});

test("# starts a comment, #[ is an attribute", () => {
  assert.deepEqual(phpTexts(`<?php #[Attr] $a = 1; # c ?>x`), [`<?php #[Attr] $a = 1; # c ?>`]);
});

test("heredoc and nowdoc", () => {
  const source = `<?php $a = <<<EOT\n ?> \nEOT;\n$b = <<<'X'\n?>\n  X;\n?>after`;
  const [block] = splitPhp(source);
  assert.equal(block.text, source.slice(0, -"after".length));
  assert.equal(block.verbatim, true);
});

test("<?xml is HTML, short tags are PHP, unclosed PHP runs to the end", () => {
  const segments = splitPhp(`<?xml version="1.0"?><a><? echo 1 ?></a><?php\n$x = 1;\n`);
  assert.deepEqual(
    segments.map((s) => [s.type, s.text]),
    [
      ["html", `<?xml version="1.0"?><a>`],
      ["php", `<? echo 1 ?>`],
      ["html", `</a>`],
      ["php", `<?php\n$x = 1;\n`],
    ],
  );
  assert.equal(segments[3].closed, false);
});

test("echo blocks", () => {
  const [a, , b, , c] = splitPhp(`<?= $a ?>x<?php echo $b ?>x<?php if ($c): ?>`);
  assert.deepEqual([a.echo, b.echo, c.echo], [true, true, false]);
});

test("HTML contexts", () => {
  const at = (html) => {
    const s = new HtmlScanner();
    s.feed(html);
    return s.context;
  };
  assert.deepEqual(at(`<p>text `), { kind: "text" });
  assert.deepEqual(at(`<!-- c `), { kind: "comment" });
  assert.deepEqual(at(`<div `), { kind: "tag" });
  assert.deepEqual(at(`<div a="1" `), { kind: "tag" });
  assert.deepEqual(at(`<div data-`), { kind: "attr-name" });
  assert.deepEqual(at(`<div a=`), { kind: "attr-uq" });
  assert.deepEqual(at(`<div a="x `), { kind: "attr-dq" });
  assert.deepEqual(at(`<div a='x `), { kind: "attr-sq" });
  assert.deepEqual(at(`<script>var a = `), { kind: "script", quote: null });
  assert.deepEqual(at(`<script>var a = 'x `), { kind: "script", quote: "'" });
  assert.deepEqual(at(`<script>// it's\nvar a = "`), { kind: "script", quote: '"' });
  assert.deepEqual(at(`<style>a { content: "`), { kind: "style", quote: '"' });
  assert.deepEqual(at(`<textarea>`), { kind: "rcdata" });
  assert.equal(at(`<`).kind, "unsupported");
  assert.equal(at(`<!DOCTYPE `).kind, "unsupported");
});

test("tag sequence", () => {
  assert.deepEqual(
    tagSequence(`<!DOCTYPE html><div a="<p>"><!-- <b> --><script>if (a<b) "</div>"</script><br/></div>`),
    ["<div", "<script", "</script", "<br", "</div"],
  );
});
