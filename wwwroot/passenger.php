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

    // 1. Handle Logout first (works even if session expired)
    if ($action === "logout") {
        session_unset();
        session_destroy();
        echo json_encode(["success" => true]);
        exit;
    }

    // 2. Verify active session for all other actions
    if (!isset($_SESSION["user_id"])) {
        echo json_encode(["loggedIn" => false, "success" => false, "message" => "Session expired. Please log in."]);
        exit;
    }

    $userId = $_SESSION["user_id"];

    // Helper function to fetch the passenger's current active ride (MySQL LIMIT 1)
    function fetchActiveRide($conn, $userId) {
        $stmt = $conn->prepare("
            SELECT id, rank_name, destination, seats, notes, status, driver_details
            FROM rides
            WHERE passenger_id = ? AND status NOT IN ('Completed', 'Cancelled')
            ORDER BY id DESC
            LIMIT 1
        ");
        $stmt->execute([$userId]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    // 3. Initialize Dashboard (get passenger name + any active ride)
    if ($action === "init") {
        $userStmt = $conn->prepare("SELECT full_name FROM users WHERE id = ?");
        $userStmt->execute([$userId]);
        $user = $userStmt->fetch(PDO::FETCH_ASSOC);

        echo json_encode([
            "loggedIn"  => true,
            "success"   => true,
            "full_name" => $user["full_name"] ?? "Passenger",
            "ride"      => fetchActiveRide($conn, $userId)
        ]);
        exit;
    }

    // 4. Poll for Active Ride updates
    if ($action === "get_active_ride") {
        echo json_encode([
            "success" => true,
            "ride"    => fetchActiveRide($conn, $userId)
        ]);
        exit;
    }

    // 5. Create a New Taxi Request
    if ($action === "create_ride") {
        $rankName    = trim($input["rank_name"] ?? "");
        $destination = trim($input["destination"] ?? "");
        $seats       = (int)($input["seats"] ?? 1);
        $notes       = trim($input["notes"] ?? "");

        if (!$rankName || !$destination || $seats < 1) {
            echo json_encode(["success" => false, "message" => "Please select a rank, destination, and valid seat count."]);
            exit;
        }

        // Prevent duplicate active requests
        if (fetchActiveRide($conn, $userId)) {
            echo json_encode(["success" => false, "message" => "You already have an active taxi request."]);
            exit;
        }

        // Insert ride into MySQL
        $stmt = $conn->prepare("
            INSERT INTO rides (passenger_id, rank_name, destination, seats, notes, status)
            VALUES (?, ?, ?, ?, ?, 'Waiting for Rank Marshal')
        ");
        $stmt->execute([$userId, $rankName, $destination, $seats, $notes ?: null]);

        // Fetch the newly created ride using lastInsertId()
        $newRideId = $conn->lastInsertId();
        $fetchNew = $conn->prepare("
            SELECT id, rank_name, destination, seats, notes, status, driver_details
            FROM rides
            WHERE id = ?
        ");
        $fetchNew->execute([$newRideId]);
        $newRide = $fetchNew->fetch(PDO::FETCH_ASSOC);

        echo json_encode([
            "success" => true,
            "ride"    => $newRide
        ]);
        exit;
    }

    // 6. Cancel Active Taxi Request
    if ($action === "cancel_ride") {
        $rideId = (int)($input["ride_id"] ?? 0);

        $stmt = $conn->prepare("
            UPDATE rides
            SET status = 'Cancelled'
            WHERE id = ? AND passenger_id = ? AND status NOT IN ('Completed', 'Cancelled')
        ");
        $stmt->execute([$rideId, $userId]);

        echo json_encode(["success" => true]);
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
