<?php
// [SAKTONG PAG-AYO] Gidugang ang saktong path sa Database.php.
require_once __DIR__ . '/../../core/Database.php';

class User {
    // GET: All users
    public static function getAll() {
        $db = Database::getInstance();
        $stmt = $db->query("
            SELECT id, username, password, full_name, email, phone, role, 
                   id_picture_path, business_permit_path, 
                   is_new, business_tax_number, account_status, created_at
            FROM pos_schema.users 
            WHERE role != 'admin' 
            ORDER BY id
        ");
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    // GET: Single user by ID
    public static function findById($id) {
        $db = Database::getInstance();
        // [GI-AYO] Klarong gipiho ang tanang columns para masiguro nga makuha ang tanan, apil ang mga path sa dokumento.
        $stmt = $db->prepare("
            SELECT id, username, password, full_name, email, phone, role, 
                   id_picture_path, business_permit_path, 
                   is_new, business_tax_number, account_status, created_at
            FROM pos_schema.users 
            WHERE id = :id
        ");
        $stmt->execute([':id' => $id]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    // GET: Single user by username
    public static function findByUsername($username) {
        $db = Database::getInstance();
        $stmt = $db->prepare("SELECT * FROM pos_schema.users WHERE username = :username");
        $stmt->execute([':username' => $username]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    // [BAG-O] GET: Single user by email
    public static function findByEmail($email) {
        $db = Database::getInstance();
        $stmt = $db->prepare("SELECT * FROM pos_schema.users WHERE email = :email");
        $stmt->execute([':email' => $email]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    /**
     * [BAG-O] Susiha kung ang Business Tax Number kay nagamit na ba.
     * @param string $taxNumber Ang numero nga susihon.
     * @return bool True kung nagamit na, false kung wala pa.
     */
    public static function isBusinessTaxNumberTaken($taxNumber) {
        if (empty($taxNumber)) {
            return false;
        }
        $db = Database::getInstance();
        $sql = "SELECT id FROM pos_schema.users WHERE business_tax_number = :taxNumber";
        $stmt = $db->prepare($sql);
        $stmt->execute([':taxNumber' => $taxNumber]);
        return $stmt->fetch() !== false;
    }

    /**
     * [BAG-O] Kuhaon ang tanang owners base sa ilang status (pending, approved, rejected)
     * @param string $status Ang status sa account sa owner.
     * @return array Ang lista sa mga owners.
     */
    public static function getOwnersByStatus($status) {
        $db = Database::getInstance();
        // [GI-AYO] Siguraduhon nga ang 'status' kay usa sa mga valid options para malikayan ang SQL injection.
        $allowed_statuses = ['pending', 'approved', 'rejected'];
        if (!in_array($status, $allowed_statuses)) {
            // Kung dili valid ang status, ibalik ang walay sulod nga array para sa seguridad.
            return [];
        }

        // [SAKTONG PAG-AYO] Ang query kinahanglan mo-select sa mga users nga naay role='owner'
        // ug mo-filter base sa `account_status` column.
        $sql = "SELECT id, username, password, full_name, email, phone, role, id_picture_path, business_permit_path, account_status, created_at, business_tax_number 
                FROM pos_schema.users 
                WHERE role = 'owner' AND account_status = :status 
                ORDER BY created_at DESC";
        
        $stmt = $db->prepare($sql);
        $stmt->execute([':status' => $status]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    // CREATE: Insert new user
    public static function create($data, $files = []) {
        $db = Database::getInstance();

        $role = $data['role'] ?? null;

        // [GI-AYO] Siguraduhon nga ang role kay 'owner' or 'admin' lang
        if (!in_array($role, ['owner', 'admin'])) {
            throw new Exception("Invalid or missing role. Only 'owner' and 'admin' roles can be created.");
        }

        // --- [GI-REFACTOR] I-andam ang mga variables base sa role ---
        $id_picture_path = null;
        $business_permit_path = null;
        $is_new = null;
        $account_status = null;
        $business_tax_number = null;

        if ($role === 'owner') {
            // Logic para sa Owner
            $upload_dir = __DIR__ . '/../public/user_documents/';
            if (!is_dir($upload_dir)) {
                mkdir($upload_dir, 0775, true);
            }
            if (!is_writable($upload_dir)) {
                throw new Exception("Upload directory is not writable: {$upload_dir}");
            }

            $moveFile = function($fileKey, $prefix) use ($upload_dir, $files) {
                if (isset($files[$fileKey]) && $files[$fileKey]['error'] == 0) {
                    $file = $files[$fileKey];
                    // (Ang validation logic para sa file, sama sa size, type, etc. ania dinhi)
                    // ...
                    $filename = $prefix . uniqid() . '-' . preg_replace("/[^a-zA-Z0-9\._-]/", "_", basename($file['name']));
                    $target_file = $upload_dir . $filename;
                    if (move_uploaded_file($file['tmp_name'], $target_file)) {
                        return 'user_documents/' . $filename;
                    }
                    throw new Exception("Failed to move uploaded file for {$fileKey}.");
                }
                // Kung owner, pero walay file, mag-throw og error
                throw new Exception("File for {$fileKey} is required for owner registration.");
            };

            $id_picture_path = $moveFile('idPicture', 'id-');
            $business_permit_path = $moveFile('businessPermit', 'permit-');
            $is_new = true;
            $account_status = 'pending';
            $business_tax_number = $data['business_tax_number'] ?? null;

        } elseif ($role === 'admin') {
            // Logic para sa Admin
            $account_status = 'approved'; // Ang admin approved na dayon
            $business_tax_number = ''; // [GI-AYO] I-set ang Business Tax Number sa empty string para sa admin para malikayan ang NOT NULL violation
            // Ang ubang fields (id_picture, etc.) kay magpabilin nga NULL
        }
        // Wala nay logic para sa tenant

        // --- Database Insertion ---
        try {
            $sql = "INSERT INTO pos_schema.users 
                        (username, password, full_name, email, phone, role, id_picture_path, business_permit_path, is_new, business_tax_number, account_status)
                    VALUES 
                        (:username, :password, :full_name, :email, :phone, :role, :id_picture_path, :business_permit_path, :is_new, :business_tax_number, :account_status)";
            
            $params = [
                ':username'   => $data['username'],
                ':password'   => password_hash($data['password'], PASSWORD_DEFAULT),
                ':full_name'  => $data['full_name'] ?? null,
                ':email'      => $data['email'] ?? null,
                ':phone'      => $data['phone'] ?? null,
                ':role'       => $role,
                ':id_picture_path' => $id_picture_path,
                ':business_permit_path' => $business_permit_path,
                ':is_new'     => $is_new,
                ':business_tax_number'        => $business_tax_number,
                ':account_status' => $account_status
            ];

            $stmt = $db->prepare($sql);
            $stmt->execute($params);
            return $db->lastInsertId();

        } catch (PDOException $e) {
            error_log("User::create - PDOException: " . $e->getMessage());
            throw $e;
        }
    }

    /**
     * [GI-AYO PARA SA SEGURIDAD] Authenticates a user by username and verifies the hashed password.
     * @param string $username The user's username.
     * @param string $password The user's plain-text password.
     * @param string|null $role Optional role filter (e.g., 'admin', 'user')
     * @return array|null The user data if authentication is successful, otherwise null.
     */
    public static function authenticate($username, $password, $role = null) {
        error_log("User::authenticate - Attempting login for username: {$username}, role filter: " . ($role ?? 'none'));
        $user = self::findByUsername($username); // Gamiton ang findByUsername para makuha ang usa ra ka user

        if ($user) {
            error_log("User::authenticate - Found user: " . print_r($user, true));
            // Kung naay gipasa nga role, i-check kung tugma ba ang role sa user.
            if ($role && $user['role'] !== $role) {
                error_log("User::authenticate - Role mismatch: Expected '{$role}', got '{$user['role']}'");
                return null; // Dili tugma ang role, dili i-authenticate.
            }
            // Kung walay role nga gipasa (general user login), sigurohon nga dili admin ang ma-authenticate.
            if (!$role && $user['role'] === 'admin') {
                error_log("User::authenticate - Security: Admin login attempt blocked on general login page.");
                return null;
            }

            if (password_verify($password, $user['password'])) {
                error_log("User::authenticate - Password verified successfully.");
                // Kung sakto ang password, i-rehash kung kinahanglan ug i-return ang user.
                if (password_needs_rehash($user['password'], PASSWORD_DEFAULT)) {
                    $newHash = password_hash($password, PASSWORD_DEFAULT);
                    self::update($user['id'], ['password' => $newHash]);
                    error_log("User::authenticate - Password rehashed and updated for user ID: {$user['id']}");
                }
                return $user; // Login successful! Nakit-an ang saktong account.
            } else {
                error_log("User::authenticate - Password verification failed for username: {$username}");
            }
        } else {
            error_log("User::authenticate - User not found for username: {$username}");
        }

        return null; // Kung walay user nga nakit-an o sayop gyud ang password.
    }

    // UPDATE: Modify existing user
    public static function update($id, $data) {
        $db = Database::getInstance();
        $fields = [];
        $params = [':id' => $id];

        // Dynamic update (para flexible kung unsa lang ang i-update)
        foreach ($data as $key => $value) {
            $fields[] = "$key = :$key";
            $params[":$key"] = $value;
        }

        if (empty($fields)) return false;

        $sql = "UPDATE pos_schema.users SET " . implode(", ", $fields) . " WHERE id = :id";
        $stmt = $db->prepare($sql);
        return $stmt->execute($params);
    }

    // [BAG-O] Verify user for password reset (Username + Email match)
    public static function verifyUserForReset($username, $email) {
        $db = Database::getInstance();
        // [GI-AYO] Gigamit ang LOWER() para dili case-sensitive (e.g., 'User' ug 'user' parehas ra)
        $stmt = $db->prepare("SELECT id, role FROM pos_schema.users WHERE LOWER(username) = LOWER(:username) AND LOWER(email) = LOWER(:email)");
        $stmt->execute([':username' => $username, ':email' => $email]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    /**
     * [BAG-O] Mo-generate og secure reset token, i-save sa DB, ug i-return kini.
     * @param int $userId Ang ID sa user.
     * @return string|null Ang token kung malampuson, null kung mapakyas.
     */
    public static function generateResetToken(int $userId): ?string {
        $db = Database::getInstance();
        
        // Mo-generate og cryptographically secure random token
        $token = bin2hex(random_bytes(32));
        
        // [GI-AYO] Gamiton ang function sa database para i-set ang expiration.
        // Gihimong compatible sa PostgreSQL ang syntax.
        $sql = "UPDATE pos_schema.users SET reset_token = :token, reset_token_expires_at = NOW() + INTERVAL '15 minutes' WHERE id = :id";
        $stmt = $db->prepare($sql);
        
        $success = $stmt->execute([
            ':token' => $token,
            ':id' => $userId
        ]);

        return $success ? $token : null;
    }

    /**
     * [BAG-O] Pangitaon ang user gamit ang valid (dili expired) nga reset token.
     * @param string $token Ang reset token.
     * @return array|null Ang user data kung makit-an, null kung wala.
     */
    public static function findUserByResetToken(string $token): ?array {
        $db = Database::getInstance();
        
        $sql = "SELECT * FROM pos_schema.users WHERE reset_token = :token AND reset_token_expires_at > NOW()";
        $stmt = $db->prepare($sql);
        $stmt->execute([':token' => $token]);
        
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        return $user ?: null;
    }

    /**
     * [BAG-O] Limpyohan ang reset token sa user (kasagaran human sa malampusong pag-reset).
     * @param int $userId Ang ID sa user.
     * @return bool True kung malampuson.
     */
    public static function clearResetToken(int $userId): bool {
        $db = Database::getInstance();
        $sql = "UPDATE pos_schema.users SET reset_token = NULL, reset_token_expires_at = NULL WHERE id = :id";
        $stmt = $db->prepare($sql);
        return $stmt->execute([':id' => $userId]);
    }

    /**
     * [BAG-O] Markahan ang usa ka user nga "viewed" na sa admin (is_new = false).
     * @param int $userId Ang ID sa user.
     * @return bool True kung malampuson, false kung wala.
     */
    public static function markAsViewed(int $userId): bool {
        $db = Database::getInstance();
        $stmt = $db->prepare("UPDATE pos_schema.users SET is_new = FALSE WHERE id = :id");
        return $stmt->execute([':id' => $userId]);
    }

    /**
     * [BAG-O] I-update ang account status sa usa ka user (owner).
     * @param int $userId Ang ID sa user.
     * @param string $status Ang bag-ong status ('approved' o 'rejected').
     * @return bool True kung malampuson, false kung wala.
     */
    public static function updateAccountStatus(int $userId, string $status): bool {
        // Siguraduhon nga ang status kay valid lang.
        if (!in_array($status, ['approved', 'rejected'])) {
            return false;
        }

        $db = Database::getInstance();
        $stmt = $db->prepare("UPDATE pos_schema.users SET account_status = :status WHERE id = :id AND role = 'owner'");
        return $stmt->execute([':status' => $status, ':id' => $userId]);
    }

    /**
     * [BAG-O] I-update ang path sa business permit sa usa ka user.
     * @param int $userId Ang ID sa user.
     * @param string $path Ang bag-ong file path sa permit.
     * @return bool True kung malampuson, false kung wala.
     */
    public static function updatePermitPath(int $userId, string $path): bool {
        $db = Database::getInstance();
        $stmt = $db->prepare("UPDATE pos_schema.users SET business_permit_path = :path WHERE id = :id");
        return $stmt->execute([':path' => $path, ':id' => $userId]);
    }

    // DELETE: Remove user
    public static function delete($id) {
        $db = Database::getInstance();
        $stmt = $db->prepare("DELETE FROM pos_schema.users WHERE id = :id");
        return $stmt->execute([':id' => $id]);
    }
}