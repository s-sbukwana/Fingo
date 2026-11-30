<?php
// Enable error reporting while testing (Set display_errors to 0 when live)
ini_set('display_errors', 1);
ini_set('display_startup_errors', 1);
error_reporting(E_ALL);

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

// UPDATE THESE 4 VALUES TO MATCH YOUR WORKING auth.php CONNECTION
$host     = "sql107.infinityfree.com"; 
$database = "if0_43560779_fingo";     
$username = "if0_43560779";
$password = "hHu9fo4nwiQ3";     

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

    // 1. Logout
    if ($action === "logout") {
        session_unset();
        session_destroy();
        echo json_encode(["success" => true]);
        exit;
    }

    // 2. Rank Marshal Login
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

        if (!$user || !password_verify($password, $user["password_hash"])) {
            echo json_encode(["success" => false, "message" => "Invalid email or password."]);
            exit;
        }

        if (!in_array($user["role"], ["marshal", "admin"], true)) {
            echo json_encode(["success" => false, "message" => "Access denied. Rank Marshal privileges required."]);
            exit;
        }

        $_SESSION["user_id"] = $user["id"];
        $_SESSION["role"] = $user["role"];

        echo json_encode(["success" => true]);
        exit;
    }

    // 3. Verify Rank Marshal session
    if (!isset($_SESSION["user_id"]) || !in_array($_SESSION["role"] ?? "", ["marshal", "admin"], true)) {
        echo json_encode(["loggedIn" => false, "success" => false, "message" => "Unauthorized."]);
        exit;
    }

    $marshalId = $_SESSION["user_id"];

    // 4. Initialize Dashboard Data
    if ($action === "init") {
        $mStmt = $conn->prepare("SELECT full_name FROM users WHERE id = ?");
        $mStmt->execute([$marshalId]);
        $marshal = $mStmt->fetch(PDO::FETCH_ASSOC);

        // Fetch all active passenger requests
        $ridesStmt = $conn->query("
            SELECT r.id, r.rank_name, r.destination, r.seats, r.notes, r.status, r.driver_id, r.driver_details,
                   u.full_name AS passenger_name, u.phone AS passenger_phone
            FROM rides r
            INNER JOIN users u ON r.passenger_id = u.id
            WHERE r.status NOT IN ('Completed', 'Cancelled')
            ORDER BY r.id ASC
        ");
        $rides = $ridesStmt->fetchAll(PDO::FETCH_ASSOC);

        // Fetch all drivers
        $driversStmt = $conn->query("
            SELECT id, full_name, email, phone, vehicle_reg, current_rank, availability
            FROM users
            WHERE role = 'driver'
            ORDER BY full_name ASC
        ");
        $drivers = $driversStmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            "loggedIn"     => true,
            "success"      => true,
            "marshal_name" => $marshal["full_name"] ?? "Rank Marshal",
            "rides"        => $rides,
            "drivers"      => $drivers
        ]);
        exit;
    }

    // 5. Assign Driver to Ride
    if ($action === "assign_driver") {
        $rideId   = (int)($input["ride_id"] ?? 0);
        $driverId = (int)($input["driver_id"] ?? 0);

        $dStmt = $conn->prepare("SELECT full_name, phone, vehicle_reg FROM users WHERE id = ? AND role = 'driver'");
        $dStmt->execute([$driverId]);
        $driver = $dStmt->fetch(PDO::FETCH_ASSOC);

        if (!$driver) {
            echo json_encode(["success" => false, "message" => "Selected driver not found."]);
            exit;
        }

        $regText = $driver["vehicle_reg"] ? " - Reg: " . $driver["vehicle_reg"] : "";
        $driverDetails = $driver["full_name"] . $regText . " (" . $driver["phone"] . ")";

        $uStmt = $conn->prepare("
            UPDATE rides
            SET driver_id = ?, driver_details = ?, status = 'Driver Assigned'
            WHERE id = ? AND status NOT IN ('Completed', 'Cancelled')
        ");
        $uStmt->execute([$driverId, $driverDetails, $rideId]);

        echo json_encode(["success" => true]);
        exit;
    }

    // 6. Cancel Ride Request
    if ($action === "cancel_ride") {
        $rideId = (int)($input["ride_id"] ?? 0);
        $stmt = $conn->prepare("UPDATE rides SET status = 'Cancelled' WHERE id = ?");
        $stmt->execute([$rideId]);

        echo json_encode(["success" => true]);
        exit;
    }

    // 7. Register New Driver or Rank Marshal
    if ($action === "create_staff") {
        $role       = trim($input["role"] ?? "driver");
        $fullName   = trim($input["full_name"] ?? "");
        $phone      = trim($input["phone"] ?? "");
        $vehicleReg = trim($input["vehicle_reg"] ?? "");
        $email      = trim($input["email"] ?? "");
        $password   = $input["password"] ?? "";

        if (!in_array($role, ["driver", "marshal"], true)) {
            echo json_encode(["success" => false, "message" => "Invalid staff role."]);
            exit;
        }

        if (!$fullName || !$phone || !$email || !$password) {
            echo json_encode(["success" => false, "message" => "Please fill in all required fields."]);
            exit;
        }

        $check = $conn->prepare("SELECT id FROM users WHERE email = ?");
        $check->execute([$email]);
        if ($check->fetch()) {
            echo json_encode(["success" => false, "message" => "That email is already registered."]);
            exit;
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $stmt = $conn->prepare("
            INSERT INTO users (full_name, email, phone, password_hash, role, vehicle_reg, availability)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([
            $fullName,
            $email,
            $phone,
            $hash,
            $role,
            $role === "driver" ? ($vehicleReg ?: null) : null,
            $role === "driver" ? "Offline" : null
        ]);

        $label = $role === "driver" ? "Driver" : "Rank Marshal";
        echo json_encode(["success" => true, "message" => "$label account created successfully!"]);
        exit;
    }

    echo json_encode(["success" => false, "message" => "Invalid action."]);

} catch (Throwable $e) {
    echo json_encode([
        "success" => false,
        "message" => "Server error: " . $e->getMessage() . " (Line " . $e->getLine() . ")"
    ]);
}
?>
