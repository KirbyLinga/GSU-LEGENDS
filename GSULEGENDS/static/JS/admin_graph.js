// Admin Graph JavaScript
document.addEventListener('DOMContentLoaded', function() {
    let borrowedChart = null;
    let stockChart = null;
    let currentData = { borrowed: [], stock: [] };

    // Get DOM elements
    const limitSelect = document.getElementById('limit-select');
    const periodSelect = document.getElementById('period-select');
    const sortSelect = document.getElementById('sort-select');
    const searchInput = document.getElementById('search-bar');
    const borrowedChartTitle = document.getElementById('borrowed-chart-title');
    const borrowedCanvas = document.getElementById('borrowedChart');
    const stockCanvas = document.getElementById('stockChart');
    const borrowedTimestamp = document.getElementById('borrowed-timestamp');
    const stockTimestamp = document.getElementById('stock-timestamp');

    // Initialize on page load
    loadData();

    // Event listeners
    limitSelect.addEventListener('change', loadData);
    periodSelect.addEventListener('change', loadData);
    sortSelect.addEventListener('change', loadData);
    searchInput.addEventListener('input', updateCharts);

    async function loadData() {
        const limit = limitSelect.value;
        const period = periodSelect.value;
        const sort = sortSelect.value;

        // Show loading state
        showLoadingState();

        try {
            // Fetch both datasets in parallel
            const [borrowedResponse, stockResponse] = await Promise.all([
                fetch(`/api/graph/most-borrowed?limit=${limit}&period=${period}&sort=${sort}`),
                fetch(`/api/graph/most-stock?limit=${limit}&sort=${sort}`)
            ]);

            const borrowedData = await borrowedResponse.json();
            const stockData = await stockResponse.json();

            // Store data
            currentData.borrowed = borrowedData.items || [];
            currentData.stock = stockData.items || [];

            // Update timestamps
            const now = new Date();
            const timestamp = now.toLocaleDateString();
            borrowedTimestamp.textContent = timestamp;
            stockTimestamp.textContent = timestamp;

            // Update charts
            updateCharts();

        } catch (error) {
            console.error('Error loading chart data:', error);
            showErrorState();
        } finally {
            hideLoadingState();
        }
    }

    function updateCharts() {
        const period = periodSelect.value;
        const searchTerm = searchInput.value.toLowerCase().trim();

        // Update borrowed chart title
        const periodLabels = {
            all: 'All Time',
            week: 'This Week',
            month: 'This Month',
            year: 'This Year'
        };
        borrowedChartTitle.innerHTML = `<i class="fas fa-hand-holding"></i> Most Borrowed Items (${periodLabels[period]})`;

        // Apply search filter to both datasets
        let borrowedItems = currentData.borrowed;
        let stockItems = currentData.stock;

        if (searchTerm) {
            borrowedItems = borrowedItems.filter(item =>
                item.item_name.toLowerCase().includes(searchTerm)
            );
            stockItems = stockItems.filter(item =>
                item.item_name.toLowerCase().includes(searchTerm)
            );
        }

        // Render both charts
        renderBorrowedChart(borrowedItems);
        renderStockChart(stockItems);
    }

    function renderBorrowedChart(items) {
        const labels = items.map(item => truncateText(item.item_name, 30));
        const data = items.map(item => item.total_borrowed);

        // Generate different colors for each bar
        const colors = generateColors(items.length);

        if (borrowedChart) {
            borrowedChart.destroy();
        }

        borrowedChart = new Chart(borrowedCanvas, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Total Borrowed',
                    data: data,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderWidth: 2,
                    borderRadius: 4,
                    borderSkipped: false,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return `Borrowed: ${context.parsed.y} times`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            maxRotation: 45,
                            minRotation: 45,
                            font: {
                                size: 11
                            }
                        }
                    },
                    y: {
                        beginAtZero: true,
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        },
                        ticks: {
                            precision: 0
                        },
                        title: {
                            display: true,
                            text: 'Borrowing Count'
                        }
                    }
                },
                elements: {
                    bar: {
                        borderRadius: 4
                    }
                },
                interaction: {
                    mode: 'index',
                    intersect: false
                }
            }
        });
    }

    function renderStockChart(items) {
        const labels = items.map(item => truncateText(item.item_name, 30));
        const data = items.map(item => item.current_stock);

        // Generate different colors for each bar
        const colors = generateColors(items.length);

        if (stockChart) {
            stockChart.destroy();
        }

        stockChart = new Chart(stockCanvas, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Current Stock',
                    data: data,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderWidth: 2,
                    borderRadius: 4,
                    borderSkipped: false,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return `Stock: ${context.parsed.y} units`;
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: {
                            display: false
                        },
                        ticks: {
                            maxRotation: 45,
                            minRotation: 45,
                            font: {
                                size: 11
                            }
                        }
                    },
                    y: {
                        beginAtZero: true,
                        grid: {
                            color: 'rgba(0, 0, 0, 0.1)'
                        },
                        ticks: {
                            precision: 0
                        },
                        title: {
                            display: true,
                            text: 'Stock Quantity'
                        }
                    }
                },
                elements: {
                    bar: {
                        borderRadius: 4
                    }
                },
                interaction: {
                    mode: 'index',
                    intersect: false
                }
            }
        });
    }

    function showLoadingState() {
        borrowedCanvas.parentElement.classList.add('loading');
        stockCanvas.parentElement.classList.add('loading');
    }

    function hideLoadingState() {
        borrowedCanvas.parentElement.classList.remove('loading');
        stockCanvas.parentElement.classList.remove('loading');
    }

    function showErrorState() {
        console.error('Failed to load chart data');
    }

    function truncateText(text, maxLength) {
        if (text.length <= maxLength) return text;
        return text.substring(0, maxLength - 3) + '...';
    }

    function generateColors(count) {
        const baseColors = [
            'rgba(73, 118, 159, 1)',    // Blue
            'rgba(255, 99, 132, 1)',    // Red
            'rgba(54, 162, 235, 1)',    // Light Blue
            'rgba(255, 205, 86, 1)',    // Yellow
            'rgba(75, 192, 192, 1)',    // Teal
            'rgba(153, 102, 255, 1)',   // Purple
            'rgba(255, 159, 64, 1)',    // Orange
            'rgba(199, 199, 199, 1)',   // Gray
            'rgba(83, 102, 255, 1)',    // Indigo
            'rgba(255, 99, 255, 1)',    // Pink
        ];

        const background = baseColors.map(color => color.replace('1)', '0.8)'));
        const border = baseColors;

        const resultBackground = [];
        const resultBorder = [];

        for (let i = 0; i < count; i++) {
            resultBackground.push(background[i % background.length]);
            resultBorder.push(border[i % border.length]);
        }

        return { background: resultBackground, border: resultBorder };
    }
});