// Function to fetch inventory items from backend
async function fetchInventory() {
    try {
        const categoryFilter = document.getElementById('categoryFilter').value;
        const searchTerm = document.getElementById('searchInput').value.trim();

        const params = new URLSearchParams();
        if (categoryFilter !== 'all') params.append('category', categoryFilter);
        if (searchTerm) params.append('search', searchTerm);

        const response = await fetch(`/api/inventory?${params}`);
        const data = await response.json();

        if (data.items) {
            renderInventory(data.items);
        } else {
            console.error('Error fetching inventory:', data.error);
            showError('Failed to load inventory items');
        }
    } catch (error) {
        console.error('Error fetching inventory:', error);
        showError('Failed to load inventory items');
    }
}

// Function to render inventory items
function renderInventory(items) {
    const inventoryBody = document.getElementById('inventoryBody');
    inventoryBody.innerHTML = '';

    if (items.length === 0) {
        const emptyRow = document.createElement('tr');
        emptyRow.innerHTML = `
            <td colspan="7" style="text-align: center; padding: 40px; color: #666;">
                <i class="fas fa-box-open" style="font-size: 48px; margin-bottom: 10px;"></i><br>
                No inventory items found
            </td>
        `;
        inventoryBody.appendChild(emptyRow);
        return;
    }

    items.forEach(item => {
        const row = document.createElement('tr');

        // Add class for low or no stock
        if (item.currentStock === 0) {
            row.classList.add('no-stock');
        } else if (item.currentStock <= item.stockAlert) {
            row.classList.add('low-stock');
        }

        // Determine category badge class
        let categoryClass = '';
        switch(item.category) {
            case 'Electric':
                categoryClass = 'category-electric';
                break;
            case 'Plumbing':
                categoryClass = 'category-plumbing';
                break;
            case 'Aircon':
                categoryClass = 'category-aircon';
                break;
            case 'Masonry':
                categoryClass = 'category-masonry';
                break;
            case 'Carpentry':
                categoryClass = 'category-carpentry';
                break;
        }

        // Default image if none provided
        const imageUrl = item.image || 'https://via.placeholder.com/60x60?text=No+Image';

        row.innerHTML = `
            <td><img src="${imageUrl}" alt="${item.name}" class="item-image clickable-image" onclick="zoomImage('${imageUrl}', '${item.name}')" onerror="this.src='https://via.placeholder.com/60x60?text=No+Image'"></td>
            <td>${item.name}</td>
            <td><span class="category-badge ${categoryClass}">${item.category}</span></td>
            <td>${item.currentStock}</td>
            <td class="${item.currentStock <= item.stockAlert ? 'stock-alert' : ''}">${item.stockAlert}</td>
            <td>${item.unit}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn-action btn-stock-in" onclick="openStockInModal(${item.id}, '${item.name}', ${item.currentStock})">
                        <i class="fas fa-plus"></i> Stock In
                    </button>
                    <button class="btn-action btn-stock-out" onclick="openStockOutModal(${item.id}, '${item.name}', ${item.currentStock})">
                        <i class="fas fa-minus"></i> Stock Out
                    </button>
                    <button class="btn-action btn-edit" onclick="openEditItemModal(${item.id})">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button class="btn-action btn-archive" onclick="archiveItem(${item.id}, '${item.name}')">
                        <i class="fas fa-archive"></i> Archive
                    </button>
                </div>
            </td>
        `;

        inventoryBody.appendChild(row);
    });
}

// Function to open edit item modal
function openEditItemModal(itemId) {
    // First fetch the current item data
    fetch('/api/inventory')
        .then(response => response.json())
        .then(data => {
            if (data.items) {
                const item = data.items.find(item => item.id === itemId);
                if (item) {
                    // Populate the form
                    document.getElementById('editItemId').value = item.id;
                    document.getElementById('editItemName').value = item.name;
                    document.getElementById('editItemCategory').value = item.category;
                    document.getElementById('editItemAlert').value = item.stockAlert;
                    document.getElementById('editItemUnit').value = item.unit;

                    // Handle existing image
                    if (item.image) {
                        document.getElementById('editPreviewImage').src = item.image;
                        document.getElementById('editImagePreview').style.display = 'block';
                    } else {
                        document.getElementById('editImagePreview').style.display = 'none';
                    }

                    // Show the modal
                    document.getElementById('editItemModal').style.display = 'block';
                }
            }
        })
        .catch(error => {
            console.error('Error fetching item data:', error);
        });
}

// Function to close edit item modal
function closeEditItemModal() {
    document.getElementById('editItemModal').style.display = 'none';
    document.getElementById('editItemForm').reset();
    document.getElementById('editImagePreview').style.display = 'none';
}

// Function to update item from form
async function updateItem(event) {
    event.preventDefault();

    const itemId = document.getElementById('editItemId').value;
    const formDataObj = new FormData();
    formDataObj.append('item_name', document.getElementById('editItemName').value.trim());
    formDataObj.append('category_name', document.getElementById('editItemCategory').value);
    formDataObj.append('stock_alert', parseInt(document.getElementById('editItemAlert').value));
    formDataObj.append('unit', document.getElementById('editItemUnit').value.trim() || 'pcs');

    const imageFile = document.getElementById('editItemImage').files[0];
    if (imageFile) {
        formDataObj.append('image', imageFile);
    }

    // Basic validation
    if (!formDataObj.get('item_name') || !formDataObj.get('category_name')) {
        console.error('Please fill in all required fields.');
        return;
    }

    if (parseInt(formDataObj.get('stock_alert')) < 0) {
        console.error('Stock alert value cannot be negative.');
        return;
    }

    try {
        const response = await fetch(`/api/inventory/${itemId}`, {
            method: 'PUT',
            body: formDataObj
        });

        if (response.ok) {
            closeEditItemModal();
            fetchInventory(); // Refresh the list
        } else {
            const errorData = await response.json();
            console.error('Failed to update item:', errorData.error || 'Unknown error');
        }
    } catch (error) {
        console.error('Error updating item:', error);
    }
}

// Function to archive item
async function archiveItem(itemId, itemName) {
    if (confirm(`Are you sure you want to archive "${itemName}"? It will be moved to the archives.`)) {
        try {
            const response = await fetch(`/archive_inventory/${itemId}`, {
                method: 'POST'
            });

            if (response.ok) {
                fetchInventory(); // Refresh the list
            } else {
                const errorData = await response.json();
                console.error('Failed to archive item:', errorData.error || 'Unknown error');
            }
        } catch (error) {
            console.error('Error archiving item:', error);
        }
    }
}

// Function to open add item modal
function openAddItemModal() {
    document.getElementById('addItemModal').style.display = 'block';
    document.getElementById('itemForm').reset();
    document.getElementById('imagePreview').style.display = 'none';
}

// Function to close add item modal
function closeAddItemModal() {
    document.getElementById('addItemModal').style.display = 'none';
    document.getElementById('itemForm').reset();
    document.getElementById('imagePreview').style.display = 'none';
}

// Stock In/Out Modal Functions
let currentStockItemId = null;

function openStockInModal(itemId, itemName, currentStock) {
    currentStockItemId = itemId;
    document.getElementById('stockInItemName').textContent = itemName;
    document.getElementById('stockInCurrentStock').textContent = currentStock;
    document.getElementById('stockInQuantity').value = '';
    document.getElementById('stockInModal').style.display = 'block';
}

function closeStockInModal() {
    document.getElementById('stockInModal').style.display = 'none';
    currentStockItemId = null;
}

function openStockOutModal(itemId, itemName, currentStock) {
    currentStockItemId = itemId;
    document.getElementById('stockOutItemName').textContent = itemName;
    document.getElementById('stockOutCurrentStock').textContent = currentStock;
    document.getElementById('stockOutQuantity').value = '';
    document.getElementById('stockOutModal').style.display = 'block';
}

function closeStockOutModal() {
    document.getElementById('stockOutModal').style.display = 'none';
    currentStockItemId = null;
}

async function processStockIn() {
    const quantity = parseInt(document.getElementById('stockInQuantity').value);

    if (!quantity || quantity <= 0) {
        console.error('Please enter a valid quantity greater than 0.');
        return;
    }

    try {
        const response = await fetch(`/api/inventory/${currentStockItemId}/stock-in`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ quantity: quantity })
        });

        if (response.ok) {
            closeStockInModal();
            fetchInventory(); // Refresh the list
        } else {
            const errorData = await response.json();
            console.error('Failed to update stock:', errorData.error || 'Unknown error');
        }
    } catch (error) {
        console.error('Error updating stock:', error);
    }
}

async function processStockOut() {
    const quantity = parseInt(document.getElementById('stockOutQuantity').value);
    const currentStock = parseInt(document.getElementById('stockOutCurrentStock').textContent);

    if (!quantity || quantity <= 0) {
        console.error('Please enter a valid quantity greater than 0.');
        return;
    }

    if (quantity > currentStock) {
        console.error(`Cannot remove ${quantity} items. Only ${currentStock} items available in stock.`);
        return;
    }

    try {
        const response = await fetch(`/api/inventory/${currentStockItemId}/stock-out`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ quantity: quantity })
        });

        if (response.ok) {
            closeStockOutModal();
            fetchInventory(); // Refresh the list
        } else {
            const errorData = await response.json();
            console.error('Failed to update stock:', errorData.error || 'Unknown error');
        }
    } catch (error) {
        console.error('Error updating stock:', error);
    }
}

// Function to add new item from form
async function addItem(event) {
    event.preventDefault();

    const formDataObj = new FormData();
    formDataObj.append('item_name', document.getElementById('itemName').value.trim());
    formDataObj.append('category_name', document.getElementById('itemCategory').value);
    formDataObj.append('current_stock', parseInt(document.getElementById('itemStock').value));
    formDataObj.append('stock_alert', parseInt(document.getElementById('itemAlert').value));
    formDataObj.append('unit', document.getElementById('itemUnit').value.trim() || 'pcs');

    const imageFile = document.getElementById('itemImage').files[0];
    if (imageFile) {
        formDataObj.append('image', imageFile);
    }

    // Basic validation
    if (!formDataObj.get('item_name') || !formDataObj.get('category_name')) {
        console.error('Please fill in all required fields.');
        return;
    }

    if (parseInt(formDataObj.get('current_stock')) < 0 || parseInt(formDataObj.get('stock_alert')) < 0) {
        console.error('Stock values cannot be negative.');
        return;
    }

    try {
        const response = await fetch('/api/inventory', {
            method: 'POST',
            body: formDataObj
        });

        if (response.ok) {
            closeAddItemModal();
            fetchInventory(); // Refresh the list
        } else {
            const errorData = await response.json();
            console.error('Failed to add item:', errorData.error || 'Unknown error');
        }
    } catch (error) {
        console.error('Error adding item:', error);
    }
}

// Function to show error message
function showError(message) {
    const inventoryBody = document.getElementById('inventoryBody');
    inventoryBody.innerHTML = `
        <tr>
            <td colspan="7" style="text-align: center; padding: 40px; color: #dc3545;">
                <i class="fas fa-exclamation-triangle" style="font-size: 48px; margin-bottom: 10px;"></i><br>
                ${message}
            </td>
        </tr>
    `;
}

// Category display function removed - using select dropdown directly

// Function to generate inventory report
function generateInventoryReport() {
    // Create a simple report
    const items = [];
    const rows = document.querySelectorAll('#inventoryBody tr');

    rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length >= 6) {
            const item = {
                name: cells[1].textContent,
                category: cells[2].textContent,
                stock: cells[3].textContent,
                alert: cells[4].textContent,
                unit: cells[5].textContent
            };
            items.push(item);
        }
    });

    // Create CSV content
    let csvContent = "Item Name,Category,Current Stock,Stock Alert,Unit\n";
    items.forEach(item => {
        csvContent += `"${item.name}","${item.category}","${item.stock}","${item.alert}","${item.unit}"\n`;
    });

    // Download CSV
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "inventory_report.csv");
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Reset stock alerts function removed - no longer needed

// Initialize the application
function initializeInventory() {
    // Event listeners for filters
    document.getElementById('categoryFilter').addEventListener('change', fetchInventory);
    document.getElementById('searchInput').addEventListener('input', fetchInventory);

    // Setup image preview functionality
    setupImagePreviews();

    // Initial load
    fetchInventory();
}

// Setup image preview functionality
function setupImagePreviews() {
    // Add item image preview
    document.getElementById('itemImage').addEventListener('change', function(e) {
        handleImagePreview(e.target, 'previewImage', 'imagePreview');
    });

    // Edit item image preview
    document.getElementById('editItemImage').addEventListener('change', function(e) {
        handleImagePreview(e.target, 'editPreviewImage', 'editImagePreview');
    });
}

// Handle image preview
function handleImagePreview(input, imgId, containerId) {
    const file = input.files[0];
    const preview = document.getElementById(imgId);
    const container = document.getElementById(containerId);

    if (file) {
        const reader = new FileReader();

        reader.onload = function(e) {
            preview.src = e.target.result;
            container.style.display = 'block';
        }

        reader.readAsDataURL(file);
    } else {
        container.style.display = 'none';
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', initializeInventory);

// Image Zoom Functions
function zoomImage(imageSrc, itemName) {
    const modal = document.getElementById('imageZoomModal');
    const zoomedImage = document.getElementById('zoomedImage');
    const caption = document.getElementById('zoomCaption');

    zoomedImage.src = imageSrc;
    caption.textContent = itemName;
    modal.style.display = 'block';
}

function closeImageZoom() {
    document.getElementById('imageZoomModal').style.display = 'none';
}

// Close modal when clicking outside
window.onclick = function(event) {
    const addModal = document.getElementById('addItemModal');
    const editModal = document.getElementById('editItemModal');
    const stockInModal = document.getElementById('stockInModal');
    const stockOutModal = document.getElementById('stockOutModal');
    const zoomModal = document.getElementById('imageZoomModal');
    if (event.target == addModal) {
        closeAddItemModal();
    }
    if (event.target == editModal) {
        closeEditItemModal();
    }
    if (event.target == stockInModal) {
        closeStockInModal();
    }
    if (event.target == stockOutModal) {
        closeStockOutModal();
    }
    if (event.target == zoomModal) {
        closeImageZoom();
    }
}