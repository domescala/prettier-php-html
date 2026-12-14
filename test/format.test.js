import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as prettier from "prettier";
import * as phpPlugin from "@prettier/plugin-php";
import { formatPhpHtml } from "../src/format.js";
import { splitPhp } from "../src/php-lexer.js";
import plugin from "../src/plugin.js";

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const sources = readdirSync(new URL("./fixtures/", import.meta.url)).filter(
  (f) => f.endsWith(".php") && !f.includes(".expected."),
);
const php = (text) => splitPhp(text).filter((s) => s.type === "php").length;

test("snapshots", async () => {
  for (const name of ["page", "tricky", "semicolon", "short-tags"]) {
    const { formatted, htmlFormatted } = await formatPhpHtml(fixture(`${name}.php`));
    assert.equal(htmlFormatted, true, name);
    assert.equal(formatted, fixture(`${name}.expected.php`), name);
  }
});

test("idempotent and keeps every PHP block", async () => {
  for (const name of sources) {
    const source = fixture(name);
    const once = await formatPhpHtml(source);
    const twice = await formatPhpHtml(once.formatted);
    assert.equal(twice.formatted, once.formatted, name);
    assert.equal(php(once.formatted), php(source), name);
  }
});

test("unsafe HTML is left exactly as it was, the PHP is still formatted", async () => {
  const html = (text) => splitPhp(text).filter((s) => s.type === "html").map((s) => s.text);
  for (const name of ["unbalanced.php", "header.php", "tagname.php"]) {
    const source = fixture(name);
    const result = await formatPhpHtml(source);
    assert.equal(result.htmlFormatted, false, name);
    assert.ok(result.skipped, name);
    assert.deepEqual(html(result.formatted), html(source), name);
  }
  // The PHP blocks are aligned with the line where they start.
  const { formatted } = await formatPhpHtml("<div>\n  <p>a</p>\n  <?php\nfoo( 1 );\nbar();\n?>\n");
  assert.equal(formatted, "<div>\n  <p>a</p>\n  <?php\n  foo(1);\n  bar();\n  ?>\n");
});

test("stable when formatted again", async () => {
  const cases = [
    // plugin-php alone adds a blank line before a final `?>` at each run.
    "Test\n\n<code>\n  <p>uno</p>\n  <?php\n  var1;\n  var2;\n   ?>\n",
    "<div><p>a</p>\n<?php\nfoo();\nbar();\n?>",
    "<?php\nfoo();\nbar();\n?>\n<?php\nbaz();\nqux();\n?>\n",
    // A block comment not aligned on `*` is printed as it is by plugin-php:
    // re-indenting it would move it further at each run.
    "<div><section>\n<?php\n/*\n  nota\n    rientrata\n*/\nfoo();\nbar();\n?>\n</section></div>\n",
    "<div><section>\n<?php\n/*\n * nota\n */\nfoo();\nbar();\n?>\n</section></div>\n",
  ];
  for (const source of cases) {
    const once = (await formatPhpHtml(source)).formatted;
    const twice = (await formatPhpHtml(once)).formatted;
    assert.equal(twice, once, source);
  }
});

test("a PHP-only file is formatted as plugin-php does", async () => {
  const source = fixture("classonly.php");
  const { formatted } = await formatPhpHtml(source);
  assert.equal(formatted, await prettier.format(source, { parser: "php", plugins: [phpPlugin], tabWidth: 4 }));
});

test("keeps the quotes around PHP output", async () => {
  const { formatted } = await formatPhpHtml(
    `<div class='a <?= $b ?>' title='<?= $t ?>'><script>var s = '<?= $s ?>'; var d = "<?= $d ?>";</script></div>`,
  );
  assert.match(formatted, /class='a <\?= \$b \?>'/);
  assert.match(formatted, /title='<\?= \$t \?>'/);
  assert.match(formatted, /var s = '<\?= \$s \?>';/);
  assert.match(formatted, /var d = "<\?= \$d \?>";/);
});

test("indents multi-line PHP blocks to their HTML level", async () => {
  const { formatted } = await formatPhpHtml(`<div><section>\n<?php\n$a = 1;\n$b = 2;\n?>\n</section></div>\n`);
  assert.equal(
    formatted,
    `<div>\n    <section>\n        <?php\n        $a = 1;\n        $b = 2;\n        ?>\n    </section>\n</div>\n`,
  );
});

test("PHP blocks in attributes and between attributes", async () => {
  const { formatted, htmlFormatted } = await formatPhpHtml(
    `<input   type="checkbox" <?= $c ? 'checked' : '' ?>   value=<?= $v ?>   data-<?= $k ?>="1">`,
  );
  assert.equal(htmlFormatted, true);
  // The placeholders are as wide as the PHP, so the tag is too long for one line.
  assert.equal(
    formatted,
    `<input\n    type="checkbox"\n    <?= $c ? "checked" : "" ?>\n    value="<?= $v ?>"\n    data-<?= $k ?>="1"\n/>\n`,
  );
});

test("line endings", async () => {
  const source = "<ul><li><?= $a ?></li><li>b</li></ul>\r\n";
  const crlf = await formatPhpHtml(source, { endOfLine: "crlf" });
  assert.equal(crlf.formatted, "<ul>\r\n    <li><?= $a ?></li>\r\n    <li>b</li>\r\n</ul>\r\n");
  const auto = await formatPhpHtml(source, { endOfLine: "auto" });
  assert.equal(auto.formatted, crlf.formatted);
  const lf = await formatPhpHtml(source);
  assert.equal(lf.formatted, crlf.formatted.replace(/\r\n/g, "\n"));
});

test("options reach both passes", async () => {
  const { formatted } = await formatPhpHtml(`<div><?php if($a){ echo 'x'; } ?></div>`, {
    tabWidth: 2,
    singleQuote: true,
  });
  assert.equal(formatted, `<div>\n  <?php if ($a) {\n    echo 'x';\n  } ?>\n</div>\n`);
});

test("the Prettier plugin gives the same result", async () => {
  for (const name of sources) {
    const source = fixture(name);
    const viaPlugin = await prettier.format(source, { filepath: name, plugins: [plugin] });
    assert.equal(viaPlugin, (await formatPhpHtml(source)).formatted, name);
  }
});

test("adds the ; that ?> implies, only where a statement is left open", async () => {
  // Without it plugin-php drops everything after `<?php test ?>`.
  const cases = {
    "<p>a</p>\n<?php test ?>\n<p>b</p>\n": "<p>a</p>\n<?php test; ?>\n<p>b</p>\n",
    "<p>a</p>\n<?php Foo::BAR ?>\n<p>b</p>\n": "<p>a</p>\n<?php Foo::BAR; ?>\n<p>b</p>\n",
    // Without the ; plugin-php drops the HTML between the blocks and merges them.
    "<code>\n  <p>uno</p>\n  <?php var1 ?>\n  <p>due</p>\n</code>\n  <p>tre</p>\n  <?php var2; ?>\n":
      "<code>\n    <p>uno</p>\n    <?php var1; ?>\n    <p>due</p>\n</code>\n<p>tre</p>\n<?php var2; ?>\n",
    "<?php if ($a): ?><p>a</p><?php else: ?><p>b</p><?php endif ?>\n":
      "<?php if ($a): ?>\n<p>a</p>\n<?php else: ?>\n<p>b</p>\n<?php endif; ?>\n",
    "<?php if ($a) { ?><p>a</p><?php } ?>\n": "<?php if ($a) { ?>\n<p>a</p>\n<?php } ?>\n",
    "<p>a</p><?php // note ?>\n": "<p>a</p>\n<?php\n// note\n?>\n",
    "<p>a</p><?= TEST ?>\n": "<p>a</p>\n<?= TEST ?>\n",
  };
  for (const [source, expected] of Object.entries(cases)) {
    assert.equal((await formatPhpHtml(source)).formatted, expected, source);
  }
});

test("short open tags are formatted and stay short", async () => {
  const { formatted } = await formatPhpHtml(
    "<ul><? foreach($a as $x): ?><li><? echo strtoupper( $x ) ?></li><? endforeach ?></ul>\n<?\n$y=[1,2];\nfoo( $y )\n?>\n",
  );
  assert.equal(
    formatted,
    "<ul>\n    <? foreach ($a as $x): ?>\n    <li><? echo strtoupper($x); ?></li>\n    <? endforeach; ?>\n</ul>\n<?\n$y = [1, 2];\nfoo($y);\n?>\n",
  );
  // `<?xml` is not a short tag.
  assert.match((await formatPhpHtml(`<?xml version="1.0"?>\n<a><?= $b ?></a>\n`)).formatted, /^<\?xml/);
});

test("a PHP syntax error is reported, not swallowed", async () => {
  await assert.rejects(formatPhpHtml(`<div><?php if ( ?></div>`));
});
