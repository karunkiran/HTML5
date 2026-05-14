CREATE DATABASE IF NOT EXISTS payroll_db;
USE payroll_db;

CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(80) PRIMARY KEY,
  employee_id VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  department VARCHAR(100) NOT NULL,
  position VARCHAR(100) NOT NULL,
  salary DECIMAL(12,2) NOT NULL DEFAULT 0,
  experience DECIMAL(5,2) NOT NULL DEFAULT 0,
  attendance DECIMAL(5,2) NOT NULL DEFAULT 0,
  overtime_hours INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO employees (id, employee_id, name, department, position, salary, experience, attendance, overtime_hours)
VALUES
('emp_001', 'EMP001', 'Aarav Sharma', 'Finance', 'Payroll Manager', 65000, 7, 96, 4),
('emp_002', 'EMP002', 'Nisha Patel', 'Operations', 'Senior Analyst', 58000, 4, 89, 2),
('emp_003', 'EMP003', 'Kabir Khan', 'IT', 'HRIS Specialist', 72000, 9, 93, 6)
ON DUPLICATE KEY UPDATE employee_id = VALUES(employee_id);
