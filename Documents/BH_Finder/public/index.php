<?php

header_remove('X-Powered-By');

error_reporting(E_ALL);
ini_set('display_errors', 1);
// [SAKTONG AYO] I-una gyud ang session_start() sa tanan.
// Kini ang mosiguro nga andam na ang session sa dili pa ang bisan unsang output o logic.
if (session_status() === PHP_SESSION_NONE) {
    session_name('BH_FINDER_SESSION');
    // [KRITIKAL NGA PAG-AYO] I-configure ang session cookie para sa cross-origin requests (dev environment)
    // Kini mosulbad sa problema diin ang session dili ma-persist tali sa `verifyReset` ug `resetPassword`.
    session_set_cookie_params([
        'lifetime' => 86400, // 1 ka adlaw
        'path' => '/',
        'domain' => '', // I-set sa imong domain kung naa sa production
        'secure' => false, // I-set sa `true` kung mogamit og HTTPS
        'httponly' => true,
        'samesite' => 'Lax' // 'Lax' kasagaran igo na para sa dev. 'None' kung naay problema.
    ]);
    session_start();
    error_log("Index.php - Session Started. ID: " . session_id());
}

// Define APP_ROOT - The base directory for both BH_Finder and core
define('APP_ROOT', __DIR__ . '/../..');

// 🟢 Global headers (CORS + JSON for API endpoints)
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
header('Access-Control-Allow-Credentials: true'); // Allow credentials (cookies, HTTP auth) to be sent with requests

// 🟢 Handle CORS preflight request early and exit
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// 🟢 Core files - Sigurohon nga saktong relative path ang gigamit.
require_once APP_ROOT . '/core/Database.php';

// Models
require_once APP_ROOT . '/BH_Finder/models/User.php';
require_once APP_ROOT . '/BH_Finder/models/BoardinghouseModel.php';
require_once APP_ROOT . '/BH_Finder/models/Admin.php';

// Controllers
require_once APP_ROOT . '/BH_Finder/controllers/UserController.php';
require_once APP_ROOT . '/BH_Finder/controllers/BoardinghouseController.php';
require_once APP_ROOT . '/BH_Finder/controllers/AdminController.php';

$request_uri = $_SERVER['REQUEST_URI'];
$rawPath = trim(parse_url($request_uri, PHP_URL_PATH), '/');
$segments = array_values(array_filter(explode('/', $rawPath)));
if (isset($segments[0]) && strtolower($segments[0]) === 'public') { array_shift($segments); }
if (isset($segments[0]) && strtolower($segments[0]) === 'bh_finder') { array_shift($segments); }
$endpoint = strtolower($segments[0] ?? '');

$method = strtoupper($_SERVER['REQUEST_METHOD']);
try {
    switch ($endpoint) {
        case 'user':
            $second = strtolower($segments[1] ?? '');
            if ($second === 'session') {
                (new UserController())->checkSession();
            } else {
                (new UserController())->handleRequest($method);
            }
            break;

        case 'api':
            $second = strtolower($segments[1] ?? '');
            if ($second === 'owner') {
                $third = strtolower($segments[2] ?? '');
                if ($method === 'POST' && $third === 'permit') {
                    (new UserController())->updateBusinessPermit();
                } else {
                    (new UserController())->getOwnerProfile();
                }
            } else {
                http_response_code(404);
                echo json_encode(['status' => 'Error', 'message' => 'API endpoint not found']);
            }
            break;

        case 'boardinghouse':
            // I-pasa ang request sa BoardinghouseController.
            (new BoardinghouseController())->handleRequest($method);
            break;

        case 'admin':
            // I-pasa ang request sa AdminController.
            (new AdminController())->handleRequest($method);
            break;

        case 'geocode':
            // Handle Nominatim geocoding requests via proxy
            (new BoardinghouseController())->proxyGeocode();
            break;

        case 'room':
            // [BAG-O] Endpoint para sa pag-manage sa individual rooms
            (new BoardinghouseController())->handleRoomRequest($method);
            break;

        case 'notification':
            // [BAG-O] Endpoint para sa pag-handle sa notification-related requests
            (new BoardinghouseController())->handleNotificationRequest($method);
            break;

        case 'booking':
            // [SAKTONG AYO] I-pasa ang request sa BookingController para sa mas consistent nga pag-handle.
            (new BookingController())->handleRequest($method); // Kini ang mo-handle sa GET, POST, PUT, DELETE
            break;

        default:
            http_response_code(404);
            header('Content-Type: application/json');
            echo json_encode([
                'status' => 'Error',
                'message' => 'Endpoint not found'
            ]);
            break;
    }
} catch (Throwable $e) {
    // Error handler para sa bisan unsang wala damha nga sayop.
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode([
        'status' => 'Error',
        'message' => 'Server error'
    ]);
}