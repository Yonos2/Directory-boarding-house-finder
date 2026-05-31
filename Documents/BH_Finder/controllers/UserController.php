<?php
// 🔧 FIXED: Added missing includes and session start
require_once __DIR__ . '/../models/User.php';

class UserController {

    /**
     *  Punoan nga tigdumala sa request, mopili kung unsa nga function ang tawagon base sa HTTP method.
     */
    public function handleRequest($method) {
        // [GI-SENTRALISAR] Sugdan ang session dinhi para sa tanang requests.
        if (session_status() == PHP_SESSION_NONE) {
            session_start();
        }
        
        // [GI-AYO] Sigurohon nga limpyo ang buffer sa dili pa magsugod
        if (ob_get_level()) {
            ob_clean();
        }
        // [BAG-O] Sugdan ang output buffering para mapugngan ang stray echo/print_r
        ob_start();
        
        switch ($method) {
            case 'POST':
                $this->handlePost();
                break;
            case 'GET':
                $this->handleGet();
                break;
            case 'DELETE':
                $this->handleDelete();
                break;
            default:
                $this->sendResponse(405, ['status' => 'Error', 'message' => 'Method Not Allowed']);
                break;
        }
    }

    /**
     *  Mo-handle sa mga POST request (login, signup).
     */
    private function handlePost() {
        // [GI-AYO] Gihimong mas klaro ang pag-handle sa lain-laing Content-Type.
        $contentType = $_SERVER['CONTENT_TYPE'] ?? '';

        // --- Handle JSON requests (login, password reset) ---
        if (strpos($contentType, 'application/json') !== false) {
            $data = json_decode(file_get_contents('php://input'), true);
            
            // [GI-AYO] I-check kung valid ba ang JSON data
            if (!is_array($data)) {
                $this->sendResponse(400, ['status' => 'Error', 'message' => 'Invalid JSON input']);
            }

            $action = $data['action'] ?? null;

            switch ($action) {
                case 'login':
                    $this->login($data);
                    break;
                case 'verify_reset':
                    $this->verifyReset($data);
                    break;
                case 'reset_password':
                    $this->resetPassword($data);
                    break;
                default:
                    $this->sendResponse(400, ['status' => 'Error', 'message' => 'Invalid JSON action specified.', 'received_action' => $action]);
            }
        }

        // --- Handle form-data requests (para sa signup nga naay file uploads) ---
        // Ang `strpos` para sa 'multipart/form-data' mo-handle sa mga request nga naay file uploads.
        $action = $_POST['action'] ?? null;
        if ($action === 'signup') {
            $this->signup($_POST, $_FILES);
            return;
        }

        // --- Fallback kung dili JSON o signup ---
        $this->sendResponse(415, ['status' => 'Error', 'message' => 'Unsupported Content-Type or invalid action for form data.']);
    }

    /**
     *  Mo-handle sa mga GET request (pagkuha og user data).
     */
    private function handleGet() {
        $action = $_GET['action'] ?? null;
        
        if ($action === 'session') {
            $this->checkSession();
            return;
        }
        
        // [GI-USAB] Ang default GET request sa /user endpoint dapat dili mo-trigger og error.
        // Ang pagkuha sa tanang users dapat sa AdminController na.
        // Magpadala na lang ta og "Invalid Action" kung walay specific action nga gihatag.
        $this->sendResponse(400, ['status' => 'Error', 'message' => 'Invalid GET action specified for user.']);
    }

    /**
     *  Mo-handle sa mga DELETE request (pag-delete og user).
     */
    private function handleDelete() {
        $action = $_GET['action'] ?? null;

        if ($action === 'logout') {
            // Kung ang action kay 'logout', tawagon ang logout function ug mohunong na.
            $this->logout();
            return;
        }

        // [SAKTONG PAG-AYO] Kung dili logout, ang default action kay pag-delete og user, nga para sa admin lang.
        // Gibalhin ang logic sa sulod sa 'else' para dili na mag-execute kung logout ang action.
        $this->authorizeAdmin(); // Siguraduhon nga admin ang nag-request.
        $idToDelete = $_GET['id'] ?? null;
        if (!$idToDelete) {
            $this->sendResponse(400, ['status' => 'Error', 'message' => 'User ID is required for deletion.']);
        } elseif (User::delete($idToDelete)) {
            $this->sendResponse(200, ['status' => 'Success', 'message' => 'User deleted successfully.']);
        } else {
            $this->sendResponse(500, ['status' => 'Error', 'message' => 'Failed to delete user.']);
        }
    }

    /**
     *  Function para sa user login.
     */
    private function login($data) {
        $username = $data['username'] ?? null;
        $password = $data['password'] ?? null;

        if (!$username || !$password) {
            $this->sendResponse(400, ['status' => 'Error', 'message' => 'Username and password are required']);
            return;
        }

        // Tawagon ang gi-ayo nga authenticate function. Dili na kinahanglan ipasa ang role.
        $user = User::authenticate($username, $password);

        if ($user) {
            // [BAG-O] Susiha kung ang owner kay 'approved' na ba
            if ($user['role'] === 'owner' && $user['account_status'] !== 'approved') {
                // Kung ang role kay owner pero ang status dili 'approved', ayaw pa-logina
                if ($user['account_status'] === 'pending') {
                    $this->sendResponse(403, ['status' => 'Error', 'message' => 'Your account is pending for admin approval.']);
                } elseif ($user['account_status'] === 'rejected') {
                    $this->sendResponse(403, ['status' => 'Error', 'message' => 'Your account has been rejected. Please contact support.']);
                } else {
                    $this->sendResponse(403, ['status' => 'Error', 'message' => 'Your account is not active.']);
                }
                return; // Importante nga mohunong dinhi
            }

            // [GI-AYO PARA SA SEGURIDAD] Imbes nga `session_unset()`, gamiton nato ang `session_regenerate_id`
            // aron malikayan ang session fixation attacks ug dili basta-basta mapapas ang ubang session data.
            session_regenerate_id(true);

            error_log("User::login - User '{$username}' authenticated with role: {$user['role']}");
            $_SESSION['user_id'] = $user['id'];
            $_SESSION['role'] = $user['role'];
            $_SESSION['user_info'] = $user;

            // [GI-BALIK] I-save dayon ang session data para mabasa kini sa sunod nga request (dashboard checkSession).
            session_write_close();
            $this->sendResponse(200, ['status' => 'Success', 'message' => 'Login successful', 'user' => $user]);
        } else {
            error_log("Login Failed: Username '{$username}' not found or password incorrect.");
            $this->sendResponse(401, ['status' => 'Error', 'message' => 'Invalid credentials']);
        }
    }

    /**
     * [GI-USAB] I-verify ang user ug i-generate ang reset token.
     */
    private function verifyReset($data) {
        try {
            $username = $data['username'] ?? '';
            $email = $data['email'] ?? '';
            
            $user = User::verifyUserForReset($username, $email);
            if ($user) {
                // [BAG-ONG LOGIC] Mo-generate og token imbes mogamit og session.
                $token = User::generateResetToken($user['id']);
                if ($token) {
                    $this->sendResponse(200, [
                        'status' => 'Success', 
                        'message' => 'Identity verified. Please enter new password.',
                        'reset_token' => $token // Ipadala ang token sa frontend.
                    ]);
                } else {
                    $this->sendResponse(500, ['status' => 'Error', 'message' => 'Could not generate a reset token.']);
                }
            } else {
                $this->sendResponse(404, ['status' => 'Error', 'message' => 'No account found with that username and email.']);
            }
        } catch (PDOException $e) {
            error_log("PDOException in verifyReset: " . $e->getMessage());
            $this->sendResponse(500, ['status' => 'Error', 'message' => 'A database error occurred.', 'details' => $e->getMessage()]);
        } catch (Exception $e) {
            error_log("Exception in verifyReset: " . $e->getMessage());
            $this->sendResponse(500, ['status' => 'Error', 'message' => 'An unexpected server error occurred.', 'details' => $e->getMessage()]);
        }
    }

    /**
     * [GI-USAB] I-reset ang password gamit ang token.
     */
    private function resetPassword($data) {
        try {
            $token = $data['reset_token'] ?? null;
            $newPassword = $data['new_password'] ?? '';

            if (!$token) {
                $this->sendResponse(400, ['status' => 'Error', 'message' => 'Reset token is missing.']);
                return;
            }

            // [BAG-ONG LOGIC] Pangitaon ang user gamit ang token.
            $user = User::findUserByResetToken($token);

            if (!$user) {
                $this->sendResponse(403, ['status' => 'Error', 'message' => 'Invalid or expired token. Please try again.']);
                return;
            }

            if (strlen($newPassword) < 6) {
                 $this->sendResponse(400, ['status' => 'Error', 'message' => 'Password must be at least 6 characters.']);
                 return;
            }
            
            $hashed = password_hash($newPassword, PASSWORD_DEFAULT);
            
            // I-update ang password ug limpyohan ang token.
            if (User::update($user['id'], ['password' => $hashed])) {
                User::clearResetToken($user['id']); // Limpyohan ang token para dili na magamit.
                $this->sendResponse(200, ['status' => 'Success', 'message' => 'Password reset successfully.']);
            } else {
                $this->sendResponse(500, ['status' => 'Error', 'message' => 'Failed to update password.']);
            }
        } catch (PDOException $e) {
            error_log("PDOException in resetPassword: " . $e->getMessage());
            $this->sendResponse(500, ['status' => 'Error', 'message' => 'A database error occurred during password update.', 'details' => $e->getMessage()]);
        } catch (Exception $e) {
            error_log("Exception in resetPassword: " . $e->getMessage());
            $this->sendResponse(500, ['status' => 'Error', 'message' => 'An unexpected server error occurred during password update.', 'details' => $e->getMessage()]);
        }
    }

    /**
     *  Function para sa user signup.
     */
    private function signup($data, $files) {
        try {
            // --- 1. Basic Validation ---
            $required_fields = ['full_name', 'username', 'email', 'password', 'role'];
            foreach ($required_fields as $field) {
                if (empty($data[$field])) {
                    // Gamiton nato ang sendResponse() para consistent
                    $this->sendResponse(400, ['status' => 'Error', 'message' => "Missing required field: {$field}"]);
                    return; // Hunongon ang execution
                }
            }

            $role = $data['role'];

            // --- 2. Password Length Validation ---
            if (strlen($data['password']) < 6) {
                $this->sendResponse(400, ['status' => 'Error', 'message' => 'Password must be at least 6 characters long.']);
                return;
            }

            // --- 3. Check for Existing Username or Email ---
            $existingUser = User::findByUsername($data['username']);
            $existingEmail = User::findByEmail($data['email']);

            if ($existingUser && $existingEmail) {
                $this->sendResponse(409, ['status' => 'Error', 'message' => 'Both username and email are already taken. Please use different ones.']);
                return;
            } elseif ($existingUser) {
                $this->sendResponse(409, ['status' => 'Error', 'message' => "The username '{$data['username']}' is already taken."]);
                return;
            } elseif ($existingEmail) {
                $this->sendResponse(409, ['status' => 'Error', 'message' => "The email '{$data['email']}' is already registered to another account."]);
                return;
            }

            // --- [GI-USAB] 3. Susiha kung ang Business Tax Number kay nagamit na ba (para sa owner lang) ---
            if ($role === 'owner') {
                $taxNumber = $data['business_tax_number'] ?? null;
                if (User::isBusinessTaxNumberTaken($taxNumber)) {
                    $this->sendResponse(409, ['status' => 'Error', 'message' => 'The Business Tax Number you entered is already in use.']);
                    return; // Hunongon ang proseso
                }
            }

            // --- 4. I-validate ang file uploads (para sa owner lang) ---
            if ($role === 'owner') {
                if (empty($files['idPicture']) || $files['idPicture']['error'] !== UPLOAD_ERR_OK) {
                    throw new Exception('ID Picture is required for owner registration and must be uploaded successfully.', 400);
                }
                if (empty($files['businessPermit']) || $files['businessPermit']['error'] !== UPLOAD_ERR_OK) {
                    throw new Exception('Business Permit is required for owner registration and must be uploaded successfully.', 400);
                }
            }

            // --- 5. Tawagon ang User Model ---
            $userId = User::create($data, $files);

            if ($userId) {
                error_log("[DEBUG] UserController::signup - " . ucfirst($role) . " created successfully. ID: $userId");
                // [GI-AYO] Gamit og 200 OK para sa mas hapsay nga frontend handling
                // [GI-AYO] I-cast ang user_id isip string para consistent ang JSON parsing
                $this->sendResponse(200, ['status' => 'Success', 'message' => ucfirst($role) . ' created successfully!', 'user_id' => (string)$userId]);
            } else {
                throw new Exception('Failed to create user for an unknown reason.', 500);
            }
        } catch (Exception $e) {
            if ($e instanceof PDOException && ($e->getCode() == '23000' || $e->getCode() == '23505')) {
                $this->sendResponse(409, ['status' => 'Error', 'message' => 'Signup failed: The account information you entered is already in use.']);
            } else {
                $rawCode = $e->getCode();
                $statusCode = (is_numeric($rawCode) && $rawCode >= 400 && $rawCode < 600) ? (int)$rawCode : 500;
                $this->sendResponse($statusCode, ['status' => 'Error', 'message' => 'An unexpected error occurred. Please try again later.']);
            }
        }
    }

    /**
     *  Logs out the current user by destroying the session.
     */
    public function logout() {
        // [SAKTONG PAG-AYO] Gamiton ang standard ug mas luwas nga pamaagi sa pag-logout.
        // session_unset() - Hawanan ang tanang session variables.
        session_unset();
        // session_destroy() - Gub-on ang session file sa server.
        session_destroy();

        // Magpadala og success response sa client.
        $this->sendResponse(200, ['status' => 'Success', 'message' => 'Logout successful']);
    }

    public function getOwnerProfile() {
        // Diagnostic: Ensure User model is loaded.
        require_once __DIR__ . '/../models/User.php';
        
        if (session_status() == PHP_SESSION_NONE) {
            session_start();
        }

        if (!isset($_SESSION['user_id']) || $_SESSION['role'] !== 'owner') {
            $this->sendResponse(403, ['status' => 'Error', 'message' => 'Forbidden: Owner access required.']);
            return;
        }

        $user = User::findById($_SESSION['user_id']);

        if ($user) {
            $this->sendResponse(200, [
                'status' => 'Success',
                'name' => $user['full_name'],
                'email' => $user['email'],
                'phone' => $user['phone'],
                'id_picture_path' => $user['id_picture_path'],
                'business_permit_path' => $user['business_permit_path'],
                'business_tax_number' => $user['business_tax_number']
            ]);
        } else {
            $this->sendResponse(404, ['status' => 'Error', 'message' => 'User not found.']);
        }
    }

    public function updateBusinessPermit() {
        if (session_status() == PHP_SESSION_NONE) {
            session_start();
        }

        if (!isset($_SESSION['user_id']) || $_SESSION['role'] !== 'owner') {
            $this->sendResponse(403, ['status' => 'Error', 'message' => 'Forbidden: Owner access required.']);
            return;
        }

        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            $this->sendResponse(405, ['status' => 'Error', 'message' => 'Method Not Allowed']);
            return;
        }

        if (isset($_FILES['business_permit']) && $_FILES['business_permit']['error'] === UPLOAD_ERR_OK) {
            $file = $_FILES['business_permit'];
            // [GI-AYO] Gibalhin ang upload directory sa 'public/user_documents' ug gi-ayo ang path handling.
            $uploadDir = __DIR__ . '/../public/user_documents/'; // Path para sa file system
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0777, true);
            }
            
            // [KRITIKAL NGA PAG-AYO] Luwas nga pag-generate og filename.
            $fileExtension = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
            $fileName = 'permit-' . uniqid() . '.' . $fileExtension;
            
            $targetPath = $uploadDir . $fileName; // Full path para sa move_uploaded_file
            $dbPath = 'user_documents/' . $fileName; // Relative path para sa database ug frontend

            // [DEBUG] I-log ang mga importanteng variables
            error_log("[UPDATE PERMIT] Generated Filename: " . $fileName);
            error_log("[UPDATE PERMIT] Target Path: " . $targetPath);
            error_log("[UPDATE PERMIT] DB Path: " . $dbPath);

            if (move_uploaded_file($file['tmp_name'], $targetPath)) {
            error_log("[UPDATE PERMIT] move_uploaded_file: SUCCESS");
            $userId = $_SESSION['user_id'];
            
            $updateSuccess = User::updatePermitPath($userId, $dbPath);
            
            // [DEBUG] I-log kung nag-success ba ang database update
            error_log("[UPDATE PERMIT] Database Update Success: " . ($updateSuccess ? 'Yes' : 'No'));

            if ($updateSuccess) {
                $this->sendResponse(200, ['status' => 'Success', 'message' => 'Permit updated successfully.', 'path' => $dbPath]);
            } else {
                $this->sendResponse(500, ['status' => 'Error', 'message' => 'Failed to update permit path in database.']);
            }
        } else {
            // [ULTIMATE DEBUG] Ang move_uploaded_file napakyas. I-log ang eksaktong hinungdan.
            $lastError = error_get_last();
            $errorMessage = $lastError['message'] ?? 'Unknown error';
            error_log("[UPDATE PERMIT] move_uploaded_file: FAILED!");
            error_log("[UPDATE PERMIT] PHP Error: " . $errorMessage);
            error_log("[UPDATE PERMIT] Check write permissions for the directory: " . $uploadDir);
            $this->sendResponse(500, ['status' => 'Error', 'message' => 'Failed to move uploaded file. PHP Error: ' . $errorMessage]);
        }
        } else {
            $this->sendResponse(400, ['status' => 'Error', 'message' => 'No file uploaded or upload error.']);
        }
    }

    /**
     *  Helper function para magpadala og JSON response.
     */
    private function sendResponse($statusCode, $data) {
        // [DEBUG] I-log ang response data sa dili pa i-encode
        error_log("[DEBUG] UserController::sendResponse - Code: $statusCode, Data: " . json_encode($data));
        
        // [GI-AYO] Mas agresibo nga paglimpyo sa buffer sa dili pa i-echo ang JSON.
        // Kini mosiguro nga walay stray whitespace o warnings nga makaguba sa JSON parsing sa frontend.
        while (ob_get_level() > 0) {
            ob_end_clean();
        }

        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');

        $jsonOutput = json_encode($data, JSON_UNESCAPED_UNICODE);
        if ($jsonOutput === false) {
            $jsonOutput = json_encode(['status' => 'Error', 'message' => 'JSON Encoding Error: ' . json_last_error_msg()]);
        }

        // error_log("[DEBUG] Final JSON Output: " . $jsonOutput); // Optional: Disable logs in production

        echo $jsonOutput;
        exit; // [IMPORTANTE] Hunongon ang script dinhi para walay extra output nga makaguba sa JSON.
    }

    /**
     *  Helper function para i-check kung admin ba ang naka-login.
     */
    private function authorizeAdmin() {
        if (!isset($_SESSION['user_id']) || $_SESSION['role'] !== 'admin') {
            $this->sendResponse(403, ['status' => 'Error', 'message' => 'Forbidden: Admin access required.']);
            exit; // Importante nga ihunong ang script kung dili admin.
        }
    }

    /**
     *  Function para i-check ang kasamtangang session.
     *  Gamiton ni para ma-verify kung naka-login pa ba ang user sa pag-load sa page.
     */
    public function checkSession() {
        error_log("DEBUG: checkSession() called.");
        error_log("DEBUG: \$_SESSION['user_id'] is " . (isset($_SESSION['user_id']) ? "set with value: " . $_SESSION['user_id'] : "not set"));
        error_log("DEBUG: \$_SESSION['user_info'] is " . (isset($_SESSION['user_info']) ? "set" : "not set"));

        if (isset($_SESSION['user_id']) && isset($_SESSION['user_info'])) {
            error_log("DEBUG: checkSession() - Session IS active. User ID: {$_SESSION['user_id']}, Role: {$_SESSION['role']}");
            $this->sendResponse(200, [
                'status' => 'Success',
                'isLoggedIn' => true,
                'user' => $_SESSION['user_info']
            ]);
        } else {
            error_log("DEBUG: checkSession() - Session IS NOT active.");
            $this->sendResponse(200, [
                'status' => 'Success', 
                'isLoggedIn' => false
            ]);
        }
    }
}