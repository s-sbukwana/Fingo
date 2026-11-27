<?php
session_start();
header("Content-Type: application/json");

// Update these credentials to match your SSMS connection
$serverName = "db83063.databaseasp.net";
$database   = "db83063";
$username   = "db83063";
$password   = "S?w8@2Ty7i!Q";

try {
    $conn = new PDO("sqlsrv:Server=$serverName;Database=$database", $uid, $pwd);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    $input = json_decode(file_get_contents("php://input"), true);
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
        $stmt = $conn->prepare("INSERT INTO users (full_name, email, phone, password_hash, role) OUTPUT INSERTED.id VALUES (?, ?, ?, ?, 'passenger')");
        $stmt->execute([$fullName, $email, $phone, $hash]);
        $newUser = $stmt->fetch(PDO::FETCH_ASSOC);

        $_SESSION["user_id"] = $newUser["id"];
        $_SESSION["role"] = "passenger";

        echo json_encode(["success" => true, "message" => "Account created! Redirecting..."]);
        exit;
    }

    // 3. Handle Log In
    if ($action === "login") {
        $email    = trim($input["email"] ?? "");
        $password = $input["password"] ?? "";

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
    echo json_encode(["success" => false, "message" => "Server error: " . $e->getMessage()]);
}
?>