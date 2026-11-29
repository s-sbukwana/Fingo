<?php
// Enable full error reporting (Remove or set to 0 once your site is live)
ini_set('display_errors', 1);
ini_set('display_startup_errors', 1);
error_reporting(E_ALL);

// Catch fatal errors that bypass try/catch and return them as JSON
register_shutdown_function(function () {
    $error = error_get_last();
    if ($error !== null && in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR])) {
        if (!headers_sent()) {
            header("Content-Type: application/json");
        }
        echo json_encode([
            "success" => false,
            "message" => "Fatal PHP error: " . $error['message'] . " in " . $error['file'] . " on line " . $error['line']
        ]);
    }
});

session_start();
header("Content-Type: application/json");


$host     = "sql107.infinityfree.com";
$database = "if0_43560779_fingo";    
$username = "if0_43560779";          
$password = "hHu9fo4nwiQ3;

try {
    $dsn = "mysql:host=$host;dbname=$database;charset=utf8mb4";
    $conn = new PDO($dsn, $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $rawInput = file_get_contents("php://input");
    $input = json_decode($rawInput, true);

    if (!is_array($input)) {
        echo json_encode(["success" => false, "message" => "Invalid JSON payload received."]);
        exit;
    }

    $action = $input["action"] ?? "";

    // 1. Check if already logged in
    if ($action === "check_session") {
        echo json_encode(["loggedIn" => isset($_SESSION["user_id"])]);
        exit;
    }

    // 2. Handle Sign Up
    if ($action === "signup") {
        $fullName = trim($input["full_name"] ?? "");
        $email    = trim($input["email"] ?? "");
        $phone    = trim($input["phone"] ?? "");
        $password = $input["password"] ?? "";

        if (!$fullName || !$email || !$phone || !$password) {
            echo json_encode(["success" => false, "message" => "All fields are required."]);
            exit;
        }

        // Check if email already exists
        $check = $conn->prepare("SELECT id FROM users WHERE email = ?");
        $check->execute([$email]);
        if ($check->fetch()) {
            echo json_encode(["success" => false, "message" => "Email is already registered."]);
            exit;
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $stmt = $conn->prepare("INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'passenger')");
        $stmt->execute([$fullName, $email, $phone, $hash]);

        // Use lastInsertId() for MySQL instead of OUTPUT INSERTED.id
        $_SESSION["user_id"] = $conn->lastInsertId();
        $_SESSION["role"] = "passenger";

        echo json_encode(["success" => true, "message" => "Account created! Redirecting..."]);
        exit;
    }

    // 3. Handle Log In
    if ($action === "login") {
        $email    = trim($input["email"] ?? "");
        $password = $input["password"] ?? "";

        if (!$email || !$password) {
            echo json_encode(["success" => false, "message" => "Email and password are required."]);
            exit;
        }

        $stmt = $conn->prepare("SELECT id, password_hash, role FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($user && password_verify($password, $user["password_hash"])) {
            $_SESSION["user_id"] = $user["id"];
            $_SESSION["role"] = $user["role"];
            echo json_encode(["success" => true]);
        } else {
            echo json_encode(["success" => false, "message" => "Invalid email or password."]);
        }
        exit;
    }

    echo json_encode(["success" => false, "message" => "Invalid action received."]);

} catch (Throwable $e) {
    echo json_encode([
        "success" => false,
        "message" => "Server error: " . $e->getMessage() . " (Line " . $e->getLine() . ")"
    ]);
}
?>