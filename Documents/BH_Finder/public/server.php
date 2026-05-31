<?php
header_remove('X-Powered-By');

// server.php - Ang atong simple nga router para sa PHP built-in server

// Global CORS headers para sa preflight ug cross-origin requests
$allowedOrigins = [
    'http://127.0.0.1:8000',
    'http://localhost:8000',
    'http://127.0.0.1:5503',
    'http://localhost:5503'
];
$requestOrigin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array($requestOrigin, $allowedOrigins, true)) {
    header("Access-Control-Allow-Origin: $requestOrigin");
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, Cache-Control, Pragma, Expires');
header('Access-Control-Allow-Credentials: true');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('X-Frame-Options: SAMEORIGIN');

// Tubagon dayon ang preflight requests
if (strtoupper($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// --- STANDARD ROUTING LOGIC ---

// Ang $_SERVER['DOCUMENT_ROOT'] kay awtomatikong gi-set sa `-t public` nga flag sa imong command.
// Kini ang pinakasaktong paagi para makuha ang root directory.
$docRoot = $_SERVER['DOCUMENT_ROOT'];

// Kuhaon ang gipangayo nga path gikan sa URL (e.g., /uploads/permits/file.png)
$uriPath = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// I-decode ang mga special characters sa URL (sama sa %20 para sa space)
$decodedPath = urldecode($uriPath);

// [KATAPUSANG PAG-AYO] I-construct ang path ug i-normalize ang tanang slashes para sa Windows.
// Kini mosiguro nga ang path sama sa 'C:\public/uploads/file.jpg' mahimong 'C:\public\uploads\file.jpg'
// sa dili pa i-check sa is_file(), nga maoy mosulbad sa problema.
$requestedFile = $docRoot . str_replace('/', DIRECTORY_SEPARATOR, $decodedPath);

// [DEBUG] I-log ang path nga gina-check.
error_log("[Router] Gisusi ang file: " . $requestedFile);

// Kung ang gipangayo nga path kay usa ka tinuod nga file (dili folder),
// i-return ang `false`. Kini ang mosulti sa PHP server nga i-serve ang file direkta.
if (is_file($requestedFile)) {
    error_log("[Router] Malampuson! Gi-serve isip static file.");
    return false;
}

// Kung dili ni static file, ipasa ang request sa atong main application (index.php).
// Ang index.php na ang bahala sa pag-handle sa mga API routes ug sa pag-serve sa main application shell.
error_log("[Router] Dili static file. Gipasa sa index.php...");
require_once $docRoot . '/index.php';