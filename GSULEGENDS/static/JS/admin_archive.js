// Admin Archive System JavaScript
console.log('Admin archive JS loaded');

// Global variables
let archivedEmployees = [];
let archivedInventory = [];
let archivedTransactions = [];

// Toast notification function
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = 'toast';

    const icon = type === 'success' ? 'fas fa-check-circle' :
                 type === 'error' ? 'fas fa-exclamation-circle' :
                 type === 'warning' ? 'fas fa-exclamation-triangle' : 'fas fa-info-circle';

    toast.innerHTML = `
        <i class="${icon} toast-icon"></i>
        <span class="toast-message">${message}</span>
    `;

    document.body.appendChild(toast);

    // Remove toast after 3 seconds
    setTimeout(() => {
        toast.remove();
    }, 3000);
}

// Load archived employees
async function loadArchivedEmployees() {
    try {
        const searchTerm = document.getElementById('employeeSearch').value.trim();
        const params = new URLSearchParams();
        if (searchTerm) params.append('search', searchTerm);

        const response = await fetch(`/api/archive/employees?${params}`);
        const data = await response.json();

        if (data.error) {
            console.error('Error loading archived employees:', data.error);
            showToast('Error loading archived employees', 'error');
            return;
        }

        archivedEmployees = data.employees || [];
        displayArchivedEmployees(archivedEmployees);
    } catch (error) {
        console.error('Error loading archived employees:', error);
        showToast('Error loading archived employees', 'error');
    }
}

// Load archived inventory items
async function loadArchivedInventory() {
    try {
        const searchTerm = document.getElementById('inventorySearch').value.trim();
        const params = new URLSearchParams();
        if (searchTerm) params.append('search', searchTerm);

        const response = await fetch(`/api/archive/inventory?${params}`);
        const data = await response.json();

        if (data.error) {
            console.error('Error loading archived inventory:', data.error);
            showToast('Error loading archived inventory', 'error');
            return;
        }

        archivedInventory = data.items || [];
        displayArchivedInventory(archivedInventory);
    } catch (error) {
        console.error('Error loading archived inventory:', error);
        showToast('Error loading archived inventory', 'error');
    }
}

// Load archived transactions
async function loadArchivedTransactions() {
    try {
        const searchTerm = document.getElementById('transactionSearch').value.trim();
        const params = new URLSearchParams();
        if (searchTerm) params.append('search', searchTerm);

        const response = await fetch(`/api/archive/transactions?${params}`);
        const data = await response.json();

        if (data.error) {
            console.error('Error loading archived transactions:', data.error);
            showToast('Error loading archived transactions', 'error');
            return;
        }

        archivedTransactions = data.transactions || [];
        displayArchivedTransactions(archivedTransactions);
    } catch (error) {
        console.error('Error loading archived transactions:', error);
        showToast('Error loading archived transactions', 'error');
    }
}

// Display archived employees
function displayArchivedEmployees(employees) {
    const tbody = document.getElementById('employeeArchiveTableBody');

    if (!employees || employees.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; padding: 40px;">
                    <div style="color: #666;">
                        <i class="fas fa-users" style="font-size: 3rem; margin-bottom: 15px; color: #bdc3c7;"></i>
                        <h3>No archived employees found</h3>
                        <p>Archived employees will appear here</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = employees.map(employee => `
        <tr>
            <td>${employee.id}</td>
            <td>${employee.name}</td>
            <td>${employee.position}</td>
            <td>${employee.department}</td>
            <td>${formatDate(employee.archived_at)}</td>
            <td style="text-align: center;">
                <button class="btn-action btn-restore" onclick="restoreEmployee(${employee.id})" title="Restore Employee">
                    <i class="fas fa-undo"></i> Restore
                </button>
            </td>
        </tr>
    `).join('');
}

// Display archived inventory
function displayArchivedInventory(items) {
    const tbody = document.getElementById('inventoryArchiveTableBody');

    if (!items || items.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center; padding: 40px;">
                    <div style="color: #666;">
                        <i class="fas fa-boxes" style="font-size: 3rem; margin-bottom: 15px; color: #bdc3c7;"></i>
                        <h3>No archived inventory items found</h3>
                        <p>Archived inventory items will appear here</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = items.map(item => `
        <tr>
            <td>${item.item_id}</td>
            <td>${item.item_name}</td>
            <td>${item.category_name}</td>
            <td>${item.current_stock}</td>
            <td>${formatDate(item.archived_at)}</td>
            <td style="text-align: center;">
                <button class="btn-action btn-restore" onclick="restoreInventoryItem(${item.item_id})" title="Restore Item">
                    <i class="fas fa-undo"></i> Restore
                </button>
            </td>
        </tr>
    `).join('');
}

// Display archived transactions
function displayArchivedTransactions(transactions) {
    const tbody = document.getElementById('transactionArchiveTableBody');

    if (!transactions || transactions.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 40px;">
                    <div style="color: #666;">
                        <i class="fas fa-history" style="font-size: 3rem; margin-bottom: 15px; color: #bdc3c7;"></i>
                        <h3>No archived transactions found</h3>
                        <p>Archived transactions will appear here</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = transactions.map(transaction => {
        // Parse item images and create text representation
        let itemsText = 'No items';
        try {
            const itemImages = JSON.parse(transaction.item_images || '[]');
            if (itemImages && itemImages.length > 0) {
                itemsText = itemImages.map(item => `${item.quantity}x ${item.name}`).join(', ');
            }
        } catch (e) {
            itemsText = transaction.items_text || 'No items';
        }

        return `
            <tr>
                <td>${transaction.transaction_code}</td>
                <td>${transaction.borrower_name}</td>
                <td>${itemsText}</td>
                <td>${formatDate(transaction.borrow_date)}</td>
                <td>${transaction.actual_return_date ? formatDate(transaction.actual_return_date) : '-'}</td>
                <td>${formatDate(transaction.archived_at)}</td>
                <td style="text-align: center;">
                    <button class="btn-action btn-restore" onclick="restoreTransaction(${transaction.transaction_id})" title="Restore Transaction">
                        <i class="fas fa-undo"></i> Restore
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

// Restore functions
async function restoreEmployee(employeeId) {
    if (!confirm('Are you sure you want to restore this employee? They will be moved back to active status.')) {
        return;
    }

    try {
        const response = await fetch(`/api/restore/employee/${employeeId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            }
        });

        const data = await response.json();

        if (data.success) {
            showToast('Employee restored successfully', 'success');
            loadArchivedEmployees(); // Refresh the list
        } else {
            showToast(data.error || 'Failed to restore employee', 'error');
        }
    } catch (error) {
        console.error('Error restoring employee:', error);
        showToast('Error restoring employee', 'error');
    }
}

async function restoreInventoryItem(itemId) {
    if (!confirm('Are you sure you want to restore this inventory item? It will be moved back to active inventory.')) {
        return;
    }

    try {
        const response = await fetch(`/api/restore/inventory/${itemId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            }
        });

        const data = await response.json();

        if (data.success) {
            showToast('Inventory item restored successfully', 'success');
            loadArchivedInventory(); // Refresh the list
        } else {
            showToast(data.error || 'Failed to restore inventory item', 'error');
        }
    } catch (error) {
        console.error('Error restoring inventory item:', error);
        showToast('Error restoring inventory item', 'error');
    }
}

async function restoreTransaction(transactionId) {
    if (!confirm('Are you sure you want to restore this transaction? It will be moved back to active transactions.')) {
        return;
    }

    try {
        const response = await fetch(`/api/restore/transaction/${transactionId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            }
        });

        const data = await response.json();

        if (data.success) {
            showToast('Transaction restored successfully', 'success');
            loadArchivedTransactions(); // Refresh the list
        } else {
            showToast(data.error || 'Failed to restore transaction', 'error');
        }
    } catch (error) {
        console.error('Error restoring transaction:', error);
        showToast('Error restoring transaction', 'error');
    }
}


// Utility function to format dates
function formatDate(dateString) {
    if (!dateString) return '-';
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return new Date(dateString).toLocaleDateString(undefined, options);
}

// Tab switching functionality
function switchTab(tabId) {
    // Hide all tab contents
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });

    // Remove active class from all tabs
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.remove('active');
    });

    // Show selected tab content
    document.getElementById(tabId).classList.add('active');

    // Add active class to selected tab
    document.querySelector(`[data-tab="${tabId}"]`).classList.add('active');

    // Load data for the selected tab
    switch (tabId) {
        case 'employees':
            loadArchivedEmployees();
            break;
        case 'inventory':
            loadArchivedInventory();
            break;
        case 'transactions':
            loadArchivedTransactions();
            break;
    }
}

// Initialize when page loads
document.addEventListener('DOMContentLoaded', function() {
    console.log('Archive page loaded');

    // Set up tab switching
    document.querySelectorAll('.tab').forEach(tab => {
        tab.addEventListener('click', function() {
            const tabId = this.getAttribute('data-tab');
            switchTab(tabId);
        });
    });

    // Set up search functionality with debouncing
    const employeeSearch = document.getElementById('employeeSearch');
    const inventorySearch = document.getElementById('inventorySearch');
    const transactionSearch = document.getElementById('transactionSearch');

    let searchTimeout;

    if (employeeSearch) {
        employeeSearch.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                loadArchivedEmployees();
            }, 300);
        });
    }

    if (inventorySearch) {
        inventorySearch.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                loadArchivedInventory();
            }, 300);
        });
    }

    if (transactionSearch) {
        transactionSearch.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                loadArchivedTransactions();
            }, 300);
        });
    }

    // Load initial data for the active tab
    loadArchivedEmployees();
});