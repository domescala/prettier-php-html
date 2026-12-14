<div>
    <span
        >Prezzo:
        <?php /* ?> nel commento */ echo "costa ?> 5€";
        // commento
        ?></span
    >
    <?php
$sql = <<<SQL
SELECT *
  FROM t
WHERE x = 1
SQL;
$long = 'riga uno
riga due';
?>
    <section>
        <article>
            <?php if ($user) {
                echo render("profile", [
                    "user" => $user,
                    "mode" => "full",
                    "extra" => ["a" => 1, "b" => 2, "c" => 3, "d" => 4],
                ]);
            } ?>
        </article>
    </section>
    <a
        href="/u/<?= $id ?>?tab=<?= urlencode($tab) ?>"
        <?php if ($new): ?>
        target="_blank"
        <?php endif; ?>
        >Link</a
    >
    <select>
        <?php foreach ($opts as $o): ?>
        <option value="<?= $o ?>" <?= $o == $sel ? " selected" : "" ?>>
            <?= $o ?>
        </option>
        <?php endforeach; ?>
    </select>
    <p>
        Testo lungo lungo lungo lungo lungo lungo lungo lungo lungo lungo lungo
        con <strong><?= $nome ?></strong> e <?= $cognome ?> alla fine della riga
    </p>
</div>
