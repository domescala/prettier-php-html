<?php
require "config.php";
$items = ["uno", "due", "tre"];
$active = true;
function badge($n)
{
    return "<b>$n</b>";
}
?>
<!DOCTYPE html>
<html lang="it">
    <head>
        <meta charset="utf-8" />
        <title><?= $title ?></title>
        <style>
            body {
                margin: 0;
                font-family: sans-serif;
            }
            .item {
                color: <?= $color ?>;
            }
            .x::after {
                content: '<?= $label ?>';
            }
        </style>
    </head>
    <body class='page <?= $active ? "on" : "" ?>'>
        <div class="wrapper">
            <h1>Ciao <?= htmlspecialchars($name) ?>!</h1>
            <ul>
                <?php foreach ($items as $i => $item): ?>
                <li data-index="<?= $i ?>" class="item">
                    <?php echo badge($item); ?>
                </li>
                <?php endforeach; ?>
            </ul>
            <?php if ($active) { ?>
            <p>Attivo</p>
            <?php } else { ?>
            <p>Non attivo</p>
            <?php } ?>
            <input type="checkbox" name="ok" <?= $active ? "checked" : "" ?> />
        </div>
        <script>
            const items = <?= json_encode($items) ?>;
            const msg = '<?= addslashes($msg) ?>';
            <?php if ($debug): ?>
            console.log(items, msg);
            <?php endif; ?>
            function go() {
                return items.map((i) => i.toUpperCase());
            }
        </script>
    </body>
</html>
