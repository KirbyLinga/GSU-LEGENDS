// Equipment Borrowing System JavaScript
console.log('Admin borrowing JS loaded');

// Global data variables
let availableItems = [];
let borrowers = [];
let borrowingTransactions = [];

// Load available equipment
async function loadAvailableEquipment() {
    try {
        // Get current filter values
        const categoryFilter = document.getElementById('categoryFilter');
        const searchInput = document.getElementById('searchAvailable');

        const category = categoryFilter ? categoryFilter.value : 'all';
        const search = searchInput ? searchInput.value : '';

        console.log('Loading equipment with filters:', { category, search });

        // Build query parameters
        const params = new URLSearchParams();
        if (category && category !== 'all') {
            params.append('category', category);
        }
        if (search) {
            params.append('search', search);
        }

        const url = `/api/borrowing/available-items${params.toString() ? '?' + params.toString() : ''}`;
        console.log('Fetching from:', url);

        const response = await fetch(url);
        const data = await response.json();

        console.log('Available items response:', data);

        if (data.error) {
            console.error('Error loading available equipment:', data.error);
            return;
        }

        availableItems = data.items;
        displayAvailableEquipment(data.items);
    } catch (error) {
        console.error('Error loading available equipment:', error);
    }
}

// Display available equipment in grid
function displayAvailableEquipment(items) {
    const container = document.getElementById('availableEquipment');

    if (!items || items.length === 0) {
        container.innerHTML = `
            <div class="no-items">
                <i class="fas fa-box-open"></i>
                <p>No available equipment found</p>
            </div>
        `;
        return;
    }

    container.innerHTML = items.map(item => `
        <div class="equipment-card" data-item-id="${item.id}">
            <div class="equipment-image">
                <img src="${item.image}" alt="${item.name}"
                     onerror="this.src='https://via.placeholder.com/300x200?text=No+Image'">
            </div>
            <div class="equipment-info">
                <h4 class="equipment-name">${item.name}</h4>
                <span class="category-badge" style="background-color: ${item.categoryColor}">
                    ${item.category}
                </span>
                <div class="stock-info">
                    <span class="stock-count">Available: ${item.availableQuantity} ${item.unit}</span>
                    ${item.availableQuantity <= item.stockAlert ?
                        '<span class="low-stock-warning">Low Stock!</span>' : ''}
                </div>
                <p class="equipment-desc">${item.description || 'No description available'}</p>
            </div>
            <div class="equipment-actions">
                <div class="action-buttons">
                    <button class="btn-action btn-borrow" onclick="borrowEquipment(${item.id}, '${item.name}', ${item.availableQuantity})">
                        <i class="fas fa-hand-holding"></i> Borrow
                    </button>
                </div>
            </div>
        </div>
    `).join('');
}



// DOM elements (will be set in setupEventListeners)
let tabs, tabContents, availableEquipmentGrid, borrowTableBody, transactionsTableBody, overdueTableBody;
let borrowModal, returnModal, closeModalButtons, newBorrowBtn, borrowForm, returnForm;
let categoryFilter, searchAvailable, statusFilter, searchTransactions, borrowerInput, selectedItemsList;

// Selected items for borrowing
let selectedItems = [];
// Flag to prevent multiple submissions
let isSubmitting = false;

// Load transactions
async function loadTransactions() {
    const container = document.getElementById('transactionsTableBody');
    if (!container) {
        console.error('Transactions table body not found!');
        return;
    }

    // Get current filter values
    const statusFilter = document.getElementById('statusFilter');
    const searchInput = document.getElementById('searchTransactions');
    const status = statusFilter ? statusFilter.value : 'all';
    const search = searchInput ? searchInput.value : '';

    console.log('Loading transactions with filters:', { status, search });

    // Build query parameters
    const params = new URLSearchParams();
    if (status && status !== 'all') {
        params.append('status', status);
    }
    if (search) {
        params.append('search', search);
    }

    const url = `/api/borrowing/transactions${params.toString() ? '?' + params.toString() : ''}`;
    console.log('Fetching transactions from:', url);

    try {
        const response = await fetch(url);
        const data = await response.json();

        if (data.error) {
            console.error('Error loading transactions:', data.error);
            container.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center; padding: 40px;">
                        <div style="color: #666;">
                            <i class="fas fa-exclamation-triangle" style="font-size: 3rem; margin-bottom: 15px; color: #f39c12;"></i>
                            <h3>Error loading transactions</h3>
                            <p>Please try again later</p>
                        </div>
                    </td>
                </tr>
            `;
            return;
        }

        const transactions = data.transactions || [];

        if (transactions.length === 0) {
            container.innerHTML = `
                <tr>
                    <td colspan="7" style="text-align: center; padding: 40px;">
                        <div style="color: #666;">
                            <i class="fas fa-history" style="font-size: 3rem; margin-bottom: 15px; color: #bdc3c7;"></i>
                            <h3>No borrowing transactions yet</h3>
                            <p>Borrowing transactions will appear here</p>
                        </div>
                    </td>
                </tr>
            `;
            return;
        }

        container.innerHTML = transactions.map(transaction => {
            let actions = '';

            // Show "Mark as Returned" only for borrowed transactions
            if (transaction.status === 'borrowed') {
                actions += `<button class="btn-action btn-return" onclick="markAsReturned(${transaction.transaction_id})" title="Mark as Returned"><i class="fas fa-check"></i> Return</button>`;
                actions += `<button class="btn-action btn-archive" onclick="archiveTransaction(${transaction.transaction_id})" title="Archive Transaction" style="margin-left: 5px;"><i class="fas fa-trash"></i> Archive</button>`;
            }

            // Show "Archive" only for returned or overdue transactions
            if (transaction.status === 'returned' || transaction.status === 'overdue') {
                actions += `<button class="btn-action btn-archive" onclick="archiveTransaction(${transaction.transaction_id})" title="Archive Transaction"><i class="fas fa-trash"></i> Archive</button>`;
            }

            // If no actions available, show a placeholder
            if (!actions) {
                actions = '<span style="color: #666; font-size: 12px;">No actions available</span>';
            }

            // Parse item images
            let imagesHtml = '';
            try {
                const itemImages = JSON.parse(transaction.item_images);
                if (itemImages && itemImages.length > 0 && itemImages[0] !== null) {
                    imagesHtml = itemImages.map(item => `
                        <div style="display: inline-block; margin: 2px; text-align: center;">
                            <img src="${item.image}" alt="${item.name}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 4px; border: 1px solid #ddd;">
                            <div style="font-size: 10px; margin-top: 2px;">${item.quantity}x</div>
                        </div>
                    `).join('');
                } else {
                    imagesHtml = 'No images';
                }
            } catch (e) {
                imagesHtml = 'No images';
            }

            return `
                <tr>
                    <td>${imagesHtml}</td>
                    <td>${transaction.borrower_name}</td>
                    <td>${transaction.items_text}</td>
                    <td>${formatDate(transaction.borrow_date)}</td>
                    <td>${transaction.expected_return_date ? formatDate(transaction.expected_return_date) : '-'}</td>
                    <td><span class="status-badge status-${transaction.status}">${transaction.status}</span></td>
                    <td>${actions}</td>
                </tr>
            `;
        }).join('');

    } catch (error) {
        console.error('Error loading transactions:', error);
        container.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 40px;">
                    <div style="color: #666;">
                        <i class="fas fa-exclamation-triangle" style="font-size: 3rem; margin-bottom: 15px; color: #e74c3c;"></i>
                        <h3>Error loading transactions</h3>
                        <p>Please check your connection and try again</p>
                    </div>
                </td>
            </tr>
        `;
    }
}

// Borrow equipment from equipment card
function borrowEquipment(itemId, itemName, availableQuantity) {
    console.log('Adding item to borrow list:', itemId, itemName, availableQuantity);

    // Check if item is already selected
    const existingItem = selectedItems.find(item => item.id === itemId);
    if (existingItem) {
        if (existingItem.quantity < availableQuantity) {
            existingItem.quantity++;
            console.log('Increased quantity for existing item:', existingItem);
        } else {
            alert(`Cannot add more ${itemName}. Only ${availableQuantity} available.`);
            return;
        }
    } else {
        selectedItems.push({
            id: itemId,
            name: itemName,
            quantity: 1,
            maxQuantity: availableQuantity
        });
        console.log('Added new item to selection:', selectedItems[selectedItems.length - 1]);
    }

    // Open modal (no need to switch tabs since we removed the borrow tab)
    openBorrowModal();
}

// Open borrow modal
function openBorrowModal() {
    console.log('openBorrowModal function called');
    console.log('Opening borrow modal with selected items:', selectedItems);

    const modal = document.getElementById('borrowModal');
    console.log('Modal element:', modal);

    if (!modal) {
        console.error('Borrow modal not found!');
        return;
    }

    // Set borrow date to today (readonly)
    const today = new Date().toISOString().split('T')[0];
    const borrowDateInput = document.getElementById('borrowDate');
    if (borrowDateInput) {
        borrowDateInput.value = today;
        console.log('Set borrow date to:', today);
    } else {
        console.warn('Borrow date input not found');
    }

    // Set default return date to 1 week from today
    const oneWeekFromToday = new Date();
    oneWeekFromToday.setDate(oneWeekFromToday.getDate() + 7);
    const returnDateInput = document.getElementById('expectedReturn');
    if (returnDateInput) {
        returnDateInput.value = oneWeekFromToday.toISOString().split('T')[0];
        returnDateInput.min = today; // Allow return date to be from today onwards
        console.log('Set return date to:', returnDateInput.value);
    } else {
        console.warn('Return date input not found');
    }

    renderSelectedItems();
    modal.style.display = 'flex';
    console.log('Modal display set to flex');
}

// Close borrow modal
function closeBorrowModal() {
    document.getElementById('borrowModal').style.display = 'none';
    document.getElementById('borrowForm').reset();
    selectedItems = [];
    isSubmitting = false; // Reset submission flag
    renderSelectedItems();

    // Re-enable submit button in case it was disabled
    const submitButton = document.querySelector('#borrowForm button[type="submit"]');
    if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = 'Submit Borrow Request';
    }
}

// Render selected items in the borrow modal
function renderSelectedItems() {
    const container = document.getElementById('selectedItemsList');
    if (!container) return;

    if (selectedItems.length === 0) {
        container.innerHTML = `
            <div style="padding: 20px; text-align: center; color: #666;">
                <p>No items selected</p>
            </div>
        `;
        return;
    }

    container.innerHTML = selectedItems.map(item => `
        <div style="display: flex; align-items: center; padding: 5px 0; border-bottom: 1px solid #f5f5f5;">
            <div style="flex: 1; min-width: 0;">
                <strong style="display: block; margin-bottom: 5px;">${item.name}</strong>
                <div>
                    Quantity: <input type="number" value="${item.quantity}" min="1" max="${item.maxQuantity}" onchange="updateQuantity(${item.id}, this.value)" style="width: 60px; padding: 2px; margin: 0 5px; text-align: center;">
                </div>
            </div>
            <button onclick="removeItem(${item.id})" style="background: none; color: #e74c3c; border: none; cursor: pointer; margin-left: 10px; flex-shrink: 0; font-size: 16px; padding: 5px;"><i class="fas fa-times"></i></button>
        </div>
    `).join('');
}

// Quantity adjustment functions
function decreaseQuantity(itemId) {
    const item = selectedItems.find(i => i.id === itemId);
    if (item && item.quantity > 1) {
        item.quantity--;
        renderSelectedItems();
    }
}

function increaseQuantity(itemId) {
    const item = selectedItems.find(i => i.id === itemId);
    if (item && item.quantity < item.maxQuantity) {
        item.quantity++;
        renderSelectedItems();
    }
}

function removeItem(itemId) {
    selectedItems = selectedItems.filter(i => i.id !== itemId);
    renderSelectedItems();
}

function updateQuantity(itemId, newValue) {
    const item = selectedItems.find(i => i.id === itemId);
    if (item) {
        let quantity = parseInt(newValue);
        if (isNaN(quantity) || quantity < 1) {
            quantity = 1;
        } else if (quantity > item.maxQuantity) {
            quantity = item.maxQuantity;
        }
        item.quantity = quantity;
        renderSelectedItems(); // Re-render to update the input value if it was clamped
    }
}


// Handle borrow form submission
function handleBorrowSubmit(event) {
    event.preventDefault(); // Prevent form from submitting normally
    console.log('Handling borrow form submission');

    // Prevent multiple submissions
    if (isSubmitting) {
        console.log('Already submitting, ignoring duplicate submission');
        return;
    }

    if (selectedItems.length === 0) {
        alert('Please select at least one item to borrow');
        return;
    }

    const borrowerName = document.getElementById('borrower').value.trim();
    const expectedReturn = document.getElementById('expectedReturn').value;
    const submitButton = document.querySelector('#borrowForm button[type="submit"]');

    console.log('Form values:', { borrowerName, expectedReturn });

    if (!borrowerName || !expectedReturn) {
        alert('Please fill in all required fields');
        return;
    }

    // Set submitting flag and disable submit button to prevent double submission
    isSubmitting = true;
    if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';
    }

    // Prepare the data for submission
    const borrowData = {
        borrower_name: borrowerName,
        expected_return_date: expectedReturn,
        items: selectedItems.map(item => ({
            item_id: item.id,
            quantity: item.quantity
        }))
    };

    console.log('Submitting borrow request:', borrowData);

    // Submit to backend API
    fetch('/api/borrowing/submit', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(borrowData)
    })
    .then(response => response.json())
    .then(data => {
        // Reset submitting flag
        isSubmitting = false;

        if (data.error) {
            alert('Error: ' + data.error);
            // Re-enable button on error
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = 'Submit Borrow Request';
            }
            return;
        }

        // Show success message
        const borrowDate = new Date().toISOString().split('T')[0];
        alert(`Borrow request submitted successfully!\n\nTransaction Code: ${data.transaction_code}\nBorrower: ${borrowerName}\nItems: ${selectedItems.map(item => `${item.quantity}x ${item.name}`).join(', ')}\nBorrow Date: ${formatDate(borrowDate)}\nReturn Date: ${formatDate(expectedReturn)}`);

        // Reset form and close modal
        closeBorrowModal();

        // Switch to transactions tab to show the new request
        switchTab('transactions');
        loadTransactions();
    })
    .catch(error => {
        console.error('Error submitting borrow request:', error);
        alert('Error submitting borrow request. Please try again.');
        // Reset submitting flag and re-enable button on error
        isSubmitting = false;
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = 'Submit Borrow Request';
        }
    });
}

// Generate borrowing report
function generateBorrowReport() {
    alert('Borrowing report generation feature will be implemented soon!\n\nThis will include:\n- Current borrowing statistics\n- Overdue items report\n- Equipment utilization metrics\n- Borrower activity summary');
}


// Initialize when page loads
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM loaded, initializing...');

    // Load initial data
    loadAvailableEquipment();
    loadTransactions();

    // Set minimum date for expected return to today
    const today = new Date().toISOString().split('T')[0];
    const expectedReturnInput = document.getElementById('expectedReturn');
    if (expectedReturnInput) {
        expectedReturnInput.min = today;
    }

    // Set up event listeners with a slight delay to ensure DOM is ready
    setTimeout(() => {
        setupEventListeners();
    }, 100);
});

// Set up event listeners
function setupEventListeners() {
    console.log('Setting up event listeners...');

    // Get DOM elements with null checks
    const categoryFilter = document.getElementById('categoryFilter');
    const searchAvailable = document.getElementById('searchAvailable');
    const statusFilter = document.getElementById('statusFilter');
    const searchTransactions = document.getElementById('searchTransactions');

    console.log('Filter elements found:', {
        categoryFilter: !!categoryFilter,
        searchAvailable: !!searchAvailable,
        statusFilter: !!statusFilter,
        searchTransactions: !!searchTransactions
    });

    // Get other DOM elements
    tabs = document.querySelectorAll('.tab');
    tabContents = document.querySelectorAll('.tab-content');
    availableEquipmentGrid = document.getElementById('availableEquipment');
    borrowTableBody = document.getElementById('borrowTableBody');
    transactionsTableBody = document.getElementById('transactionsTableBody');
    overdueTableBody = document.getElementById('overdueTableBody');
    borrowModal = document.getElementById('borrowModal');
    returnModal = document.getElementById('returnModal');
    closeModalButtons = document.querySelectorAll('.close-modal');
    newBorrowBtn = document.getElementById('newBorrowBtn');
    borrowForm = document.getElementById('borrowForm');
    returnForm = document.getElementById('returnForm');
    borrowerInput = document.getElementById('borrower');
    selectedItemsList = document.getElementById('selectedItemsList');

    // Tab switching
    tabs.forEach(tab => {
        tab.addEventListener('click', function() {
            // Remove active class from all tabs and contents
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

            // Add active class to clicked tab and corresponding content
            this.classList.add('active');
            const tabId = this.getAttribute('data-tab');
            document.getElementById(tabId).classList.add('active');

            // Load appropriate data based on tab
            if (tabId === 'available') {
                loadAvailableEquipment();
            } else if (tabId === 'transactions') {
                loadTransactions();
            }
        });
    });

    // Filter and search event listeners with debouncing
    if (categoryFilter) {
        categoryFilter.addEventListener('change', function() {
            console.log('Category filter changed:', this.value);
            loadAvailableEquipment(); // Reload with filters
        });
    }

    if (searchAvailable) {
        let searchTimeout;
        searchAvailable.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                console.log('Search available:', this.value);
                loadAvailableEquipment(); // Reload with filters
            }, 300); // Debounce for 300ms
        });
    }

    if (statusFilter) {
        statusFilter.addEventListener('change', function() {
            console.log('Status filter changed:', this.value);
            loadTransactions(); // Reload with filters
        });
    }

    if (searchTransactions) {
        let searchTimeout;
        searchTransactions.addEventListener('input', function() {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                console.log('Search transactions:', this.value);
                loadTransactions(); // Reload with filters
            }, 300); // Debounce for 300ms
        });
    }

    // Modal controls
    if (newBorrowBtn) {
        newBorrowBtn.addEventListener('click', () => {
            openBorrowModal();
        });
    }

    closeModalButtons.forEach(button => {
        button.addEventListener('click', () => {
            if (borrowModal) borrowModal.style.display = 'none';
            if (returnModal) returnModal.style.display = 'none';
        });
    });

    // Close modal when clicking outside
    window.addEventListener('click', (e) => {
        if (borrowModal && e.target === borrowModal) {
            borrowModal.style.display = 'none';
        }
        if (returnModal && e.target === returnModal) {
            returnModal.style.display = 'none';
        }
    });

    // Form submissions
    if (borrowForm) {
        borrowForm.addEventListener('submit', function(e) {
            handleBorrowSubmit(e);
        });
    }
    if (returnForm) {
        returnForm.addEventListener('submit', handleReturnSubmit);
    }

    // Generate report button
    const generateBorrowReportBtn = document.getElementById('generateBorrowReportBtn');
    if (generateBorrowReportBtn) {
        generateBorrowReportBtn.addEventListener('click', function() {
            generateBorrowReport();
        });
    }
}

// Switch between tabs
function switchTab(tabId) {
    tabs.forEach(tab => {
        tab.classList.toggle('active', tab.getAttribute('data-tab') === tabId);
    });

    tabContents.forEach(content => {
        content.classList.toggle('active', content.id === tabId);
    });
}

// Remove this function or update it to just call loadAvailableEquipment
function renderAvailableEquipment() {
    loadAvailableEquipment(); // Just reload with current filters
}

// Render borrow table
function renderBorrowTable() {
    const pendingTransactions = borrowingTransactions.filter(t => t.status === 'pending' || t.status === 'approved');

    if (pendingTransactions.length === 0) {
        borrowTableBody.innerHTML = `
            <tr>
                <td colspan="8" style="text-align: center; padding: 40px;">
                    <div class="empty-state">
                        <i>📋</i>
                        <h3>No pending borrow requests</h3>
                        <p>Click "New Borrow Request" to create one</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    borrowTableBody.innerHTML = pendingTransactions.map(transaction => {
        const borrower = borrowers.find(b => b.id === transaction.borrowerId);
        const itemsText = transaction.items.map(item => {
            const itemData = inventoryData.find(i => i.id === item.itemId);
            return `${item.quantity}x ${itemData.name}`;
        }).join(', ');

        return `
            <tr>
                <td>${transaction.transactionCode}</td>
                <td>${borrower.fullName}</td>
                <td>${borrower.department}</td>
                <td>${itemsText}</td>
                <td>${formatDate(transaction.borrowDate)}</td>
                <td>${formatDate(transaction.expectedReturnDate)}</td>
                <td><span class="status-badge status-${transaction.status}">${transaction.status}</span></td>
                <td>
                    ${transaction.status === 'pending' ?
                        `<button class="success" onclick="approveTransaction(${transaction.id})">Approve</button>
                         <button class="danger" onclick="rejectTransaction(${transaction.id})">Reject</button>` :
                        `<button class="success" onclick="markAsBorrowed(${transaction.id})">Mark as Borrowed</button>`
                    }
                </td>
            </tr>
        `;
    }).join('');
}

// Render transactions table
function renderTransactionsTable() {
    const status = statusFilter.value;
    const searchTerm = searchTransactions.value.toLowerCase();

    const filteredTransactions = borrowingTransactions.filter(transaction => {
        const matchesStatus = status === 'all' || transaction.status === status;
        const borrower = borrowers.find(b => b.id === transaction.borrowerId);
        const matchesSearch = transaction.transactionCode.toLowerCase().includes(searchTerm) ||
                             borrower.fullName.toLowerCase().includes(searchTerm) ||
                             transaction.purpose.toLowerCase().includes(searchTerm);
        return matchesStatus && matchesSearch;
    });

    if (filteredTransactions.length === 0) {
        transactionsTableBody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 40px;">
                    <div class="empty-state">
                        <i>📊</i>
                        <h3>No transactions found</h3>
                        <p>Try changing your search or filter criteria</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    transactionsTableBody.innerHTML = filteredTransactions.map(transaction => {
        const borrower = borrowers.find(b => b.id === transaction.borrowerId);
        const itemsText = transaction.items.map(item => {
            const itemData = inventoryData.find(i => i.id === item.itemId);
            return `${item.quantity}x ${itemData.name}`;
        }).join(', ');

        return `
            <tr>
                <td>${transaction.transactionCode}</td>
                <td>${borrower.fullName}</td>
                <td>${itemsText}</td>
                <td>${formatDate(transaction.borrowDate)}</td>
                <td>${transaction.actualReturnDate ? formatDate(transaction.actualReturnDate) : '-'}</td>
                <td><span class="status-badge status-${transaction.status}">${transaction.status}</span></td>
                <td>
                    ${transaction.status === 'borrowed' ?
                        `<button class="success" onclick="openReturnModal(${transaction.id})">Return</button>` :
                        ''
                    }
                </td>
            </tr>
        `;
    }).join('');
}

// Render overdue table
function renderOverdueTable() {
    const today = new Date();
    const overdueTransactions = borrowingTransactions.filter(transaction => {
        if (transaction.status !== 'borrowed') return false;

        const expectedReturn = new Date(transaction.expectedReturnDate);
        return expectedReturn < today;
    });

    if (overdueTransactions.length === 0) {
        overdueTableBody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 40px;">
                    <div class="empty-state">
                        <i>✅</i>
                        <h3>No overdue items</h3>
                        <p>All items have been returned on time</p>
                    </div>
                </td>
            </tr>
        `;
        return;
    }

    overdueTableBody.innerHTML = overdueTransactions.flatMap(transaction => {
        const borrower = borrowers.find(b => b.id === transaction.borrowerId);
        const expectedReturn = new Date(transaction.expectedReturnDate);
        const daysOverdue = Math.floor((today - expectedReturn) / (1000 * 60 * 60 * 24));

        return transaction.items.map(item => {
            const itemData = inventoryData.find(i => i.id === item.itemId);
            return `
                <tr>
                    <td>${transaction.transactionCode}</td>
                    <td>${borrower.fullName}</td>
                    <td>${item.quantity}x ${itemData.name}</td>
                    <td>${formatDate(transaction.borrowDate)}</td>
                    <td>${formatDate(transaction.expectedReturnDate)}</td>
                    <td>${daysOverdue} days</td>
                    <td>
                        <button class="success" onclick="openReturnModal(${transaction.id})">Return</button>
                        <button class="secondary" onclick="contactBorrower(${transaction.borrowerId})">Contact</button>
                    </td>
                </tr>
            `;
        }).join('');
    }).join('');
}

// Populate borrower select
function populateBorrowerSelect() {
    borrowerSelect.innerHTML = '<option value="">Select Borrower</option>' +
        borrowers.map(borrower => `
            <option value="${borrower.id}">${borrower.fullName} - ${borrower.department}</option>
        `).join('');
}

// Populate item select
function populateItemSelect() {
    const borrowableItems = inventoryData.filter(item => item.isBorrowable && item.currentStock > 0);
    itemSelect.innerHTML = '<option value="">Select Equipment to Add</option>' +
        borrowableItems.map(item => `
            <option value="${item.id}">${item.name} (Available: ${item.currentStock})</option>
        `).join('');
}



// Utility functions
function formatDate(dateString) {
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return new Date(dateString).toLocaleDateString(undefined, options);
}

function decreaseQuantity(itemId) {
    const item = selectedItems.find(i => i.id === itemId);
    if (item && item.quantity > 1) {
        item.quantity--;
        renderSelectedItems();
    }
}

function increaseQuantity(itemId) {
    const item = selectedItems.find(i => i.id === itemId);
    if (item && item.quantity < item.maxQuantity) {
        item.quantity++;
        renderSelectedItems();
    }
}

function removeItem(itemId) {
    selectedItems = selectedItems.filter(i => i.id !== itemId);
    renderSelectedItems();
}

// Transaction actions
function approveTransaction(transactionId) {
    const transaction = borrowingTransactions.find(t => t.id === transactionId);
    if (transaction) {
        transaction.status = 'approved';
        renderBorrowTable();
        renderTransactionsTable();
        alert('Borrow request approved!');
    }
}

function rejectTransaction(transactionId) {
    if (confirm('Are you sure you want to reject this borrow request?')) {
        borrowingTransactions = borrowingTransactions.filter(t => t.id !== transactionId);
        renderBorrowTable();
        renderTransactionsTable();
        alert('Borrow request rejected!');
    }
}

function markAsBorrowed(transactionId) {
    const transaction = borrowingTransactions.find(t => t.id === transactionId);
    if (transaction) {
        transaction.status = 'borrowed';

        // Update inventory stock
        transaction.items.forEach(item => {
            const inventoryItem = inventoryData.find(i => i.id === item.itemId);
            if (inventoryItem) {
                inventoryItem.currentStock -= item.quantity;
            }
        });

        renderBorrowTable();
        renderTransactionsTable();
        renderAvailableEquipment();
        alert('Items marked as borrowed!');
    }
}

function contactBorrower(borrowerId) {
    const borrower = borrowers.find(b => b.id === borrowerId);
    if (borrower) {
        alert(`Contact ${borrower.fullName} from ${borrower.department} about the overdue items.`);
    }
}

// Mark transaction as returned
function markAsReturned(transactionId) {
    if (confirm('Mark this transaction as returned? This will update the inventory stock.')) {
        fetch(`/api/borrowing/transactions/${transactionId}/return`, {
            method: 'PUT'
        })
        .then(response => response.json())
        .then(data => {
            if (data.error) {
                alert('Error: ' + data.error);
                return;
            }
            alert('Transaction marked as returned. Inventory stock has been updated.');
            loadTransactions(); // Refresh the transactions list
        })
        .catch(error => {
            console.error('Error marking transaction as returned:', error);
            alert('Error updating transaction. Please try again.');
        });
    }
}

// Archive transaction
function archiveTransaction(transactionId) {
    if (confirm('Are you sure you want to archive this transaction? It will be moved to the archives.')) {
        fetch(`/archive_transaction/${transactionId}`, {
            method: 'POST'
        })
        .then(response => response.json())
        .then(data => {
            if (data.error) {
                alert('Error: ' + data.error);
                return;
            }
            alert('Transaction has been archived.');
            loadTransactions(); // Refresh the transactions list
        })
        .catch(error => {
            console.error('Error archiving transaction:', error);
            alert('Error archiving transaction. Please try again.');
        });
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    loadAvailableEquipment();
    loadTransactions();
    setupEventListeners();
});
