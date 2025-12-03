// Employee data will be loaded from backend
let employees = [];
let attendanceData = [];
let currentMonth;
let lastResetDate = new Date().toDateString();

function initializeApp() {
    checkAndResetCleaningStatus();

    const now = new Date();
    const monthNames = ["January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"];
    currentMonth = monthNames[now.getMonth()] + " " + now.getFullYear();
    document.getElementById('monthDisplay').textContent = currentMonth;

    fetchEmployees();
    setInterval(checkAndResetCleaningStatus, 60000);

    document.getElementById('searchInput').addEventListener('input', () => {
        fetchEmployees(document.getElementById('searchInput').value, document.getElementById('departmentFilter').value);
    });
    document.getElementById('departmentFilter').addEventListener('change', () => {
        fetchEmployees(document.getElementById('searchInput').value, document.getElementById('departmentFilter').value);
    });

    window.addEventListener('resize', handleResize);
    handleResize();
}

async function fetchEmployees(search = "", dept = "all") {
    try {
        const params = new URLSearchParams();
        if (search) params.append('search', search);
        if (dept !== 'all') params.append('department', dept);

        employees = [];
        attendanceData = [];

        const response = await fetch(`/employees?${params}`);
        const data = await response.json();

        const employeeMap = new Map();
        data.forEach(emp => {
            if (!employeeMap.has(emp.id)) {
                employeeMap.set(emp.id, { ...emp, attendance: emp.attendance || [] });
            }
        });

        employees = Array.from(employeeMap.values());
        attendanceData = [...employees];

        renderTable();
    } catch (error) {
        console.error('Error fetching employees:', error);
    }
}

function checkAndResetCleaningStatus() {
    const today = new Date().toDateString();
    if (today !== lastResetDate) {
        resetCleaningStatus();
        lastResetDate = today;
    }
}

async function resetCleaningStatus() {
    try {
        const response = await fetch('/reset_cleaning', {
            method: 'POST'
        });

        if (response.ok) {
            fetchEmployees();
            alert('Cleaning status has been reset for the new day.');
        } else {
            console.error('Failed to reset cleaning status');
        }
    } catch (error) {
        console.error('Error resetting cleaning status:', error);
    }
}

function getInitials(name) {
    return name.split(' ').map(part => part[0]).join('').toUpperCase();
}

document.addEventListener('DOMContentLoaded', function() {
    const photoInput = document.getElementById('employeePhoto');
    if (photoInput) {
        photoInput.addEventListener('change', function(e) {
            const file = e.target.files[0];
            const preview = document.getElementById('previewImage');
            const previewContainer = document.getElementById('imagePreview');

            if (file) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    preview.src = e.target.result;
                    previewContainer.style.display = 'block';
                }
                reader.readAsDataURL(file);
            } else {
                previewContainer.style.display = 'none';
            }
        });
    }

    // Position field validation - only letters and spaces allowed
    const positionInput = document.getElementById('employeePosition');
    if (positionInput) {
        positionInput.addEventListener('input', function(e) {
            // Remove any characters that are not letters or spaces
            const cleanedValue = e.target.value.replace(/[^a-zA-Z\s]/g, '');
            if (e.target.value !== cleanedValue) {
                e.target.value = cleanedValue;
            }
        });

        positionInput.addEventListener('keypress', function(e) {
            // Prevent typing non-letter characters (except spaces)
            const char = String.fromCharCode(e.which);
            if (!/[a-zA-Z\s]/.test(char)) {
                e.preventDefault();
            }
        });
    }
});

function renderTable() {
    const tbody = document.getElementById('employeeBody');
    const cardsContainer = document.getElementById('employeeCards');
    const filteredData = employees;

    tbody.innerHTML = '';
    cardsContainer.innerHTML = '';

    tbody.innerHTML = filteredData.map((emp, idx) => `
        <tr data-employee-id="${emp.id}">
            <td>
                <div class="employee-profile" onclick="openBuildingCleaningModal(${emp.id}, '${emp.name}')" style="cursor: pointer;">
                    <div class="profile-pic">
                        ${emp.photo ? `<img src="/static/uploads/${emp.photo}" alt="${emp.name}">` : getInitials(emp.name)}
                    </div>
                    <div class="name-cell">
                        <div class="employee-name">${emp.name}</div>
                        <div class="employee-position">${emp.position}</div>
                    </div>
                </div>
            </td>
            <td>${emp.department.toUpperCase()}</td>
            <td>${emp.position}</td>
            <td>${emp.assigned_building}</td>
            <td>
                <div class="cleaning-status-summary">
                    <span class="cleaning-progress ${emp.cleaning_status === 'cleaned' ? 'all-cleaned' : 'not-all-cleaned'}">
                        ${emp.cleaned_buildings || 0}/${emp.total_buildings || 0} Buildings
                    </span>
                    <span class="cleaning-status-text ${emp.cleaning_status === 'cleaned' ? 'cleaned' : 'not-cleaned'}">
                        ${emp.cleaning_status === 'cleaned' ? 'All Cleaned' : 'In Progress'}
                    </span>
                </div>
            </td>
            <td>
                <div class="action-buttons">
                    <button class="btn-action btn-attendance" onclick="openAttendanceModal(${idx})">
                        <i class="fas fa-calendar-alt"></i> Attendance
                    </button>
                    <button class="btn-action btn-archive" onclick="archiveEmployee(${emp.id})">
                        <i class="fas fa-archive"></i> Archive
                    </button>
                </div>
            </td>
        </tr>
    `).join('');

    cardsContainer.innerHTML = filteredData.map((emp, idx) => `
        <div class="employee-card" data-employee-id="${emp.id}">
            <div class="card-header" onclick="openBuildingCleaningModal(${emp.id}, '${emp.name}')" style="cursor: pointer;">
                <div class="card-profile-pic">
                    ${emp.photo ? `<img src="/static/uploads/${emp.photo}" alt="${emp.name}">` : getInitials(emp.name)}
                </div>
                <div class="card-info">
                    <div class="card-name">${emp.name}</div>
                    <div class="card-position">${emp.position}</div>
                    <div class="card-dept">${emp.department.toUpperCase()}</div>
                </div>
            </div>
            <div class="card-details">
                <div class="detail-item">
                    <div class="detail-label">Location</div>
                    <div class="detail-value">${emp.assigned_building}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">Cleaning Status</div>
                    <div class="detail-value">
                        <span class="mobile-cleaning-status ${emp.cleaning_status === 'cleaned' ? 'cleaned' : 'not-cleaned'}">
                            ${emp.cleaned_buildings || 0}/${emp.total_buildings || 0} Buildings
                        </span>
                    </div>
                </div>
            </div>
            <div class="card-actions">
                <button class="mobile-btn-attendance" onclick="openAttendanceModal(${idx})">
                    <i class="fas fa-calendar-alt"></i> Attendance
                </button>
                <button class="mobile-btn-archive" onclick="archiveEmployee(${emp.id})">
                    <i class="fas fa-archive"></i> Archive
                </button>
            </div>
        </div>
    `).join('');
}

async function openBuildingCleaningModal(employeeId, employeeName) {
    try {
        const response = await fetch(`/get_employee_buildings/${employeeId}`);
        const data = await response.json();

        const buildingsHTML = data.buildings.map(building => `
            <div class="building-item ${building.status}">
                <div class="building-info">
                    <i class="fas fa-building"></i>
                    <span class="building-name">${building.building_name}</span>
                </div>
                <div class="building-checkbox">
                    <input type="checkbox"
                           id="building_${employeeId}_${building.building_name.replace(/\s+/g, '_')}"
                           ${building.status === 'cleaned' ? 'checked' : ''}
                           onchange="updateBuildingCleaning(${employeeId}, '${building.building_name}', this.checked)">
                    <label for="building_${employeeId}_${building.building_name.replace(/\s+/g, '_')}">
                        ${building.status === 'cleaned' ? 'Cleaned' : 'Not Cleaned'}
                    </label>
                </div>
            </div>
        `).join('');

        document.getElementById('buildingCleaningContent').innerHTML = `
            <div class="building-header">
                <h3>${employeeName}'s Buildings</h3>
                <p class="building-subtitle">Check off each building as it's cleaned</p>
            </div>
            <div class="buildings-list">
                ${buildingsHTML || '<p class="no-buildings">No buildings assigned</p>'}
            </div>
        `;

        document.getElementById('buildingCleaningModal').style.display = 'block';
    } catch (error) {
        console.error('Error loading buildings:', error);
        alert('Failed to load building information');
    }
}

async function updateBuildingCleaning(employeeId, buildingName, isChecked) {
    const checkbox = event.target; // Get the checkbox element

    try {
        const response = await fetch('/update_building_cleaning', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                employee_id: employeeId,
                building_name: buildingName,
                status: isChecked ? 'cleaned' : 'not_cleaned'
            })
        });

        if (response.ok) {
            const result = await response.json();

            // Update the checkbox label
            const label = checkbox.nextElementSibling;
            label.textContent = isChecked ? 'Cleaned' : 'Not Cleaned';

            // Update parent building-item class
            const buildingItem = checkbox.closest('.building-item');
            if (isChecked) {
                buildingItem.classList.remove('not_cleaned');
                buildingItem.classList.add('cleaned');
            } else {
                buildingItem.classList.remove('cleaned');
                buildingItem.classList.add('not_cleaned');
            }

            // Refresh employee list to show updated status
            fetchEmployees();

            // Show completion message if all buildings are cleaned
            if (result.total_buildings === result.cleaned_buildings) {
                setTimeout(() => {
                    alert('All buildings cleaned! Employee marked as present.');
                }, 300);
            }
        } else {
            const errorData = await response.json();
            console.error('Failed to update building cleaning status:', errorData.error);

            // Show specific error message to user
            alert(errorData.error || 'Failed to update building cleaning status');

            // Revert checkbox state on error
            checkbox.checked = !isChecked;
        }
    } catch (error) {
        console.error('Error updating building cleaning:', error);
        // Revert checkbox state on error
        checkbox.checked = !isChecked;
    }
}

function closeBuildingCleaningModal() {
    document.getElementById('buildingCleaningModal').style.display = 'none';
}

async function archiveEmployee(employeeId) {
    if (confirm('Are you sure you want to archive this employee?')) {
        try {
            const response = await fetch('/archive_employee', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    employee_id: employeeId
                })
            });

            if (response.ok) {
                employees = employees.filter(e => e.id !== employeeId);
                attendanceData = employees;
                renderTable();
                alert('Employee archived successfully');
            } else {
                console.error('Failed to archive employee');
                alert('Failed to archive employee');
            }
        } catch (error) {
            console.error('Error archiving employee:', error);
            alert('Error archiving employee');
        }
    }
}


async function updateAttendanceOnBackend(employeeId, day, status) {
    try {
        const response = await fetch('/update_attendance', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                employee_id: employeeId,
                day: day,
                status: status
            })
        });

        if (!response.ok) {
            throw new Error('Failed to update attendance');
        }

        return await response.json();
    } catch (error) {
        console.error('Error updating attendance:', error);
        throw error;
    }
}

function getStatusText(status) {
    switch (status) {
        case 'absent':
            return '0';
        case 'present':
            return '1';
        case 'duty-other':
            return 'D';
        case 'leave':
            return 'L';
        case 'holiday':
            return 'H';
        default:
            return '1';
    }
}

function getMonthName(monthIndex) {
    const months = ["January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"];
    return months[monthIndex];
}

async function toggleAttendance(empIdx, day) {
    const emp = employees[empIdx];
    const now = new Date();
    const currentDate = now.getDate();

    if (day !== currentDate) {
        alert('You can only edit attendance for today!');
        return;
    }

    const statuses = ['present', 'absent', 'leave', 'duty-other', 'holiday'];
    const attendanceData = await fetchAttendanceData(emp.id);
    const currentStatus = attendanceData[day] || 'present';

    const currentIdx = statuses.indexOf(currentStatus);
    const nextIdx = (currentIdx + 1) % statuses.length;
    const newStatus = statuses[nextIdx];

    await updateAttendanceOnBackend(emp.id, day, newStatus);
    openAttendanceModal(empIdx);
}


async function fetchAttendanceData(employeeId) {
    try {
        const response = await fetch(`/get_attendance/${employeeId}`);
        const data = await response.json();

        if (data.attendance) {
            return data.attendance || {};
        } else {
            console.error('Error fetching attendance:', data.error);
            return {};
        }
    } catch (error) {
        console.error('Error fetching attendance data:', error);
        return {};
    }
}

function handleResize() {
    const tableContainer = document.querySelector('.employee-table-container');
    const cardsContainer = document.querySelector('.employee-cards-mobile');

    if (window.innerWidth <= 768) {
        tableContainer.style.display = 'none';
        cardsContainer.style.display = 'flex';
    } else {
        tableContainer.style.display = 'block';
        cardsContainer.style.display = 'none';
    }
}

async function openAttendanceModal(empIdx) {
    const emp = employees[empIdx];
    if (!emp) return;

    document.getElementById('attendanceModalTitle').textContent = `Attendance Details - ${emp.name}`;
    const attendanceGrid = document.getElementById('attendanceDetails');
    attendanceGrid.innerHTML = '<div class="loading">Loading attendance data...</div>';

    try {
        const attendanceData = await fetchAttendanceData(emp.id);
        const now = new Date();
        const currentYear = now.getFullYear();
        const currentMonth = now.getMonth();
        const currentDate = now.getDate();
        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
        const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();

        let calendarHTML = '';

        for (let i = 0; i < firstDayOfMonth; i++) {
            calendarHTML += `<div class="day-cell empty"></div>`;
        }

        for (let day = 1; day <= daysInMonth; day++) {
            const isCurrentDay = day === currentDate;
            const isEditable = isCurrentDay;
            let status = attendanceData[day] || 'present';
            let statusText = getStatusText(status);

            calendarHTML += `
                <div class="day-cell ${status} ${isCurrentDay ? 'current-day' : ''} ${isEditable ? 'clickable' : 'not-clickable'}"
                     ${isEditable ? `onclick="toggleAttendance(${empIdx}, ${day})"` : ''}>
                    <div class="day-number">${day}</div>
                    <div class="day-status">${statusText}</div>
                    ${isCurrentDay ? '<div class="current-indicator">Today</div>' : ''}
                    ${isEditable ? '<div class="editable-indicator">✏️</div>' : ''}
                </div>
            `;
        }

        attendanceGrid.innerHTML = `
            <div class="employee-details">
                <div class="profile-pic">
                    ${emp.photo ? `<img src="/static/uploads/${emp.photo}" alt="${emp.name}">` : getInitials(emp.name)}
                </div>
                <div class="employee-info">
                    <h3>${emp.name}</h3>
                    <p><strong>Position:</strong> ${emp.position}</p>
                    <p><strong>Department:</strong> ${emp.department.toUpperCase()}</p>
                    <p><strong>Location:</strong> ${emp.assigned_building}</p>
                </div>
            </div>

            <div class="modal-actions">
                <button class="btn-generate-report" onclick="generateMonthlyReport(${empIdx})">
                    <i class="fas fa-file-alt"></i> Generate Monthly Report
                </button>
            </div>

            <div class="attendance-legend">
                <div class="legend-item"><div class="legend-color present"></div><span>Present (1)</span></div>
                <div class="legend-item"><div class="legend-color absent"></div><span>Absent (0)</span></div>
                <div class="legend-item"><div class="legend-color leave"></div><span>Leave (L)</span></div>
                <div class="legend-item"><div class="legend-color duty-other"></div><span>Duty Other (D)</span></div>
                <div class="legend-item"><div class="legend-color holiday"></div><span>Holiday (H)</span></div>
            </div>

            <div class="month-title">${getMonthName(currentMonth)} ${currentYear}</div>
            <div class="calendar-header">
                <div class="day-header">S</div><div class="day-header">M</div><div class="day-header">T</div>
                <div class="day-header">W</div><div class="day-header">T</div><div class="day-header">F</div>
                <div class="day-header">S</div>
            </div>
            <div class="attendance-grid">${calendarHTML}</div>

            <div class="attendance-note">
                <p><i class="fas fa-info-circle"></i> Click on today's date to change attendance status.</p>
                <p><strong>Cycle:</strong> Present → Absent → Leave → Duty Other → Holiday → Present</p>
                <p><em>Note: Only today's attendance can be edited. Attendance is auto-updated when buildings are cleaned.</em></p>
            </div>
        `;

    } catch (error) {
        console.error('Error loading attendance data:', error);
        attendanceGrid.innerHTML = '<div class="error">Error loading attendance data.</div>';
    }

    document.getElementById('attendanceModal').style.display = 'block';
}

async function generateMonthlyReport(empIdx) {
    const emp = employees[empIdx];
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    try {
        const attendanceData = await fetchAttendanceData(emp.id);
        const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

        let presentCount = 0, absentCount = 0, leaveCount = 0, dutyOtherCount = 0, holidayCount = 0;

        for (let day = 1; day <= daysInMonth; day++) {
            const status = attendanceData[day] || 'present';
            switch (status) {
                case 'present': presentCount++; break;
                case 'absent': absentCount++; break;
                case 'leave': leaveCount++; break;
                case 'duty-other': dutyOtherCount++; break;
                case 'holiday': holidayCount++; break;
            }
        }

        let calendarText = `${getMonthName(currentMonth)} ${currentYear}\nSu Mo Tu We Th Fr Sa\n`;
        const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();

        let dayCounter = 1;
        let line = '';
        for (let i = 0; i < 7; i++) {
            if (i < firstDayOfMonth) {
                line += '   ';
            } else {
                const status = attendanceData[dayCounter] || 'present';
                line += getStatusText(status).padStart(2) + ' ';
                dayCounter++;
            }
        }
        calendarText += line + '\n';

        while (dayCounter <= daysInMonth) {
            line = '';
            for (let i = 0; i < 7 && dayCounter <= daysInMonth; i++) {
                const status = attendanceData[dayCounter] || 'present';
                line += getStatusText(status).padStart(2) + ' ';
                dayCounter++;
            }
            calendarText += line + '\n';
        }

        const reportContent = `
═══════════════════════════════════════════════
      MONTHLY ATTENDANCE REPORT
═══════════════════════════════════════════════

Month: ${getMonthName(currentMonth)} ${currentYear}
Generated: ${now.toLocaleString()}

═══════════════════════════════════════════════
EMPLOYEE INFORMATION
═══════════════════════════════════════════════

Name:        ${emp.name}
Position:    ${emp.position}
Department:  ${emp.department.toUpperCase()}
Location:    ${emp.assigned_building}

═══════════════════════════════════════════════
ATTENDANCE SUMMARY
═══════════════════════════════════════════════

Total Working Days: ${daysInMonth - holidayCount}
Present:     ${presentCount} days
Absent:      ${absentCount} days
Leave:       ${leaveCount} days
Duty Other:  ${dutyOtherCount} days
Holiday:     ${holidayCount} days

Attendance Rate: ${((presentCount / (daysInMonth - holidayCount)) * 100).toFixed(1)}%

═══════════════════════════════════════════════
MONTHLY CALENDAR
═══════════════════════════════════════════════

${calendarText}
═══════════════════════════════════════════════
LEGEND
═══════════════════════════════════════════════

1 = Present    0 = Absent    L = Leave
D = Duty Other H = Holiday

═══════════════════════════════════════════════
        `;

        const blob = new Blob([reportContent], { type: 'text/plain' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${emp.name.replace(/\s+/g, '_')}_${currentYear}-${String(currentMonth + 1).padStart(2, '0')}_Report.txt`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);

        alert('Monthly report generated successfully!');
    } catch (error) {
        console.error('Error generating report:', error);
        alert('Failed to generate report.');
    }
}

function closeAttendanceModal() {
    document.getElementById('attendanceModal').style.display = 'none';
}

function openAddEmployeeModal() {
    document.getElementById('addEmployeeModal').style.display = 'block';
}

function closeAddEmployeeModal() {
    document.getElementById('addEmployeeModal').style.display = 'none';
    document.getElementById('employeeForm').reset();
    const imagePreview = document.getElementById('imagePreview');
    if (imagePreview) imagePreview.style.display = 'none';
}

async function addEmployee(e) {
    e.preventDefault();

    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Adding...';

    const formData = new FormData();
    formData.append('name', document.getElementById('employeeName').value.toUpperCase());
    formData.append('position', document.getElementById('employeePosition').value);
    formData.append('department', document.getElementById('employeeDepartment').value);
    formData.append('assigned_building', document.getElementById('employeeLocation').value.toUpperCase());

    const photoInput = document.getElementById('employeePhoto');
    if (photoInput.files && photoInput.files[0]) {
        formData.append('photo', photoInput.files[0]);
    }

    try {
        const response = await fetch('/add_employee', {
            method: 'POST',
            body: formData
        });

        if (response.ok) {
            document.getElementById('employeeForm').reset();
            const imagePreview = document.getElementById('imagePreview');
            if (imagePreview) imagePreview.style.display = 'none';

            closeAddEmployeeModal();
            setTimeout(() => fetchEmployees(), 500);
            alert('Employee added successfully!');
        } else {
            const errorData = await response.json();
            alert(errorData.error || 'Failed to add employee.');
        }
    } catch (error) {
        console.error('Error adding employee:', error);
        alert('Error adding employee.');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Add Employee';
    }
}

document.addEventListener('DOMContentLoaded', initializeApp);

const style = document.createElement('style');
style.textContent = `
    .editable-indicator { position: absolute; bottom: 2px; left: 2px; font-size: 10px; }
    .day-cell.not-clickable { cursor: not-allowed !important; opacity: 0.6; }
    .day-cell.clickable { cursor: pointer; transition: all 0.2s ease; }
    .day-cell.clickable:hover { transform: translateY(-2px); box-shadow: 0 4px 8px rgba(0,0,0,0.15); }
    .modal-actions { margin-bottom: 20px; text-align: center; }
    .btn-generate-report { background: linear-gradient(135deg, #28a745, #20c997); color: white; border: none; padding: 12px 24px; border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: 600; transition: all 0.3s ease; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 4px 15px rgba(40, 167, 69, 0.3); }
    .btn-generate-report:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(40, 167, 69, 0.4); }

    .cleaning-status-summary { display: flex; flex-direction: column; align-items: center; gap: 5px; }
    .cleaning-progress { font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 4px; }
    .all-cleaned { background: #e8f5e9; color: #2e7d32; }
    .not-all-cleaned { background: #fff3e0; color: #f57f17; }

    .building-item { background: white; padding: 15px; margin-bottom: 12px; border-radius: 8px; border-left: 4px solid #ddd; display: flex; justify-content: space-between; align-items: center; transition: all 0.3s ease; }
    .building-item.cleaned { border-left-color: #4caf50; background: #f1f8f4; }
    .building-item.not_cleaned { border-left-color: #ff9800; background: #fff8f0; }
    .building-info { display: flex; align-items: center; gap: 12px; flex: 1; }
    .building-info i { font-size: 24px; color: #49769F; }
    .building-name { font-weight: 600; font-size: 16px; color: #001D39; }
    .building-checkbox { display: flex; align-items: center; gap: 8px; }
    .building-checkbox input[type="checkbox"] { width: 24px; height: 24px; cursor: pointer; }
    .building-checkbox label { font-size: 14px; font-weight: 600; cursor: pointer; }
    .building-header { text-align: center; margin-bottom: 20px; padding-bottom: 15px; border-bottom: 2px solid #e0e0e0; }
    .building-header h3 { margin: 0 0 5px 0; color: #001D39; font-size: 22px; }
    .building-subtitle { margin: 0; color: #666; font-size: 14px; }
    .buildings-list { max-height: 400px; overflow-y: auto; }
    .no-buildings { text-align: center; padding: 40px; color: #999; font-style: italic; }
`;
document.head.appendChild(style);

async function generateComprehensiveReport() {
    if (!confirm('Are you sure you want to generate the comprehensive attendance report? This will download a text file with all employee attendance data for the current month.')) {
        return;
    }

    try {
        const response = await fetch('/generate_attendance_report');
        const data = await response.json();

        if (data.report) {
            const blob = new Blob([data.report], { type: 'text/plain' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Comprehensive_Attendance_Report_${data.month}_${data.year}.txt`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            alert('Comprehensive attendance report generated successfully!');
        } else {
            alert('Failed to generate report. Please try again.');
        }
    } catch (error) {
        console.error('Error generating comprehensive report:', error);
        alert('Error generating report. Please try again.');
    }
}

window.onclick = function(event) {
    const loginModal = document.getElementById('login-modal');
    const logoutModal = document.getElementById('logout-modal');
    const addModal = document.getElementById('addEmployeeModal');
    const attendanceModal = document.getElementById('attendanceModal');
    const buildingModal = document.getElementById('buildingCleaningModal');

    if (event.target == loginModal) hideLoginModal();
    if (event.target == logoutModal) hideLogoutModal();
    if (event.target == addModal) closeAddEmployeeModal();
    if (event.target == attendanceModal) closeAttendanceModal();
    if (event.target == buildingModal) closeBuildingCleaningModal();
}