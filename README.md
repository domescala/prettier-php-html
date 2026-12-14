[Leggi in italiano](./README.it.md)

<div align="center">

# Prettier PHP + HTML

**Formatter for PHP files that contain HTML.**
PHP with `@prettier/plugin-php`, HTML with `Prettier`.

<br/>

![badge](https://shieldcn.dev/badge/node.js-339950.svg?size=xs&split=true&logo=ri%3AFaNodeJs&labelColor=2e8547) ![badge](https://shieldcn.dev/badge/Prettier-F7B93E.svg?size=xs&split=true&logo=prettier&labelColor=dca435) ![badge](https://shieldcn.dev/badge/Prettier/plugin--php-59407e.svg?size=xs&split=true&logo=prettier&labelColor=473266)

![badge](https://shieldcn.dev/badge/AI%20Assisted-abcde3.svg?size=xs&mode=light&split=true&logo=ri%3AFaRobot&color=f38ec0&labelColor=3e3f40) ![badge](https://shieldcn.dev/badge/License-MIT-abcde3.svg?size=xs&split=true&logo=ri%3ATbLicense&color=4576c7&labelColor=3e3f40)

</div>

<br/>

## 💡 Concept

PHP formatters only work on the sections inside the `<?php ?>` tags, and leave the code outside them, written in HTML, untouched.

The idea is a formatter **that works in isolation**, first on the PHP sections and then on the HTML ones. Just like Prettier already does with the JS and CSS written inside an HTML file.

<br/>

## 📦 Contents

<table>
  <tr>
    <td width="33%" valign="top">
    <h4>🐘 PHP</h4>
    Formatted with <a href="https://github.com/prettier/plugin-php"><code>@prettier/plugin-php</code></a>, including the alternative syntax <code>foreach: ... endforeach</code>.<br/><br/></td>
    <td width="33%" valign="top">
    <h4>🧱 HTML, CSS and JS</h4>
    Indented with Prettier's HTML formatter, which also handles <code>&lt;style&gt;</code> and <code>&lt;script&gt;</code>.<br/><br/></td>
    <td width="33%" valign="top">
    <h4>🛡️ File first</h4>
    If the HTML cannot be formatted safely, it stays <b>identical</b> and only the PHP is formatted.<br/><br/></td>
  </tr>
  <tr>
    <td valign="top">
    <h4><a href="#-configuration">🔌 Prettier plugin</a></h4>
    <ul><li>Works with the Prettier CLI</li><li>Works with VS Code</li><li>Reads your <code>.prettierrc</code></li></ul><br/></td>
    <td valign="top">
    <h4><a href="#-dedicated-cli">⌨️ Dedicated CLI</a></h4>
    <ul><li><code>--write</code> and <code>--check</code></li><li>Tells you when and why it left the HTML as it was</li></ul><br/></td>
    <td valign="top">
    <h4><a href="#-as-a-library">📚 Library</a></h4>
    <code>formatPhpHtml(source, options)</code> to use it from your own scripts.<br/><br/></td>
  </tr>
</table>

<br/>

## ✨ Example

Before:

```php
<div   class='page <?= $active?'on':'' ?>'><h1>Hello <?= htmlspecialchars($name) ?>!</h1>
<ul>
<?php foreach($items as $i=>$item): ?>
<li data-index="<?= $i ?>"   class="item"><?php echo badge( $item ); ?></li>
<?php endforeach; ?>
</ul>
<script>
const items = <?= json_encode($items) ?>;
function go(){return items.map(i=>i.toUpperCase())}
</script>
</div>
```

After:

```php
<div class='page <?= $active ? "on" : "" ?>'>
    <h1>Hello <?= htmlspecialchars($name) ?>!</h1>
    <ul>
        <?php foreach ($items as $i => $item): ?>
        <li data-index="<?= $i ?>" class="item"><?php echo badge($item); ?></li>
        <?php endforeach; ?>
    </ul>
    <script>
        const items = <?= json_encode($items) ?>;
        function go() {
            return items.map((i) => i.toUpperCase());
        }
    </script>
</div>
```

More complete examples are in [test/fixtures/](test/fixtures/): the `*.php` files are the inputs and the `*.expected.php` files the outputs.

<br/>

## ⚙️ Configuration

> [!IMPORTANT]
> Requires **Node.js 18** or later and **Prettier 3**.

### 1️⃣ Install the package

<table>
<tr><td width="50%" valign="top">

#### **🌐 From GitHub** (recommended)

In the PHP project:

```bash
npm install --save-dev prettier https://github.com/domescala/prettier-php-html
```

> [!TIP]
> To pin a version, add a tag or a commit: `github:domescala/prettier-php-html#v0.1.0`.
> Without one, the latest commit of the main branch is installed: to update, run the same command again.

</td></tr>
<tr><td width="50%" valign="top">

#### **💻 From a local folder**

Handy while you modify the plugin: npm creates a link, so changes are active immediately.

```bash
npm install --save-dev prettier /path/to/prettier-php-html
```

</td></tr>
</table>

### 2️⃣ Enable the plugin

In the project's `.prettierrc` file:

```json
{
  "plugins": ["prettier-php-html"]
}
```

`.php` and `.phtml` files automatically use the `php-html` parser.

> [!WARNING]
> **Do not** also add `@prettier/plugin-php` to the plugins: it is already included, and the two plugins would compete for `.php` files.
> If you need to load both, force the parser:
>
> ```json
> {
>   "plugins": ["prettier-php-html"],
>   "overrides": [
>     { "files": ["*.php", "*.phtml"], "options": { "parser": "php-html" } }
>   ]
> }
> ```

### 3️⃣ Format

```bash
npx prettier --write "**/*.php"
```

### 4️⃣ Configure VS Code

With the Prettier extension (`esbenp.prettier-vscode`) and the `.prettierrc` above, set Prettier as the PHP formatter in `settings.json`:

```json
{
  "[php]": { "editor.defaultFormatter": "esbenp.prettier-vscode" }
}
```

> [!NOTE]
> The extension loads the plugin once and keeps it in memory. After every change to the code in `src/`, run **Developer: Reload Window** (Ctrl+Shift+P), otherwise VS Code keeps formatting with the old version. The CLI does not have this problem: every run is a new process.

<br/>

<sub align="center">

_Built out of the frustration of not finding a decent, working PHP formatter that doesn't wreck the HTML parts._

</sub>

<br/>

---

<br/>

## ⌨️ Dedicated CLI

It does the same as the plugin, but tells you when and why it left the HTML as it was:

```bash
npx prettier-php-html page.php                 # print the result
npx prettier-php-html --write src/             # rewrite the files (.php, .phtml)
npx prettier-php-html --check src/             # list the files to format, exit code 1
npx prettier-php-html --write --verbose src/   # show the files with unformatted HTML and why
```

Options are read from the project's Prettier configuration (`.prettierrc`, etc.). The `node_modules` and `vendor` folders are skipped.

## 📚 As a library

```js
import { formatPhpHtml } from "prettier-php-html/format";

const { formatted, htmlFormatted, skipped } = await formatPhpHtml(source, {
  printWidth: 100,
});
```

- `htmlFormatted` is `false` when the HTML was left as it was;
- `skipped` contains the reason.

## 🎛️ Options

They are the regular Prettier options, applied to both languages: `printWidth`, `tabWidth`, `useTabs`, `singleQuote`, `htmlWhitespaceSensitivity`, `bracketSameLine`, `singleAttributePerLine`, etc. The plugin-php ones also apply: `phpVersion`, `braceStyle`, `trailingCommaPHP`.

`tabWidth` is shared by PHP and HTML and defaults to **4**, the PHP convention (PSR-12).

> [!TIP]
> If inline elements (`<span>`, `<a>`, etc.) come out in shapes like `<span\n>text</span\n>`, that is Prettier's style preserving significant whitespace. With `"htmlWhitespaceSensitivity": "ignore"` the output is cleaner, but Prettier is allowed to change the spaces between inline elements.

<br/>

## 🔬 How it works

In an HTML file, `<style>` and `<script>` are nodes of the tree: Prettier hands them to the CSS or JS formatter and that's it. PHP, instead, is a preprocessor and cuts the HTML anywhere: inside attributes, in place of attributes, between an `if` and an `else` that open different tags. That is why a two-pass procedure is needed.

<table>
<tr><td width="50%" valign="top">

#### **1️⃣ PHP pass**

The PHP blocks are formatted with plugin-php on a _skeleton_ of the file in which every HTML part is replaced by a placeholder ([src/format.js](src/format.js)).

This way fragments such as `foreach (...) { ?> ... <?php } ?>` get the whole context, but the surrounding HTML has no influence: line width is not skewed by the HTML that precedes the block, and some plugin-php bugs related to HTML do not show up.

</td></tr>
<tr><td width="50%" valign="top">

#### **2️⃣ HTML pass**

Every PHP block is replaced by a placeholder suited to the position it is in, recognized by a stateful HTML scanner ([src/html-scanner.js](src/html-scanner.js)).

The text is formatted with Prettier (`html` parser), then the PHP blocks go back in place and are re-indented to the HTML level.

</td></tr>
<tr><td width="50%" valign="top">

#### **3️⃣ Checks**

The result is accepted only if:

- every placeholder came back exactly once and in the original order;
- the sequence of HTML tags is identical to before: Prettier added and removed no tags;
- the PHP code is identical apart from indentation;
- the resulting file is valid PHP.

</td></tr>
</table>

> [!NOTE]
> If a check fails, the HTML stays **identical byte for byte** and only the PHP is formatted; multi-line blocks are aligned to the line where they start. The formatter therefore never breaks a file: at worst it formats it less.

### Placeholders

As wide as the PHP code, so that Prettier decides line breaks as if the code were there. Those of multi-line blocks take the full width, so they get lines of their own.

| Position                                | Placeholder                    |
| --------------------------------------- | ------------------------------ |
| text, `<?=` / `echo`                    | `_ph0_xxxx`                    |
| text, other blocks (`if`, `foreach`...) | `<!--_ph0_-->`                 |
| attribute value, attribute name         | `_ph0_xxxx`                    |
| in place of an attribute                | `_ph0_xxxx`                    |
| inside `<script>` / `<style>`           | `_ph0_xxxx` or `/*_ph0_*/`     |

Quotes stay as they were: in `title='<?= $t ?>'` and in `var s = '<?= $s ?>'` Prettier does not convert them to double quotes. If it did, a value printed by PHP that contains `"` would break the page.

### PHP lexer

[src/php-lexer.js](src/php-lexer.js) skips strings, comments, heredocs and nowdocs, so a `?>` inside them does not close the block. It recognizes `<?php`, `<?=` and the short tags `<?`, while `<?xml` stays HTML.

### Fixes before plugin-php

- **Short tags**: plugin-php does not recognize `<?` and would treat it as HTML. Every `<?` is converted to `<?php` and restored in the output: `<? foreach($a as $x): ?>` becomes `<? foreach ($a as $x): ?>`.
- **Semicolon before `?>`**: in PHP `?>` counts as a `;`, so `<?php test ?>` is correct. The plugin-php parser, however, loses the rest of the file when it meets a bare name without `;`. The `;` is added when the last statement was left open; the meaning of the code does not change. It is not added after `{`, `}` and `:` (`if (...):`, `else:`), in empty blocks or blocks with only comments, or in `<?= ?>`.

As an extra safeguard, if plugin-php still loses a block or a piece of HTML, the file is not touched and an error is reported.

<br/>

## 🚧 Current limitations

In these cases the HTML stays as it was (with `--verbose` the CLI says which one):

- **Unbalanced HTML across PHP branches**, for example `<?php if ($a): ?><div class="a"><?php else: ?><div class="b"><?php endif ?>`. Prettier would "repair" the tags by adding a `</div>` that would break the page.
- **Partial templates** such as `header.php` (opens `<body>` and `<div>`) and `footer.php` (closes them): same reason.
- **Unclosed optional tags** (`<li>a<li>b`, `<p>one<p>two`): Prettier would add the closing tags. That is safe in plain HTML, but not inside PHP branches, so the check is deliberately strict.
- **PHP in a tag name** (`<<?= $tag ?>>`) or inside `<!DOCTYPE>`.

> [!WARNING]
> One case is not handled even by plugin-php, so the file is reported as an error and left untouched: **`switch` with the alternative syntax and the `case`s in separate blocks** (`<?php switch ($a): ?>` followed by `<?php case 1: ?>`). The code is valid PHP, but the plugin-php parser rejects it.

Also:

- The content of control blocks (`foreach`, `if`) is not indented one level deeper: it stays at the level of its sibling tags.
- Heredocs and multi-line strings are not re-indented, so as not to change their content. The same goes for multi-line `/* */` comments whose lines do not start with `*`: plugin-php prints them as they are, so at every format they would move further to the right.

<br/>

## 🧪 Development

```bash
npm install
npm test
```

To add a test case, put the input in `test/fixtures/` and, if you need a snapshot, the expected output in `name.expected.php`. Every fixture is automatically checked for idempotency, preservation of the PHP blocks, and parity between plugin and API.

### Ideas for next steps

- [ ] **Partial templates**: virtually close or open the unbalanced tags at the start and end of the file before the HTML pass, then remove the additions.
- [ ] **Unbalanced `if/else` branches**: format one branch at a time.
- [ ] **Control blocks**: optional indentation of their content.
