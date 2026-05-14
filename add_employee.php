<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
  http_response_code(204);
  exit;
}

$dbHost = 'localhost';
$dbName = 'payroll_db';
$dbUser = 'root';
$dbPass = '';

function respond($success, $data = null, $message = '') {
  echo json_encode([
    'success' => $success,
    'data' => $data,
    'message' => $message
  ]);
  exit;
}

function get_payload() {
  $raw = file_get_contents('php://input');
  $decoded = json_decode($raw, true);
  if (is_array($decoded)) {
    return $decoded;
  }
  return $_POST;
}

function db() {
  static $pdo = null;
  if ($pdo !== null) {
    return $pdo;
  }

  global $dbHost, $dbName, $dbUser, $dbPass;
  try {
    $pdo = new PDO(
      "mysql:host={$dbHost};dbname={$dbName};charset=utf8mb4",
      $dbUser,
      $dbPass,
      [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
      ]
    );
  } catch (Exception $e) {
    $pdo = null;
  }

  return $pdo;
}

function fallback_file() {
  return __DIR__ . DIRECTORY_SEPARATOR . 'storage_employees.json';
}

function load_fallback() {
  $file = fallback_file();
  if (!file_exists($file)) {
    return [];
  }
  $json = file_get_contents($file);
  $decoded = json_decode($json, true);
  return is_array($decoded) ? $decoded : [];
}

function save_fallback($employees) {
  file_put_contents(fallback_file(), json_encode(array_values($employees), JSON_PRETTY_PRINT));
}

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? ($_POST['action'] ?? '');

$pdo = db();

if ($method === 'GET' && $action === 'list') {
  if ($pdo) {
    try {
      $stmt = $pdo->query("SELECT * FROM employees ORDER BY created_at DESC");
      respond(true, $stmt->fetchAll());
    } catch (Exception $e) {
      respond(true, load_fallback());
    }
  }
  respond(true, load_fallback());
}

if ($method === 'POST') {
  $payload = get_payload();
  $action = $payload['action'] ?? $action;

  if ($action === 'sync') {
    $employees = $payload['employees'] ?? [];
    if ($pdo) {
      $pdo->beginTransaction();
      $pdo->exec("DELETE FROM employees");
      $stmt = $pdo->prepare("INSERT INTO employees (id, employee_id, name, department, position, salary, experience, attendance, overtime_hours, created_at, updated_at) VALUES (:id, :employee_id, :name, :department, :position, :salary, :experience, :attendance, :overtime_hours, :created_at, :updated_at)");
      foreach ($employees as $employee) {
        $stmt->execute([
          ':id' => $employee['id'] ?? uniqid('emp_', true),
          ':employee_id' => $employee['employeeId'] ?? '',
          ':name' => $employee['name'] ?? '',
          ':department' => $employee['department'] ?? '',
          ':position' => $employee['position'] ?? '',
          ':salary' => $employee['salary'] ?? 0,
          ':experience' => $employee['experience'] ?? 0,
          ':attendance' => $employee['attendance'] ?? 0,
          ':overtime_hours' => $employee['overtimeHours'] ?? 0,
          ':created_at' => $employee['createdAt'] ?? date('c'),
          ':updated_at' => date('c'),
        ]);
      }
      $pdo->commit();
      respond(true, null, 'Employees synchronized.');
    }
    save_fallback($employees);
    respond(true, null, 'Employees synchronized locally.');
  }

  $employee = [
    'id' => $payload['id'] ?? uniqid('emp_', true),
    'employeeId' => $payload['employeeId'] ?? '',
    'name' => $payload['name'] ?? '',
    'department' => $payload['department'] ?? '',
    'position' => $payload['position'] ?? '',
    'salary' => $payload['salary'] ?? 0,
    'experience' => $payload['experience'] ?? 0,
    'attendance' => $payload['attendance'] ?? 0,
    'overtimeHours' => $payload['overtimeHours'] ?? 0,
    'createdAt' => $payload['createdAt'] ?? date('c'),
  ];

  if ($action === 'save' || !$action) {
    if ($pdo) {
      $stmt = $pdo->prepare("INSERT INTO employees (id, employee_id, name, department, position, salary, experience, attendance, overtime_hours, created_at, updated_at) VALUES (:id, :employee_id, :name, :department, :position, :salary, :experience, :attendance, :overtime_hours, :created_at, :updated_at)
        ON DUPLICATE KEY UPDATE employee_id = VALUES(employee_id), name = VALUES(name), department = VALUES(department), position = VALUES(position), salary = VALUES(salary), experience = VALUES(experience), attendance = VALUES(attendance), overtime_hours = VALUES(overtime_hours), updated_at = VALUES(updated_at)");
      $stmt->execute([
        ':id' => $employee['id'],
        ':employee_id' => $employee['employeeId'],
        ':name' => $employee['name'],
        ':department' => $employee['department'],
        ':position' => $employee['position'],
        ':salary' => $employee['salary'],
        ':experience' => $employee['experience'],
        ':attendance' => $employee['attendance'],
        ':overtime_hours' => $employee['overtimeHours'],
        ':created_at' => $employee['createdAt'],
        ':updated_at' => date('c'),
      ]);
      respond(true, $employee, 'Employee saved.');
    }
    $employees = load_fallback();
    $found = false;
    foreach ($employees as &$row) {
      if (($row['id'] ?? '') === $employee['id']) {
        $row = $employee;
        $found = true;
        break;
      }
    }
    if (!$found) {
      $employees[] = $employee;
    }
    save_fallback($employees);
    respond(true, $employee, 'Employee saved locally.');
  }

  if ($action === 'delete') {
    $id = $payload['id'] ?? '';
    if ($pdo) {
      $stmt = $pdo->prepare("DELETE FROM employees WHERE id = :id");
      $stmt->execute([':id' => $id]);
      respond(true, null, 'Employee deleted.');
    }
    $employees = array_values(array_filter(load_fallback(), fn($row) => ($row['id'] ?? '') !== $id));
    save_fallback($employees);
    respond(true, null, 'Employee deleted locally.');
  }
}

respond(false, null, 'Unsupported request.');
