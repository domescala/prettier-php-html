# prettier-php-html

![badge](https://shieldcn.dev/badge/node.js-339950.svg?size=xs&split=true&logo=ri%3AFaNodeJs&labelColor=2e8547) ![badge](https://shieldcn.dev/badge/Prettier-F7B93E.svg?size=xs&split=true&logo=prettier&labelColor=dca435) ![badge](https://shieldcn.dev/badge/Prettier/plugin--php-59407e.svg?size=xs&split=true&logo=prettier&labelColor=473266)

![badge](https://shieldcn.dev/badge/AI%20Assisted-abcde3.svg?size=xs&mode=light&split=true&logo=ri%3AFaRobot&color=f38ec0&labelColor=3e3f40) ![badge](https://shieldcn.dev/badge/License-MIT-abcde3.svg?size=xs&split=true&logo=ri%3ATbLicense&color=4576c7&labelColor=3e3f40)

Formattatore basato su Prettier, per file PHP che contengono codice HTML:

- **PHP** è formattato con [`@prettier/plugin-php`](https://github.com/prettier/plugin-php);
- **HTML** attorno è formattato con il formattatore HTML di Prettier.

Funziona come plugin di Prettier (CLI, VS Code, ecc.), come CLI dedicata o come libreria.

## Concept

I formatter php si focalizzano solo sulle sezioni all'interno dei tag &lt;?php ?&gt;, e non modificano invece il codice al di fuori, scritto in HTML.

L'idea è avere un formatter **che agisce in modo isolato** prima sulle sezioni PHP e poi su quelle HTML. Proprio come fa già prettier con il JS e il CSS scritto all'interno di un file HTML.

## Esempio

Prima:

```php
<div   class='page <?= $active?'on':'' ?>'><h1>Ciao <?= htmlspecialchars($name) ?>!</h1>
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

Dopo:

```php
<div class='page <?= $active ? "on" : "" ?>'>
    <h1>Ciao <?= htmlspecialchars($name) ?>!</h1>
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

Altri esempi completi sono in [test/fixtures/](test/fixtures/): i file `*.php` sono gli input e i `*.expected.php` gli output.

## Uso

> [!IMPORTANT]
> Richiede Node.js 18 o superiore e Prettier 3.

### Come plugin di Prettier

Installa il pacchetto direttamente da GitHub (è consigliato installarlo in modo globale)

```sh
# in modo globale
npm install -g --save-dev prettier https://github.com/domescala/prettier-php-html

# oppure solo nella cartella del progetto
npm install --save-dev prettier https://github.com/domescala/prettier-php-html
```

Per fissare una versione, aggiungi un tag o un commit: `github:domescala/prettier-php-html#v0.1.0`. Senza, viene installato l'ultimo commit del branch principale; per aggiornarlo, ripeti lo stesso comando.

Per provare una copia locale (per esempio mentre modifichi il plugin), installala dal percorso della cartella. npm crea un collegamento, quindi le modifiche sono subito attive (in VS Code, dopo **Developer: Reload Window**):

```sh
npm install --save-dev prettier /percorso/di/prettier-php-html
```

Poi in `.prettierrc`:

```json
// Se installato in modo globale
{
  "plugins": ["/percorso/dei/pacchetti/npm/prettier-php-html"]
}
// Se installato nella cartella
{
  "plugins": ["prettier-php-html"]
}
```

I file `.php` e `.phtml` usano automaticamente il parser `php-html`. **Non** aggiungere anche `@prettier/plugin-php` ai plugin: è già incluso, e i due plugin si contenderebbero i file `.php`. Se devi caricarli entrambi, forza il parser:

```json
{
  "plugins": ["prettier-php-html"],
  "overrides": [
    { "files": ["*.php", "*.phtml"], "options": { "parser": "php-html" } }
  ]
}
```

```sh
npx prettier --write "**/*.php"
```

**VS Code**: con l'estensione Prettier (`esbenp.prettier-vscode`) e il `.prettierrc` qui sopra, imposta Prettier come formattatore per PHP in `settings.json`:

```json
{
  "[php]": { "editor.defaultFormatter": "esbenp.prettier-vscode" }
}
```

### CLI dedicata

Fa la stessa cosa, ma dice quando e perché ha lasciato l'HTML com'è:

```sh
npx prettier-php-html pagina.php               # stampa il risultato
npx prettier-php-html --write src/             # riscrive i file (.php, .phtml)
npx prettier-php-html --check src/             # elenca i file da formattare, exit code 1
npx prettier-php-html --write --verbose src/   # mostra i file con l'HTML non formattato e il motivo
```

Le opzioni vengono lette dalla configurazione di Prettier del progetto (`.prettierrc`, ecc.). Le cartelle `node_modules` e `vendor` vengono saltate.

### Come libreria

```js
import { formatPhpHtml } from "prettier-php-html/format";

const { formatted, htmlFormatted, skipped } = await formatPhpHtml(source, {
  printWidth: 100,
});
```

## Opzioni

Sono le normali opzioni di Prettier, applicate a entrambi i linguaggi: `printWidth`, `tabWidth`, `useTabs`, `singleQuote`, `htmlWhitespaceSensitivity`, `bracketSameLine`, `singleAttributePerLine`, ecc. Valgono anche quelle di plugin-php: `phpVersion`, `braceStyle`, `trailingCommaPHP`.

`tabWidth` è unico per PHP e HTML e il default è **4**, la convenzione PHP (PSR-12).

Se l'output sugli elementi inline (`<span>`, `<a>`, ecc.) ha forme come `<span\n>testo</span\n>`, è lo stile di Prettier che preserva gli spazi significativi. Con `"htmlWhitespaceSensitivity": "ignore"` l'output è più pulito, ma Prettier si permette di cambiare gli spazi tra elementi inline.

## Come funziona

In un file HTML, `<style>` e `<script>` sono nodi dell'albero: Prettier li passa al formattatore CSS o JS e basta. Il PHP invece è un preprocessore e taglia l'HTML in qualunque punto: dentro gli attributi, al posto degli attributi, tra un `if` e un `else` che aprono tag diversi. Per questo serve un procedimento in due passate:

1. **PHP** ([src/format.js](src/format.js)). I blocchi PHP vengono formattati con plugin-php su uno _scheletro_ del file in cui ogni parte HTML è sostituita da un segnaposto. Così i frammenti come `foreach (...) { ?> ... <?php } ?>` hanno tutto il contesto, ma l'HTML intorno non influisce sulla formattazione: la larghezza delle righe non è falsata dall'HTML che precede il blocco, e alcuni bug di plugin-php legati all'HTML non si presentano (per esempio, sul file intero aggiunge una riga vuota prima di un `?>` finale a ogni formattazione).
2. **HTML**. Ogni blocco PHP viene sostituito da un segnaposto adatto alla posizione in cui si trova, riconosciuta da uno scanner HTML a stati ([src/html-scanner.js](src/html-scanner.js)):

   | Posizione                                 | Segnaposto                     |
   | ----------------------------------------- | ------------------------------ |
   | testo, `<?=` / `echo`                     | `_ph0_xxxx`                    |
   | testo, altri blocchi (`if`, `foreach`...) | `<!--_ph0_-->`                 |
   | valore di attributo, nome di attributo    | `_ph0_xxxx`                    |
   | al posto di un attributo                  | `_ph0_xxxx`                    |
   | dentro `<script>` / `<style>`             | `_ph0_xxxx` oppure `/*_ph0_*/` |

   I segnaposto sono larghi quanto il codice PHP, così Prettier decide gli a capo come se il codice ci fosse. Quelli dei blocchi su più righe occupano tutta la larghezza, così ottengono righe proprie. Il testo viene formattato con Prettier (parser `html`), poi i blocchi PHP vengono rimessi al loro posto e reindentati al livello dell'HTML.

3. **Verifiche**. Il risultato viene accettato solo se:
   - ogni segnaposto è tornato una sola volta e nell'ordine originale;
   - la sequenza dei tag HTML è identica a prima, cioè Prettier non ha aggiunto né tolto tag;
   - il codice PHP è identico a meno dell'indentazione;
   - il file risultante è PHP valido.

   Se una verifica fallisce, l'HTML resta **identico byte per byte** e viene formattato solo il PHP; i blocchi su più righe vengono allineati alla riga in cui iniziano. Il formattatore quindi non rompe mai un file: al massimo lo formatta di meno.

Le virgolette restano quelle originali: in `title='<?= $t ?>'` e in `var s = '<?= $s ?>'` Prettier non le converte in doppie. Se lo facesse, un valore stampato dal PHP che contiene `"` romperebbe la pagina.

Il lexer PHP ([src/php-lexer.js](src/php-lexer.js)) salta stringhe, commenti, heredoc e nowdoc, quindi un `?>` al loro interno non chiude il blocco. Riconosce `<?php`, `<?=` e i tag corti `<?`, mentre `<?xml` resta HTML.

Prima di passare il codice a plugin-php vengono fatte due correzioni:

- **Tag corti**: plugin-php non riconosce `<?` e lo tratterebbe come HTML. Ogni `<?` viene convertito in `<?php` e ripristinato nell'output: `<? foreach($a as $x): ?>` diventa `<? foreach ($a as $x): ?>`.
- **Punto e virgola prima di `?>`**: in PHP `?>` vale come `;`, quindi `<?php test ?>` è corretto. Il parser di plugin-php però, davanti a un nome senza `;`, perde tutto il resto del file. Il `;` viene aggiunto quando l'ultima istruzione è rimasta aperta; il significato del codice non cambia. Non viene aggiunto dopo `{`, `}` e `:` (`if (...):`, `else:`), nei blocchi vuoti o con solo commenti, e in `<?= ?>`.

Come ulteriore protezione, se plugin-php perde comunque un blocco o un pezzo di HTML, il file non viene toccato e viene segnalato un errore.

## Limiti attuali

In questi casi l'HTML resta com'è (con `--verbose` la CLI dice quale):

- **HTML sbilanciato tra rami PHP**, per esempio `<?php if ($a): ?><div class="a"><?php else: ?><div class="b"><?php endif ?>`. Prettier "riparerebbe" i tag aggiungendo un `</div>` che romperebbe la pagina.
- **Template parziali** come `header.php` (apre `<body>` e `<div>`) e `footer.php` (li chiude): stesso motivo.
- **Tag opzionali non chiusi** (`<li>a<li>b`, `<p>uno<p>due`): Prettier aggiungerebbe le chiusure. È sicuro in HTML puro, ma non dentro rami PHP, quindi la verifica è volutamente rigida.
- **PHP nel nome di un tag** (`<<?= $tag ?>>`) o dentro `<!DOCTYPE>`.

Un caso non è gestito nemmeno da plugin-php, quindi il file viene segnalato come errore e non viene toccato: lo **`switch` con la sintassi alternativa e i `case` in blocchi separati** (`<?php switch ($a): ?>` seguito da `<?php case 1: ?>`). Il codice è PHP valido, ma il parser di plugin-php lo rifiuta.

Inoltre:

- Il contenuto dei blocchi di controllo (`foreach`, `if`) non viene indentato di un livello in più: resta al livello dei tag fratelli.
- Heredoc e stringhe su più righe non vengono reindentati, per non cambiarne il contenuto. Lo stesso vale per i commenti `/* */` su più righe le cui righe non iniziano con `*`: plugin-php li stampa così come sono, quindi a ogni formattazione si sposterebbero più a destra.

## Sviluppo

```sh
npm install
npm test
```

**VS Code e modifiche al plugin**: l'estensione Prettier carica il plugin una sola volta e lo tiene in memoria. Dopo ogni modifica al codice in `src/`, esegui **Developer: Reload Window** (Ctrl+Shift+P), altrimenti VS Code continua a formattare con la versione vecchia. La CLI non ha questo problema: ogni esecuzione è un processo nuovo.

Per aggiungere un caso di test, metti l'input in `test/fixtures/` e, se serve uno snapshot, l'output atteso in `nome.expected.php`. Ogni fixture viene controllata automaticamente per idempotenza, conservazione dei blocchi PHP e parità tra plugin e API.

Idee per i passi successivi:

- Template parziali: chiudere o aprire virtualmente i tag sbilanciati a inizio e fine file prima della passata HTML, poi togliere le aggiunte.
- Rami `if/else` sbilanciati: formattare un ramo alla volta.
- Indentazione opzionale del contenuto dei blocchi di controllo.
