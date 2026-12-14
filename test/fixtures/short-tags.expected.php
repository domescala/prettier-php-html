<ul>
    <? foreach ($a as $x): ?>
    <li><?= $x ?> <? echo strtoupper($x); ?></li>
    <? endforeach; ?>
</ul>
<?
$y = [1, 2];
foo($y);
?>
<?php if ($a); ?>
<?php
// solo commento
?>
<?php  ?>
<?php foo();
/* c */
?>
