<?php
// Weatherclerk, https://weatherclerk.org, MIT License
// Shown by index.php as long as there is no settings.php.
if (!defined('WEATHERCLERK')) { http_response_code(404); exit; }
header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store');
?>
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Weatherclerk</title><link rel="stylesheet" href="css/style.css"></head>
<body class="t-blue"><main class="wrap" style="max-width:720px;padding-top:40px"><div class="card box">
<?php if (!empty($C['wrong'])) { ?>
<h1>The settings cannot be read</h1>
<p><?= htmlspecialchars($C['wrong']) ?></p>
<p>Correct it in <code>settings.php</code>, then load this page again.</p>
<?php } else { ?>
<h1>Weatherclerk is here. Three steps are left.</h1>
<ol>
<li>Copy <code>settings.example.php</code> to <code>settings.php</code>, in the same folder.</li>
<li>Open <code>settings.php</code> in a text editor. Enter the name, the coordinates and the time zone of your station, and the folder that Weather-Display uploads to.</li>
<li>Open <a href="check.php">check.php</a>. It tells you what is right and what is still missing.</li>
</ol>
<?php } ?>
<p>The guide with all the details: <a href="https://github.com/ddelsizov/weatherclerk#readme">github.com/ddelsizov/weatherclerk</a></p>
</div></main></body></html>
