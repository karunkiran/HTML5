const STORAGE_KEY = "vertex_hr_employees_v1";
const THEME_KEY = "vertex_hr_theme";
const DEFAULT_HOURS = 8;
const OVERTIME_RATE = 100;
const TAX_RATE = 0.12;
const BONUS_RATE = 0.10;

const state = {
  employees: [],
  chart: null,
  attendanceChart: null,
};

const $ = (id) => document.getElementById(id);

function loadTheme() {
  const theme = localStorage.getItem(THEME_KEY) || "light";
  document.body.classList.toggle("dark-mode", theme === "dark");
  $("themeToggle").textContent = theme === "dark" ? "Light mode" : "Dark mode";
}

function toggleTheme() {
  const isDark = document.body.classList.toggle("dark-mode");
  localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
  $("themeToggle").textContent = isDark ? "Light mode" : "Dark mode";
}

function safeNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeEmployee(item) {
  return {
    id: item.id ?? crypto.randomUUID(),
    employeeId: item.employeeId ?? item.employee_id ?? "",
    name: item.name ?? "",
    department: item.department ?? "",
    position: item.position ?? "",
    salary: safeNumber(item.salary),
    experience: safeNumber(item.experience),
    attendance: safeNumber(item.attendance),
    overtimeHours: safeNumber(item.overtimeHours ?? item.overtime_hours),
    createdAt: item.createdAt ?? item.created_at ?? new Date().toISOString(),
    source: item.source ?? "database",
  };
}

function calculatePayroll(employee) {
  const salary = safeNumber(employee.salary);
  const overtimeHours = safeNumber(employee.overtimeHours);
  const experience = safeNumber(employee.experience);
  const overtimePay = overtimeHours * OVERTIME_RATE;
  const bonus = experience > 5 ? salary * BONUS_RATE : 0;
  const taxable = salary + overtimePay + bonus;
  const tax = taxable * TAX_RATE;
  const finalSalary = taxable - tax;
  return {
    ...employee,
    overtimeHours,
    overtimePay,
    tax,
    bonus,
    finalSalary,
    workingHours: DEFAULT_HOURS,
  };
}

function getInitialEmployees() {
  return [
    calculatePayroll({
      id: crypto.randomUUID(),
      employeeId: "EMP001",
      name: "Aarav Sharma",
      department: "Finance",
      position: "Payroll Manager",
      salary: 65000,
      experience: 7,
      attendance: 96,
      overtimeHours: 4,
      source: "local",
      createdAt: new Date().toISOString(),
    }),
    calculatePayroll({
      id: crypto.randomUUID(),
      employeeId: "EMP002",
      name: "Nisha Patel",
      department: "Operations",
      position: "Senior Analyst",
      salary: 58000,
      experience: 4,
      attendance: 89,
      overtimeHours: 2,
      source: "local",
      createdAt: new Date().toISOString(),
    }),
    calculatePayroll({
      id: crypto.randomUUID(),
      employeeId: "EMP003",
      name: "Kabir Khan",
      department: "IT",
      position: "HRIS Specialist",
      salary: 72000,
      experience: 9,
      attendance: 93,
      overtimeHours: 6,
      source: "local",
      createdAt: new Date().toISOString(),
    }),
  ];
}

async function fetchEmployees() {
  try {
    const response = await fetch("add_employee.php?action=list", { cache: "no-store" });
    if (!response.ok) throw new Error("API unavailable");
    const payload = await response.json();
    if (!payload.success) throw new Error(payload.message || "API unavailable");
    const normalized = payload.data.map((item) => calculatePayroll(normalizeEmployee(item)));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    return normalized;
  } catch {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored).map((item) => calculatePayroll(normalizeEmployee(item)));
    }
    const defaults = getInitialEmployees();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
    return defaults;
  }
}

async function persistEmployees() {
  const payload = state.employees.map(({ finalSalary, overtimePay, tax, bonus, workingHours, ...employee }) => employee);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  try {
    const response = await fetch("add_employee.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync", employees: payload }),
    });
    const data = await response.json();
    if (!data.success) throw new Error();
  } catch {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }
}

function showToast(message, variant = "primary") {
  const toast = $("statusToast");
  toast.className = `toast align-items-center text-bg-${variant} border-0`;
  $("toastMessage").textContent = message;
  bootstrap.Toast.getOrCreateInstance(toast, { delay: 2500 }).show();
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function getFilteredEmployees() {
  const query = $("searchInput").value.trim().toLowerCase();
  const department = $("departmentFilter").value;
  const sortMode = $("salaryFilter").value;
  let items = [...state.employees];

  if (department) {
    items = items.filter((employee) => employee.department === department);
  }

  if (query) {
    items = items.filter((employee) => {
      const haystack = [
        employee.employeeId,
        employee.name,
        employee.department,
        employee.position,
      ].join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }

  switch (sortMode) {
    case "salary-high":
      items.sort((a, b) => b.finalSalary - a.finalSalary);
      break;
    case "salary-low":
      items.sort((a, b) => a.finalSalary - b.finalSalary);
      break;
    case "attendance-high":
      items.sort((a, b) => b.attendance - a.attendance);
      break;
    default:
      items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      break;
  }

  return items;
}

function getDepartmentOptions() {
  const departments = [...new Set(state.employees.map((employee) => employee.department).filter(Boolean))];
  const select = $("departmentFilter");
  const current = select.value;
  select.innerHTML = '<option value="">All Departments</option>' + departments.map((department) => `<option value="${escapeHtml(department)}">${escapeHtml(department)}</option>`).join("");
  select.value = current;
}

function renderTable() {
  const tbody = $("employeeTable").querySelector("tbody");
  const employees = getFilteredEmployees();
  tbody.innerHTML = employees.map((employee) => `
    <tr class="fade-up">
      <td>
        <div class="fw-semibold">${escapeHtml(employee.name)}</div>
        <div class="text-body-secondary small">${escapeHtml(employee.employeeId)} · ${employee.experience} yrs</div>
      </td>
      <td>${escapeHtml(employee.department)}</td>
      <td>${escapeHtml(employee.position)}</td>
      <td>
        <div class="fw-bold">${formatCurrency(employee.finalSalary)}</div>
        <div class="small text-body-secondary">Tax: ${formatCurrency(employee.tax)}</div>
      </td>
      <td>
        <div class="action-group">
          <button class="btn btn-sm btn-outline-primary" onclick="editEmployee('${employee.id}')">Edit</button>
          <button class="btn btn-sm btn-outline-danger" onclick="deleteEmployee('${employee.id}')">Delete</button>
          <button class="btn btn-sm btn-success" onclick="payEmployee('${employee.id}')">Pay</button>
        </div>
      </td>
    </tr>
  `).join("");
}

function renderProfiles() {
  const container = $("profileCards");
  const items = getFilteredEmployees().slice(0, 6);
  container.innerHTML = items.map((employee) => `
    <article class="profile-card">
      <div class="d-flex align-items-center gap-3 mb-3">
        <div class="profile-avatar">${initials(employee.name)}</div>
        <div>
          <h4 class="h6 fw-bold mb-1">${escapeHtml(employee.name)}</h4>
          <div class="small text-body-secondary">${escapeHtml(employee.position)}</div>
        </div>
      </div>
      <div class="d-flex justify-content-between small mb-2"><span>Department</span><strong>${escapeHtml(employee.department)}</strong></div>
      <div class="d-flex justify-content-between small mb-2"><span>Experience</span><strong>${employee.experience} yrs</strong></div>
      <div class="d-flex justify-content-between small mb-2"><span>Attendance</span><strong>${employee.attendance}%</strong></div>
      <div class="d-flex justify-content-between small"><span>Final Salary</span><strong>${formatCurrency(employee.finalSalary)}</strong></div>
    </article>
  `).join("");
}

function renderSlip(employee, mountId) {
  const mount = $(mountId);
  mount.innerHTML = `
    <div class="mb-3 d-flex justify-content-between align-items-start flex-wrap gap-2">
      <div>
        <h3 class="h4 fw-bold mb-1">Vertex HR Salary Slip</h3>
        <p class="mb-0 text-body-secondary">Generated on ${new Date().toLocaleString()}</p>
      </div>
      <span class="badge text-bg-primary">Payment ready</span>
    </div>
    <div class="slip-grid">
      <div class="slip-item"><div class="text-body-secondary small">Employee ID</div><strong>${escapeHtml(employee.employeeId)}</strong></div>
      <div class="slip-item"><div class="text-body-secondary small">Name</div><strong>${escapeHtml(employee.name)}</strong></div>
      <div class="slip-item"><div class="text-body-secondary small">Department</div><strong>${escapeHtml(employee.department)}</strong></div>
      <div class="slip-item"><div class="text-body-secondary small">Position</div><strong>${escapeHtml(employee.position)}</strong></div>
      <div class="slip-item"><div class="text-body-secondary small">Base Salary</div><strong>${formatCurrency(employee.salary)}</strong></div>
      <div class="slip-item"><div class="text-body-secondary small">Overtime Hours</div><strong>${employee.overtimeHours}</strong></div>
      <div class="slip-item"><div class="text-body-secondary small">Overtime Pay</div><strong>${formatCurrency(employee.overtimePay)}</strong></div>
      <div class="slip-item"><div class="text-body-secondary small">Tax Deduction</div><strong>${formatCurrency(employee.tax)}</strong></div>
      <div class="slip-item"><div class="text-body-secondary small">Bonus</div><strong>${formatCurrency(employee.bonus)}</strong></div>
      <div class="slip-item"><div class="text-body-secondary small">Final Salary</div><strong>${formatCurrency(employee.finalSalary)}</strong></div>
    </div>
  `;
}

function updateStats() {
  const employees = state.employees;
  const totalEmployees = employees.length;
  const totalSalary = employees.reduce((sum, employee) => sum + employee.finalSalary, 0);
  const highest = employees.reduce((best, current) => !best || current.finalSalary > best.finalSalary ? current : best, null);
  const attendance = employees.length ? Math.round(employees.reduce((sum, employee) => sum + employee.attendance, 0) / employees.length) : 0;

  $("statEmployees").textContent = totalEmployees;
  $("statSalary").textContent = formatCurrency(totalSalary);
  $("statHighestPaid").textContent = highest ? `${highest.name}` : "-";
  $("statAttendance").textContent = `${attendance}%`;

  $("totalEmployeesHero").textContent = totalEmployees;
  $("totalSalaryHero").textContent = formatCurrency(totalSalary);
  $("highestPaidHero").textContent = highest ? highest.name : "-";
}

function updateCharts() {
  const labels = state.employees.map((employee) => employee.name);
  const salaries = state.employees.map((employee) => employee.finalSalary);
  const attendance = state.employees.reduce((acc, employee) => {
    acc.present += employee.attendance;
    acc.absent += 100 - employee.attendance;
    return acc;
  }, { present: 0, absent: 0 });

  if (state.chart) state.chart.destroy();
  if (state.attendanceChart) state.attendanceChart.destroy();

  state.chart = new Chart($("payrollChart"), {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "Final Salary",
        data: salaries,
        backgroundColor: "rgba(30, 99, 255, 0.72)",
        borderRadius: 12,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { callback: (value) => `₹${value}` },
        },
      },
    },
  });

  state.attendanceChart = new Chart($("attendanceChart"), {
    type: "doughnut",
    data: {
      labels: ["Attendance", "Gap"],
      datasets: [{
        data: [attendance.present, attendance.absent],
        backgroundColor: ["rgba(20, 184, 166, 0.92)", "rgba(108, 122, 146, 0.22)"],
        borderWidth: 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: "72%",
    },
  });
}

function refreshUI() {
  getDepartmentOptions();
  renderTable();
  renderProfiles();
  updateStats();
  updateCharts();
  const first = state.employees[0];
  if (first) {
    renderSlip(first, "salarySlipPreview");
  }
}

function resetForm() {
  $("employeeForm").reset();
  $("editingIndex").value = "";
  $("employeeDbId").value = "";
  $("formTitle").textContent = "Add Employee";
  $("saveEmployeeBtn").textContent = "Save Employee";
}

function validateForm() {
  const form = $("employeeForm");
  const fields = [$("employeeId"), $("name"), $("department"), $("position"), $("salary"), $("experience"), $("attendance"), $("overtime")];
  let valid = true;

  fields.forEach((field) => {
    if (!field.checkValidity()) {
      field.classList.add("is-invalid");
      valid = false;
    } else {
      field.classList.remove("is-invalid");
    }
  });

  if (safeNumber($("attendance").value) > 100) {
    $("attendance").classList.add("is-invalid");
    valid = false;
  }

  form.classList.add("was-validated");
  return valid;
}

async function saveEmployee(event) {
  event.preventDefault();
  if (!validateForm()) {
    showToast("Please complete the required fields.", "danger");
    return;
  }

  const editingIndex = $("editingIndex").value;
  const employee = calculatePayroll({
    id: $("employeeDbId").value || crypto.randomUUID(),
    employeeId: $("employeeId").value.trim(),
    name: $("name").value.trim(),
    department: $("department").value.trim(),
    position: $("position").value.trim(),
    salary: safeNumber($("salary").value),
    experience: safeNumber($("experience").value),
    attendance: safeNumber($("attendance").value),
    overtimeHours: safeNumber($("overtime").value),
    source: "local",
    createdAt: new Date().toISOString(),
  });

  if (editingIndex !== "") {
    state.employees[Number(editingIndex)] = employee;
  } else {
    state.employees.unshift(employee);
  }

  await persistEmployees();
  refreshUI();
  resetForm();
  showToast("Employee saved successfully.");
}

window.editEmployee = function editEmployee(id) {
  const index = state.employees.findIndex((employee) => employee.id === id);
  const employee = state.employees[index];
  if (!employee) return;
  $("editingIndex").value = index;
  $("employeeDbId").value = employee.id;
  $("employeeId").value = employee.employeeId;
  $("name").value = employee.name;
  $("department").value = employee.department;
  $("position").value = employee.position;
  $("salary").value = employee.salary;
  $("experience").value = employee.experience;
  $("attendance").value = employee.attendance;
  $("overtime").value = employee.overtimeHours;
  $("formTitle").textContent = "Update Employee";
  $("saveEmployeeBtn").textContent = "Update Employee";
  window.scrollTo({ top: $("employeeForm").getBoundingClientRect().top + window.scrollY - 90, behavior: "smooth" });
};

window.deleteEmployee = async function deleteEmployee(id) {
  if (!confirm("Delete this employee record?")) return;
  state.employees = state.employees.filter((employee) => employee.id !== id);
  await persistEmployees();
  refreshUI();
  showToast("Employee deleted.", "danger");
};

window.payEmployee = function payEmployee(id) {
  const employee = state.employees.find((item) => item.id === id);
  if (!employee) return;
  renderSlip(employee, "salarySlipModal");
  const modal = bootstrap.Modal.getOrCreateInstance($("slipModal"));
  modal.show();
  showToast(`Payroll processed for ${employee.name}.`, "success");
};

function generatePdf() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("Vertex HR Payroll Report", 14, 16);
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 24);

  const rows = state.employees.map((employee) => [
    employee.employeeId,
    employee.name,
    employee.department,
    formatCurrency(employee.finalSalary),
    `${employee.attendance}%`,
  ]);

  doc.autoTable({
    startY: 32,
    head: [["Employee ID", "Name", "Department", "Final Salary", "Attendance"]],
    body: rows,
    styles: { fontSize: 9 },
    headStyles: { fillColor: [30, 99, 255] },
  });
  doc.save("vertex-hr-payroll-report.pdf");
}

async function init() {
  loadTheme();
  state.employees = await fetchEmployees();
  refreshUI();

  $("themeToggle").addEventListener("click", toggleTheme);
  $("employeeForm").addEventListener("submit", saveEmployee);
  $("resetBtn").addEventListener("click", () => {
    resetForm();
    showToast("Form cleared.", "secondary");
  });
  $("refreshBtn").addEventListener("click", async () => {
    state.employees = await fetchEmployees();
    refreshUI();
    showToast("Dashboard refreshed.");
  });
  $("searchInput").addEventListener("input", renderTable);
  $("departmentFilter").addEventListener("change", () => {
    renderTable();
    renderProfiles();
  });
  $("salaryFilter").addEventListener("change", () => {
    renderTable();
    renderProfiles();
  });
  $("downloadPdfBtn").addEventListener("click", generatePdf);
  $("previewSlipBtn").addEventListener("click", () => {
    const tempEmployee = calculatePayroll({
      employeeId: $("employeeId").value || "EMP-NEW",
      name: $("name").value || "Employee Name",
      department: $("department").value || "Department",
      position: $("position").value || "Position",
      salary: safeNumber($("salary").value),
      experience: safeNumber($("experience").value),
      attendance: safeNumber($("attendance").value),
      overtimeHours: safeNumber($("overtime").value),
    });
    renderSlip(tempEmployee, "salarySlipPreview");
    bootstrap.Modal.getOrCreateInstance($("slipModal")).show();
  });
}

document.addEventListener("DOMContentLoaded", init);
