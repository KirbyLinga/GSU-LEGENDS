from flask import Flask, render_template, redirect, url_for, request, flash, session, jsonify, send_file, Response
import mysql.connector
import os
import calendar
from werkzeug.security import check_password_hash
from werkzeug.utils import secure_filename
from datetime import date, datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter, A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, PageBreak
from reportlab.platypus.flowables import HRFlowable
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_RIGHT
from io import BytesIO

app = Flask(__name__)
app.config['SECRET_KEY'] = 'your-secret-key-here'
app.config['UPLOAD_FOLDER'] = 'static/uploads'

# MySQL Connection Function
def get_connection():
    return mysql.connector.connect(
        host="localhost",
        user="root",
        password="kirbi@123",
        database="gsu_system"
    )

# Initialize database with new schema
def init_database():
    try:
        connection = get_connection()
        cursor = connection.cursor()

        # Create users table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                email VARCHAR(255) NOT NULL UNIQUE,
                password VARCHAR(255) NOT NULL,
                is_admin TINYINT(1) DEFAULT 0,
                verified TINYINT(1) DEFAULT 0
            )
        """)

        # Create categories table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS categories (
                category_id INT AUTO_INCREMENT PRIMARY KEY,
                category_name VARCHAR(100) NOT NULL UNIQUE,
                category_color VARCHAR(7) DEFAULT '#3498db',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Create items table (inventory)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS items (
                item_id INT AUTO_INCREMENT PRIMARY KEY,
                item_name VARCHAR(255) NOT NULL,
                category_id INT NOT NULL,
                current_stock INT NOT NULL DEFAULT 0,
                stock_alert INT NOT NULL DEFAULT 0,
                unit VARCHAR(50) NOT NULL DEFAULT 'pcs',
                image_path VARCHAR(500),
                description TEXT,
                is_borrowable BOOLEAN DEFAULT TRUE,
                archived_at TIMESTAMP NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (category_id) REFERENCES categories(category_id)
            )
        """)

        # Create borrowers table (keeping for compatibility but not used in new borrowing system)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS borrowers (
                borrower_id INT AUTO_INCREMENT PRIMARY KEY,
                employee_id VARCHAR(20) UNIQUE NOT NULL,
                full_name VARCHAR(255) NOT NULL,
                department VARCHAR(255) NOT NULL,
                position VARCHAR(255) NOT NULL,
                contact_info VARCHAR(255),
                status VARCHAR(20) DEFAULT 'active',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Disable foreign key checks temporarily
        cursor.execute("SET FOREIGN_KEY_CHECKS = 0")

        # Drop tables in correct order (child tables first)
        cursor.execute("DROP TABLE IF EXISTS inventory_logs")
        cursor.execute("DROP TABLE IF EXISTS borrowed_items")
        cursor.execute("DROP TABLE IF EXISTS borrowing_transactions")

        # Re-enable foreign key checks
        cursor.execute("SET FOREIGN_KEY_CHECKS = 1")

        # Create borrowing_transactions table
        cursor.execute("""
            CREATE TABLE borrowing_transactions (
                transaction_id INT AUTO_INCREMENT PRIMARY KEY,
                borrower_name VARCHAR(255) NOT NULL,
                transaction_code VARCHAR(20) UNIQUE NOT NULL,
                borrow_date DATETIME NOT NULL,
                expected_return_date DATETIME NOT NULL,
                actual_return_date DATETIME NULL,
                status ENUM('pending', 'approved', 'rejected', 'borrowed', 'returned', 'overdue') DEFAULT 'pending',
                approved_by INT NULL,
                notes TEXT,
                archived_at TIMESTAMP NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (approved_by) REFERENCES users(id)
            )
        """)

        # Create borrowed_items table
        cursor.execute("""
            CREATE TABLE borrowed_items (
                borrowed_item_id INT AUTO_INCREMENT PRIMARY KEY,
                transaction_id INT NOT NULL,
                item_id INT NOT NULL,
                quantity_borrowed INT NOT NULL,
                quantity_returned INT DEFAULT 0,
                condition_before VARCHAR(20) DEFAULT 'good',
                condition_after VARCHAR(20),
                notes TEXT,
                FOREIGN KEY (transaction_id) REFERENCES borrowing_transactions(transaction_id) ON DELETE CASCADE,
                FOREIGN KEY (item_id) REFERENCES items(item_id)
            )
        """)

        # Create inventory_logs table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS inventory_logs (
                log_id INT AUTO_INCREMENT PRIMARY KEY,
                item_id INT NOT NULL,
                previous_stock INT NOT NULL,
                new_stock INT NOT NULL,
                change_type ENUM('IN', 'OUT', 'ADJUST', 'BORROW', 'RETURN') NOT NULL,
                transaction_id INT NULL,
                reason TEXT,
                changed_by INT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (item_id) REFERENCES items(item_id),
                FOREIGN KEY (transaction_id) REFERENCES borrowing_transactions(transaction_id),
                FOREIGN KEY (changed_by) REFERENCES users(id)
            )
        """)

        # Insert default categories
        cursor.execute("""
            INSERT IGNORE INTO categories (category_name, category_color) VALUES
            ('Electric', '#3498db'),
            ('Plumbing', '#27ae60'),
            ('Aircon', '#e74c3c'),
            ('Masonry', '#f39c12'),
            ('Carpentry', '#9b59b6')
        """)

        # Insert default admin user
        cursor.execute("""
            INSERT IGNORE INTO users (email, password, is_admin, verified)
            VALUES ('admact123@gmail.com', 'admin_1234', 1, 1)
        """)

        # Insert sample borrowers
        cursor.execute("""
            INSERT IGNORE INTO borrowers (employee_id, full_name, department, position)
            VALUES
            ('EMP001', 'John Doe', 'IT Department', 'Software Engineer'),
            ('EMP002', 'Jane Smith', 'HR Department', 'HR Manager'),
            ('EMP003', 'Bob Johnson', 'Finance Department', 'Accountant'),
            ('EMP004', 'Alice Brown', 'Marketing Department', 'Marketing Specialist'),
            ('EMP005', 'Charlie Wilson', 'Operations Department', 'Operations Manager')
        """)

        # Clear any existing sample data (optional - remove if you want to keep existing data)
        cursor.execute("DELETE FROM items WHERE item_name IN ('Computer Mouse', 'Laptop', 'Mechanical Keyboard', 'Bluetooth Speaker', 'Pipe Wrench', 'AC Compressor', 'Cement Bag', 'Hammer', 'Screwdriver Set')")

        # Create employees table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS employees (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                position VARCHAR(255) NOT NULL,
                department VARCHAR(255) NOT NULL,
                assigned_building TEXT NOT NULL,
                photo VARCHAR(500),
                status ENUM('active', 'archived') DEFAULT 'active',
                archived_at TIMESTAMP NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Create employee_buildings table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS employee_buildings (
                id INT AUTO_INCREMENT PRIMARY KEY,
                employee_id INT NOT NULL,
                building_name VARCHAR(255) NOT NULL,
                FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
                UNIQUE KEY unique_employee_building (employee_id, building_name)
            )
        """)

        # Create attendance table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS attendance (
                id INT AUTO_INCREMENT PRIMARY KEY,
                employee_id INT NOT NULL,
                attendance_date DATE NOT NULL,
                status ENUM('present', 'absent', 'leave', 'duty-other', 'holiday') NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
                UNIQUE KEY unique_employee_date (employee_id, attendance_date)
            )
        """)

        # Create building_cleaning_status table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS building_cleaning_status (
                id INT AUTO_INCREMENT PRIMARY KEY,
                employee_id INT NOT NULL,
                building_name VARCHAR(255) NOT NULL,
                status ENUM('cleaned', 'not_cleaned') DEFAULT 'not_cleaned',
                date DATE NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
                UNIQUE KEY unique_employee_building_date (employee_id, building_name, date)
            )
        """)


        connection.commit()
        print("Database initialized successfully with new schema")

    except Exception as e:
        print(f"Error initializing database: {e}")
    finally:
        cursor.close()
        connection.close()

@app.route('/')
def home():
    return render_template('landingpage.html')

@app.route('/index')
def index():
    return render_template('landingpage.html')

@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")

        if not email or not password:
            flash("Please enter both email and password.", "danger")
            return redirect(url_for("login"))

        try:
            connection = get_connection()
            cursor = connection.cursor(buffered=True, dictionary=True)
            cursor.execute("SELECT * FROM users WHERE email = %s", (email,))
            user = cursor.fetchone()
            cursor.close()
            connection.close()

            if not user:
                flash("Account not found. Please register first.", "danger")
                return redirect(url_for("login"))

            password_check = False
            if user['password'].startswith(('$2b$', '$2a$', '$2y$')):
                password_check = check_password_hash(user['password'], password)
            else:
                password_check = (user['password'] == password)

            if not password_check:
                flash("Incorrect password. Please try again.", "danger")
                return redirect(url_for("login"))

            session['user'] = {
                'id': user['id'],
                'email': user['email'],
                'is_admin': user.get('is_admin', False)
            }

            flash("Login successful!", "success")
            if user.get('is_admin'):
                return redirect(url_for("admin_dashboard"))
            else:
                return redirect(url_for("index"))

        except Exception as e:
            print(f"DEBUG LOGIN: Database error: {e}")
            flash("Database error. Please try again.", "danger")
            return redirect(url_for("login"))

    return render_template("landingpage.html")

@app.route("/logout")
def logout():
    session.clear()
    flash("You have been logged out successfully.", "info")
    return redirect(url_for("home"))

@app.route('/admin_dashboard')
def admin_dashboard():
    user = session.get('user')
    if not user or not user.get('is_admin'):
        flash('Access denied. Admin privileges required.', 'danger')
        return redirect(url_for('login'))
    return render_template('admin/admin_dashboard.html', user=user, active_page='dashboard')

@app.route('/admin_monitoring')
def admin_monitoring():
    user = session.get('user')
    if not user or not user.get('is_admin'):
        flash('Access denied. Admin privileges required.', 'danger')
        return redirect(url_for('login'))
    return render_template('admin/admin_monitoring.html', user=user, active_page='monitoring')

@app.route('/admin_mail')
def admin_mail():
    user = session.get('user')
    if not user or not user.get('is_admin'):
        flash('Access denied. Admin privileges required.', 'danger')
        return redirect(url_for('login'))
    return render_template('admin/admin_mail.html', user=user, active_page='mail')

@app.route('/admin_maintenance')
def admin_maintenance():
    user = session.get('user')
    if not user or not user.get('is_admin'):
        flash('Access denied. Admin privileges required.', 'danger')
        return redirect(url_for('login'))
    return render_template('admin/admin_maintenance.html', user=user, active_page='maintenance')

@app.route('/admin_inventory')
def admin_inventory():
    user = session.get('user')
    if not user or not user.get('is_admin'):
        flash('Access denied. Admin privileges required.', 'danger')
        return redirect(url_for('login'))
    return render_template('admin/admin_inventory.html', user=user, active_page='inventory')

@app.route('/admin_borrowing')
def admin_borrowing():
    user = session.get('user')
    if not user or not user.get('is_admin'):
        flash('Access denied. Admin privileges required.', 'danger')
        return redirect(url_for('login'))
    return render_template('admin/admin_borrowing.html', user=user, active_page='borrowing')

@app.route('/admin_graph')
def admin_graph():
    user = session.get('user')
    if not user or not user.get('is_admin'):
        flash('Access denied. Admin privileges required.', 'danger')
        return redirect(url_for('login'))
    return render_template('admin/admin_graph.html', user=user, active_page='graph')

@app.route('/admin_archive')
def admin_archive():
    user = session.get('user')
    if not user or not user.get('is_admin'):
        flash('Access denied. Admin privileges required.', 'danger')
        return redirect(url_for('login'))
    return render_template('admin/admin_archive.html', user=user, active_page='archive')

@app.route('/add_employee', methods=['POST'])
def add_employee():
    try:
        name = request.form['name']
        position = request.form['position']
        department = request.form['department']
        assigned_building = request.form['assigned_building']

        # Validate position field - only letters and spaces allowed
        import re
        if not re.match(r'^[a-zA-Z\s]+$', position):
            return jsonify({"error": "Position field can only contain letters and spaces"}), 400

        photo = request.files.get('photo')
        filename = None

        if photo:
            filename = secure_filename(photo.filename)
            photo.save(os.path.join(app.config["UPLOAD_FOLDER"], filename))

        connection = get_connection()
        cursor = connection.cursor()
        
        # Insert employee
        cursor.execute("""
            INSERT INTO employees (name, position, department, assigned_building, photo, status)
            VALUES (%s, %s, %s, %s, %s, 'active')
        """, (name, position, department, assigned_building, filename))
        
        employee_id = cursor.lastrowid
        
        # Parse and insert buildings (comma-separated)
        buildings = [b.strip() for b in assigned_building.split(',') if b.strip()]
        for building in buildings:
            cursor.execute("""
                INSERT INTO employee_buildings (employee_id, building_name)
                VALUES (%s, %s)
            """, (employee_id, building))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"message": "Employee added successfully"})
    except Exception as e:
        print(f"Error adding employee: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/archive_employee', methods=['POST'])
def archive_employee():
    data = request.json
    employee_id = data['employee_id']

    connection = get_connection()
    cursor = connection.cursor()
    cursor.execute("""
        UPDATE employees
        SET status = 'archived', archived_at = NOW()
        WHERE id = %s
    """, (employee_id,))

    connection.commit()
    cursor.close()
    connection.close()

    return jsonify({"message": "Employee archived"})

@app.route('/archive_inventory/<int:item_id>', methods=['POST'])
def archive_inventory_item(item_id):
    try:
        connection = get_connection()
        cursor = connection.cursor()

        # Set archived_at timestamp to archive the item
        cursor.execute("""
            UPDATE items
            SET archived_at = NOW()
            WHERE item_id = %s
        """, (item_id,))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"message": "Inventory item archived successfully"})

    except Exception as e:
        print(f"Error archiving inventory item: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/archive_transaction/<int:transaction_id>', methods=['POST'])
def archive_borrowing_transaction(transaction_id):
    try:
        connection = get_connection()
        cursor = connection.cursor()

        # Check if transaction exists and can be archived (returned or overdue)
        cursor.execute("""
            SELECT status FROM borrowing_transactions
            WHERE transaction_id = %s
        """, (transaction_id,))
        result = cursor.fetchone()

        if not result:
            cursor.close()
            connection.close()
            return jsonify({"error": "Transaction not found"}), 404

        if result[0] not in ['returned', 'overdue']:
            cursor.close()
            connection.close()
            return jsonify({"error": "Transaction can only be archived if returned or overdue"}), 400

        # Set archived_at timestamp to archive the transaction
        cursor.execute("""
            UPDATE borrowing_transactions
            SET archived_at = NOW()
            WHERE transaction_id = %s
        """, (transaction_id,))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"message": "Transaction archived successfully"})

    except Exception as e:
        print(f"Error archiving transaction: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/restore/employee/<int:employee_id>', methods=['POST'])
def restore_employee(employee_id):
    try:
        connection = get_connection()
        cursor = connection.cursor()

        # Set status back to active and clear archived_at
        cursor.execute("""
            UPDATE employees
            SET status = 'active', archived_at = NULL
            WHERE id = %s
        """, (employee_id,))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"success": True, "message": "Employee restored successfully"})

    except Exception as e:
        print(f"Error restoring employee: {e}")
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/restore/inventory/<int:item_id>', methods=['POST'])
def restore_inventory_item(item_id):
    try:
        connection = get_connection()
        cursor = connection.cursor()

        # Clear archived_at timestamp to restore the item
        cursor.execute("""
            UPDATE items
            SET archived_at = NULL
            WHERE item_id = %s
        """, (item_id,))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"success": True, "message": "Inventory item restored successfully"})

    except Exception as e:
        print(f"Error restoring inventory item: {e}")
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/restore/transaction/<int:transaction_id>', methods=['POST'])
def restore_transaction(transaction_id):
    try:
        connection = get_connection()
        cursor = connection.cursor()

        # Clear archived_at timestamp to restore the transaction
        cursor.execute("""
            UPDATE borrowing_transactions
            SET archived_at = NULL
            WHERE transaction_id = %s
        """, (transaction_id,))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"success": True, "message": "Transaction restored successfully"})

    except Exception as e:
        print(f"Error restoring transaction: {e}")
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/api/archive/employees', methods=['GET'])
def get_archived_employees():
    try:
        search = request.args.get('search', '').strip()

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT id, name, position, department, archived_at
            FROM employees
            WHERE status = 'archived' AND archived_at IS NOT NULL
        """
        params = []

        if search:
            query += " AND (name LIKE %s OR department LIKE %s OR position LIKE %s)"
            search_param = f"%{search}%"
            params.extend([search_param, search_param, search_param])

        query += " ORDER BY archived_at DESC"

        cursor.execute(query, params)
        employees = cursor.fetchall()

        cursor.close()
        connection.close()

        return jsonify({"employees": employees})

    except Exception as e:
        print(f"Error fetching archived employees: {e}")
        return jsonify({"error": str(e), "employees": []}), 500

@app.route('/api/archive/inventory', methods=['GET'])
def get_archived_inventory():
    try:
        search = request.args.get('search', '').strip()

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT i.item_id, i.item_name, c.category_name, i.current_stock, i.archived_at
            FROM items i
            JOIN categories c ON i.category_id = c.category_id
            WHERE i.archived_at IS NOT NULL
        """
        params = []

        if search:
            query += " AND (i.item_name LIKE %s OR c.category_name LIKE %s)"
            search_param = f"%{search}%"
            params.extend([search_param, search_param])

        query += " ORDER BY i.archived_at DESC"

        cursor.execute(query, params)
        items = cursor.fetchall()

        cursor.close()
        connection.close()

        return jsonify({"items": items})

    except Exception as e:
        print(f"Error fetching archived inventory: {e}")
        return jsonify({"error": str(e), "items": []}), 500

@app.route('/api/archive/transactions', methods=['GET'])
def get_archived_transactions():
    try:
        search = request.args.get('search', '').strip()

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT bt.transaction_id, bt.transaction_code, bt.borrower_name,
                   bt.borrow_date, bt.actual_return_date, bt.archived_at,
                   GROUP_CONCAT(
                       CONCAT(bi.quantity_borrowed, 'x ', i.item_name)
                       SEPARATOR ', '
                   ) as items_text
            FROM borrowing_transactions bt
            LEFT JOIN borrowed_items bi ON bt.transaction_id = bi.transaction_id
            LEFT JOIN items i ON bi.item_id = i.item_id
            WHERE bt.archived_at IS NOT NULL
        """
        params = []

        if search:
            query += " AND (bt.transaction_code LIKE %s OR bt.borrower_name LIKE %s)"
            search_param = f"%{search}%"
            params.extend([search_param, search_param])

        query += " GROUP BY bt.transaction_id ORDER BY bt.archived_at DESC"

        cursor.execute(query, params)
        transactions = cursor.fetchall()

        cursor.close()
        connection.close()

        return jsonify({"transactions": transactions})

    except Exception as e:
        print(f"Error fetching archived transactions: {e}")
        return jsonify({"error": str(e), "transactions": []}), 500

@app.route('/employees', methods=['GET'])
def get_employees():
    search = request.args.get("search", "")
    dept = request.args.get("department", "")
    today = date.today()

    query = """
        SELECT e.id, e.name, e.position, e.department, e.assigned_building, e.photo
        FROM employees e
        WHERE e.status = 'active'
    """
    params = []

    if search:
        query += " AND e.name LIKE %s"
        params.append("%" + search + "%")

    if dept and dept != "all":
        query += " AND e.department = %s"
        params.append(dept)

    connection = get_connection()
    cursor = connection.cursor(dictionary=True)
    cursor.execute(query, params)
    employees = cursor.fetchall()
    cursor = connection.cursor(dictionary=True)  # Reset cursor for dictionary mode
    
    # For each employee, get their cleaning status
    for emp in employees:
        # Get total buildings
        cursor.execute("""
            SELECT COUNT(*) as total FROM employee_buildings 
            WHERE employee_id = %s
        """, (emp['id'],))
        total_buildings = cursor.fetchone()['total']
        
        # Get cleaned buildings today
        cursor.execute("""
            SELECT COUNT(*) as cleaned FROM building_cleaning_status 
            WHERE employee_id = %s AND date = %s AND status = 'cleaned'
        """, (emp['id'], today))
        cleaned_buildings = cursor.fetchone()['cleaned']
        
        # Overall status
        if total_buildings > 0 and cleaned_buildings == total_buildings:
            emp['cleaning_status'] = 'cleaned'
        else:
            emp['cleaning_status'] = 'not_cleaned'
        
        emp['total_buildings'] = total_buildings
        emp['cleaned_buildings'] = cleaned_buildings
    
    cursor.close()
    connection.close()

    return jsonify(employees)

@app.route('/get_employee_buildings/<int:employee_id>', methods=['GET'])
def get_employee_buildings(employee_id):
    today = date.today()
    
    connection = get_connection()
    cursor = connection.cursor(dictionary=True)
    
    # Get all buildings for this employee
    cursor.execute("""
        SELECT eb.building_name,
               COALESCE(bcs.status, 'not_cleaned') as status
        FROM employee_buildings eb
        LEFT JOIN building_cleaning_status bcs 
            ON eb.employee_id = bcs.employee_id 
            AND eb.building_name = bcs.building_name 
            AND bcs.date = %s
        WHERE eb.employee_id = %s
        ORDER BY eb.building_name
    """, (today, employee_id))
    
    buildings = cursor.fetchall()
    cursor.close()
    connection.close()
    
    return jsonify({"buildings": buildings})

@app.route('/update_building_cleaning', methods=['POST'])
def update_building_cleaning():
    try:
        data = request.json
        employee_id = data['employee_id']
        building_name = data['building_name']
        status = data['status']
        today = date.today()

        connection = get_connection()
        cursor = connection.cursor()

        # First, check the employee's attendance status for today
        cursor.execute("""
            SELECT status FROM attendance
            WHERE employee_id = %s AND attendance_date = %s
        """, (employee_id, today))

        attendance_record = cursor.fetchone()

        # If employee is not present (absent, leave, holiday, duty-other), prevent cleaning updates
        if attendance_record:
            attendance_status = attendance_record[0]
            if attendance_status in ['absent', 'leave', 'holiday', 'duty-other']:
                cursor.close()
                connection.close()
                return jsonify({
                    "error": f"Cannot update cleaning status. Employee is marked as {attendance_status} today.",
                    "attendance_status": attendance_status
                }), 400

        # If trying to mark as cleaned but employee is not present, prevent it
        if status == 'cleaned' and (not attendance_record or attendance_record[0] != 'present'):
            cursor.close()
            connection.close()
            return jsonify({
                "error": "Cannot mark building as cleaned. Employee must be present (marked as 'present' in attendance) to clean buildings.",
                "attendance_status": attendance_record[0] if attendance_record else None
            }), 400

        # Update building cleaning status
        cursor.execute("""
            INSERT INTO building_cleaning_status (employee_id, building_name, status, date)
            VALUES (%s, %s, %s, %s)
            ON DUPLICATE KEY UPDATE status = %s
        """, (employee_id, building_name, status, today, status))

        # Check if all buildings are cleaned
        cursor.execute("""
            SELECT COUNT(*) as total FROM employee_buildings
            WHERE employee_id = %s
        """, (employee_id,))
        total_buildings = cursor.fetchone()[0]

        cursor.execute("""
            SELECT COUNT(*) as cleaned FROM building_cleaning_status
            WHERE employee_id = %s AND date = %s AND status = 'cleaned'
        """, (employee_id, today))
        cleaned_buildings = cursor.fetchone()[0]

        # Auto-update attendance based on cleaning completion (only if not already set)
        if total_buildings > 0 and cleaned_buildings == total_buildings and status == 'cleaned':
            # All buildings cleaned = ensure Present status
            cursor.execute("""
                INSERT INTO attendance (employee_id, attendance_date, status)
                VALUES (%s, %s, 'present')
                ON DUPLICATE KEY UPDATE status = 'present'
            """, (employee_id, today))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({
            "message": "Building status updated",
            "total_buildings": total_buildings,
            "cleaned_buildings": cleaned_buildings
        })

    except Exception as e:
        print(f"Error updating building cleaning: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/update_attendance', methods=['POST'])
def update_attendance():
    try:
        data = request.get_json()
        employee_id = data.get('employee_id')
        day = data.get('day')
        status = data.get('status')

        today = datetime.now()
        attendance_date = date(today.year, today.month, day)

        connection = get_connection()
        cursor = connection.cursor()

        cursor.execute("""
            INSERT INTO attendance (employee_id, attendance_date, status)
            VALUES (%s, %s, %s)
            ON DUPLICATE KEY UPDATE status = %s, updated_at = CURRENT_TIMESTAMP
        """, (employee_id, attendance_date, status, status))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({'success': True})

    except Exception as e:
        print(f"Error updating attendance: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/get_attendance/<int:employee_id>')
def get_attendance(employee_id):
    try:
        today = datetime.now()
        year = today.year
        month = today.month

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute("""
            SELECT DAY(attendance_date) as day, status
            FROM attendance
            WHERE employee_id = %s
            AND YEAR(attendance_date) = %s
            AND MONTH(attendance_date) = %s
        """, (employee_id, year, month))

        attendance_records = cursor.fetchall()
        cursor.close()
        connection.close()

        attendance_dict = {}
        for record in attendance_records:
            attendance_dict[record['day']] = record['status']

        return jsonify({'attendance': attendance_dict})

    except Exception as e:
        print(f"Error fetching attendance: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/reset_cleaning', methods=['POST'])
def reset_cleaning():
    today = date.today()

    connection = get_connection()
    cursor = connection.cursor()
    cursor.execute("""
        UPDATE building_cleaning_status
        SET status = 'not_cleaned'
        WHERE date = %s
    """, (today,))

    connection.commit()
    cursor.close()
    connection.close()

    return jsonify({"message": "Cleaning status reset"})

@app.route('/generate_attendance_report', methods=['GET'])
def generate_attendance_report():
    try:
        # Get current month
        now = datetime.now()
        year = now.year
        month = now.month
        days_in_month = calendar.monthrange(year, month)[1]

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        # Get all active employees
        cursor.execute("""
            SELECT id, name, position, department
            FROM employees
            WHERE status = 'active'
            ORDER BY name
        """)

        employees = cursor.fetchall()
        report_data = []

        for employee in employees:
            # Get attendance data for the entire month
            cursor.execute("""
                SELECT DAY(attendance_date) as day, status
                FROM attendance
                WHERE employee_id = %s AND YEAR(attendance_date) = %s AND MONTH(attendance_date) = %s
            """, (employee['id'], year, month))

            attendance_records = cursor.fetchall()

            # Create attendance map for the month
            attendance_map = {}
            for record in attendance_records:
                attendance_map[record['day']] = record['status']

            # Fill in missing days with default status
            for day in range(1, days_in_month + 1):
                if day not in attendance_map:
                    # Check if it's a weekend (Saturday=5, Sunday=6)
                    date_obj = date(year, month, day)
                    if date_obj.weekday() >= 5:  # Saturday or Sunday
                        attendance_map[day] = 'weekend'
                    else:
                        attendance_map[day] = 'no_record'

            employee_data = {
                'name': employee['name'],
                'position': employee['position'],
                'department': employee['department'],
                'attendance': attendance_map
            }
            report_data.append(employee_data)

        cursor.close()
        connection.close()

        # Generate the report
        report_content = generate_comprehensive_report(report_data, year, month, days_in_month)

        return jsonify({
            'report': report_content,
            'month': month,
            'year': year
        })

    except Exception as e:
        print(f"Error generating attendance report: {e}")
        return jsonify({"error": str(e)}), 500

def generate_comprehensive_report(employees, year, month, days_in_month):
    month_name = calendar.month_name[month]

    # Create header
    header = f"COMPREHENSIVE ATTENDANCE REPORT - {month_name} {year}\n"
    header += "=" * 100 + "\n\n"

    # Create table header
    table_header = f"{'Employee Name':<25} {'Position':<15} {'Department':<15}"
    for day in range(1, days_in_month + 1):
        table_header += f"{day:>3}"
    table_header += "\n" + "-" * (25 + 15 + 15 + days_in_month * 3) + "\n"

    # Create employee rows
    rows = ""
    for employee in employees:
        row = f"{employee['name'][:24]:<25} {employee['position'][:14]:<15} {employee['department'][:14]:<15}"
        for day in range(1, days_in_month + 1):
            status = employee['attendance'].get(day, 'no_record')
            status_code = get_status_code(status)
            row += f"{status_code:>3}"
        rows += row + "\n"

    # Create legend
    legend = "\n" + "=" * 50 + "\n"
    legend += "LEGEND:\n"
    legend += "  P = Present\n"
    legend += "  A = Absent\n"
    legend += "  L = Leave\n"
    legend += "  D = Duty Other\n"
    legend += "  H = Holiday\n"
    legend += "  W = Weekend\n"
    legend += "  - = No Record\n"
    legend += "=" * 50 + "\n"

    # Summary statistics
    summary = "\nATTENDANCE SUMMARY:\n"
    summary += "-" * 30 + "\n"

    for employee in employees:
        present_count = sum(1 for day in range(1, days_in_month + 1)
                           if employee['attendance'].get(day) == 'present')
        total_working_days = sum(1 for day in range(1, days_in_month + 1)
                                if employee['attendance'].get(day) not in ['weekend', 'holiday'])
        attendance_rate = (present_count / total_working_days * 100) if total_working_days > 0 else 0

        summary += f"{employee['name'][:20]:<20}: {present_count}/{total_working_days} days ({attendance_rate:.1f}%)\n"

    return header + table_header + rows + legend + summary

def get_status_code(status):
    status_codes = {
        'present': 'P',
        'absent': 'A',
        'leave': 'L',
        'duty-other': 'D',
        'holiday': 'H',
        'weekend': 'W',
        'no_record': '-'
    }
    return status_codes.get(status, '-')

@app.route('/generate_attendance_pdf_report', methods=['GET'])
def generate_attendance_pdf_report():
    try:
        # Get parameters
        month = request.args.get('month', datetime.now().month, type=int)
        year = request.args.get('year', datetime.now().year, type=int)
        department = request.args.get('department', 'all')

        # Create PDF buffer
        buffer = BytesIO()
        doc = SimpleDocTemplate(buffer, pagesize=A4)
        styles = getSampleStyleSheet()
        story = []

        # Custom styles
        title_style = ParagraphStyle(
            'CustomTitle',
            parent=styles['Heading1'],
            fontSize=24,
            spaceAfter=30,
            alignment=TA_CENTER,
            textColor=colors.HexColor('#001D39')
        )

        subtitle_style = ParagraphStyle(
            'CustomSubtitle',
            parent=styles['Heading2'],
            fontSize=16,
            spaceAfter=20,
            alignment=TA_CENTER,
            textColor=colors.HexColor('#0A4174')
        )

        header_style = ParagraphStyle(
            'CustomHeader',
            parent=styles['Heading3'],
            fontSize=14,
            spaceAfter=10,
            textColor=colors.HexColor('#001D39')
        )

        normal_style = styles['Normal']
        normal_style.fontSize = 10

        # Company Header with Logo
        try:
            logo_path = os.path.join(app.static_folder, 'images', 'LOGO.jpg')
            if os.path.exists(logo_path):
                logo = Image(logo_path, width=1*inch, height=1*inch)
                story.append(logo)
                story.append(Spacer(1, 12))
        except:
            pass

        # Title
        title = Paragraph("GENERAL SERVICES UNIT", title_style)
        subtitle = Paragraph("Comprehensive Attendance Report", subtitle_style)
        period = Paragraph(f"{calendar.month_name[month]} {year}", subtitle_style)

        story.extend([title, subtitle, period, Spacer(1, 20)])

        # Get attendance data
        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        # Build query based on department filter
        query = """
            SELECT e.id, e.name, e.position, e.department,
                   a.attendance_date, a.status
            FROM employees e
            LEFT JOIN attendance a ON e.id = a.employee_id
                AND YEAR(a.attendance_date) = %s
                AND MONTH(a.attendance_date) = %s
            WHERE e.status = 'active'
        """
        params = [year, month]

        if department != 'all':
            query += " AND e.department = %s"
            params.append(department)

        query += " ORDER BY e.name, a.attendance_date"

        cursor.execute(query, params)
        records = cursor.fetchall()

        # Process data
        employee_data = {}
        for record in records:
            emp_id = record['id']
            if emp_id not in employee_data:
                employee_data[emp_id] = {
                    'name': record['name'],
                    'position': record['position'],
                    'department': record['department'],
                    'attendance': {}
                }

            if record['attendance_date']:
                date_str = record['attendance_date'].strftime('%Y-%m-%d')
                employee_data[emp_id]['attendance'][date_str] = record['status'] or 'no_record'

        # Summary Statistics
        total_employees = len(employee_data)
        total_days = calendar.monthrange(year, month)[1]

        summary_data = []
        present_total = 0
        absent_total = 0
        leave_total = 0

        for emp_id, data in employee_data.items():
            present_count = sum(1 for status in data['attendance'].values() if status == 'present')
            absent_count = sum(1 for status in data['attendance'].values() if status == 'absent')
            leave_count = sum(1 for status in data['attendance'].values() if status in ['leave', 'duty-other', 'holiday'])

            present_total += present_count
            absent_total += absent_count
            leave_total += leave_count

            attendance_rate = (present_count / total_days * 100) if total_days > 0 else 0

            summary_data.append([
                data['name'],
                data['department'],
                present_count,
                absent_count,
                leave_count,
                f"{attendance_rate:.1f}%"
            ])

        # Overall Statistics Table
        story.append(Paragraph("Overall Statistics", header_style))
        story.append(Spacer(1, 12))

        stats_data = [
            ['Total Employees', str(total_employees)],
            ['Total Working Days', str(total_days)],
            ['Total Present Days', str(present_total)],
            ['Total Absent Days', str(absent_total)],
            ['Total Leave Days', str(leave_total)],
            ['Overall Attendance Rate', f"{(present_total / (total_employees * total_days) * 100):.1f}%" if total_employees * total_days > 0 else "0%"]
        ]

        stats_table = Table(stats_data, colWidths=[2*inch, 1.5*inch])
        stats_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#001D39')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 10),
            ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#dee2e6')),
            ('BACKGROUND', (0, 1), (-1, -1), colors.HexColor('#f8f9fa')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.HexColor('#f8f9fa'), colors.white]),
        ]))
        story.append(stats_table)
        story.append(Spacer(1, 20))

        # Employee Summary Table
        story.append(Paragraph("Employee Attendance Summary", header_style))
        story.append(Spacer(1, 12))

        summary_headers = ['Employee Name', 'Department', 'Present', 'Absent', 'Leave', 'Attendance Rate']
        summary_table_data = [summary_headers] + summary_data

        summary_table = Table(summary_table_data, colWidths=[1.5*inch, 1.2*inch, 0.8*inch, 0.8*inch, 0.8*inch, 1*inch])
        summary_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#001D39')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 8),
            ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#dee2e6')),
            ('BACKGROUND', (0, 1), (-1, -1), colors.white),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.HexColor('#f8f9fa'), colors.white]),
        ]))
        story.append(summary_table)
        story.append(PageBreak())

        # Calendar View for Each Employee
        for emp_id, data in employee_data.items():
            story.append(Paragraph(f"Attendance Calendar - {data['name']}", header_style))
            story.append(Paragraph(f"Position: {data['position']} | Department: {data['department']}", normal_style))
            story.append(Spacer(1, 12))

            # Create calendar grid
            calendar_data = []
            calendar_data.append(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])

            # Get first day of month and weekday
            first_day = date(year, month, 1)
            start_weekday = first_day.weekday()  # 0=Monday, 6=Sunday

            # Create calendar rows
            current_date = first_day
            week = [''] * start_weekday

            while current_date.month == month:
                date_str = current_date.strftime('%Y-%m-%d')
                status = data['attendance'].get(date_str, 'no_record')

                # Color coding with better visual indicators
                if status == 'present':
                    cell_color = colors.HexColor('#28a745')  # Green
                    text_color = colors.white
                    symbol = '✓'
                elif status == 'absent':
                    cell_color = colors.HexColor('#dc3545')  # Red
                    text_color = colors.white
                    symbol = '✗'
                elif status in ['leave', 'duty-other', 'holiday']:
                    cell_color = colors.HexColor('#ffc107')  # Yellow/Orange
                    text_color = colors.black
                    symbol = '○'
                else:
                    cell_color = colors.HexColor('#6c757d')  # Grey
                    text_color = colors.white
                    symbol = '-'

                day_cell = Paragraph(f'<para color="{text_color}" fontsize="8"><b>{symbol}</b></para>', normal_style)
                week.append(day_cell)

                if len(week) == 7:
                    calendar_data.append(week)
                    week = []

                current_date = current_date.replace(day=current_date.day + 1)

            if week:
                while len(week) < 7:
                    week.append('')
                calendar_data.append(week)

            # Create calendar table
            calendar_table = Table(calendar_data, colWidths=[0.5*inch] * 7)
            calendar_table.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#001D39')),
                ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
                ('FONTSIZE', (0, 0), (-1, -1), 9),
                ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#dee2e6')),
                ('BACKGROUND', (0, 1), (-1, -1), colors.white),
            ]))

            # Apply color coding to cells
            row_idx = 1
            for week_data in calendar_data[1:]:
                for col_idx, cell in enumerate(week_data):
                    if cell and hasattr(cell, 'getPlainText') and cell.getPlainText().strip():
                        date_num = int(cell.getPlainText().strip())
                        current_date = date(year, month, date_num)
                        date_str = current_date.strftime('%Y-%m-%d')
                        status = data['attendance'].get(date_str, 'no_record')

                        if status == 'present':
                            bg_color = colors.green
                        elif status == 'absent':
                            bg_color = colors.red
                        elif status in ['leave', 'duty-other', 'holiday']:
                            bg_color = colors.orange
                        else:
                            bg_color = colors.lightgrey

                        calendar_table.setStyle(TableStyle([
                            ('BACKGROUND', (col_idx, row_idx), (col_idx, row_idx), bg_color),
                        ]))
                row_idx += 1

            story.append(calendar_table)
            story.append(Spacer(1, 20))

            # Legend with symbols
            legend_data = [
                ['✓ Present', 'Green'],
                ['✗ Absent', 'Red'],
                ['○ Leave/Holiday', 'Yellow'],
                ['- No Record', 'Grey']
            ]

            legend_table = Table(legend_data, colWidths=[1*inch, 1*inch])
            legend_table.setStyle(TableStyle([
                ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
                ('FONTSIZE', (0, 0), (-1, -1), 9),
                ('GRID', (0, 0), (-1, -1), 1, colors.black),
            ]))
            story.append(Paragraph("Legend:", normal_style))
            story.append(legend_table)
            story.append(PageBreak())

        cursor.close()
        connection.close()

        # Build PDF
        doc.build(story)
        buffer.seek(0)

        return send_file(
            buffer,
            as_attachment=True,
            download_name=f'attendance_report_{month}_{year}.pdf',
            mimetype='application/pdf'
        )

    except Exception as e:
        print(f"Error generating attendance report: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/generate_html_attendance_report', methods=['GET'])
def generate_html_attendance_report():
    try:
        # Get parameters
        month = request.args.get('month', datetime.now().month, type=int)
        year = request.args.get('year', datetime.now().year, type=int)
        department = request.args.get('department', 'all')

        # Get attendance data
        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        # Build query
        query = """
            SELECT e.id, e.name, e.position, e.department,
                   a.attendance_date, a.status
            FROM employees e
            LEFT JOIN attendance a ON e.id = a.employee_id
                AND YEAR(a.attendance_date) = %s
                AND MONTH(a.attendance_date) = %s
            WHERE e.status = 'active'
        """
        params = [year, month]

        if department != 'all':
            query += " AND e.department = %s"
            params.append(department)

        query += " ORDER BY e.department, e.name, a.attendance_date"

        cursor.execute(query, params)
        records = cursor.fetchall()

        # Process data
        employee_data = {}
        for record in records:
            emp_id = record['id']
            if emp_id not in employee_data:
                employee_data[emp_id] = {
                    'name': record['name'],
                    'position': record['position'],
                    'department': record['department'],
                    'attendance': {}
                }

            if record['attendance_date']:
                date_str = record['attendance_date'].strftime('%Y-%m-%d')
                employee_data[emp_id]['attendance'][date_str] = record['status'] or 'no_record'

        # Generate HTML report
        html_content = generate_html_report(employee_data, year, month)

        cursor.close()
        connection.close()

        # Return HTML content
        return Response(
            html_content,
            mimetype='text/html',
            headers={'Content-Disposition': f'attachment; filename=attendance_report_{year}_{month}.html'}
        )

    except Exception as e:
        print(f"Error generating HTML report: {e}")
        return jsonify({"error": str(e)}), 500

def generate_html_report(employee_data, year, month):
    """Generate HTML report with CSS styling"""
    month_name = calendar.month_name[month]
    days_in_month = calendar.monthrange(year, month)[1]

    # Calculate statistics
    total_employees = len(employee_data)
    total_days = days_in_month

    # Generate attendance table for each employee
    attendance_tables = []
    for emp_id, data in employee_data.items():
        # Create daily attendance cells
        daily_cells = []
        present_count = 0

        for day in range(1, days_in_month + 1):
            date_obj = date(year, month, day)
            date_str = date_obj.strftime('%Y-%m-%d')
            status = data['attendance'].get(date_str, 'no_record')

            # Status styling
            status_class = status.replace('-', '_')
            if status == 'no_record':
                status_text = '-'
                status_class = 'no_record'
            else:
                status_text = status[0].upper()  # P, A, L, D, H
                if status == 'present':
                    present_count += 1

            # Weekend styling
            is_weekend = date_obj.weekday() >= 5
            cell_class = f'day-cell {status_class}'
            if is_weekend:
                cell_class += ' weekend'

            daily_cells.append(f'''
                <div class="{cell_class}" title="Day {day}: {status}">
                    <span class="day-number">{day}</span>
                    <span class="day-status">{status_text}</span>
                </div>
            ''')

        # Employee row
        attendance_rate = (present_count / total_days * 100) if total_days > 0 else 0
        attendance_tables.append(f'''
            <div class="employee-row">
                <div class="employee-info">
                    <div class="employee-name">{data['name']}</div>
                    <div class="employee-details">
                        <span class="employee-dept">{data['department']}</span> |
                        <span class="employee-position">{data['position']}</span>
                    </div>
                </div>
                <div class="attendance-cells">
                    {''.join(daily_cells)}
                </div>
                <div class="attendance-summary">
                    <div class="summary-item">
                        <span class="summary-label">Present:</span>
                        <span class="summary-value">{present_count}</span>
                    </div>
                    <div class="summary-item">
                        <span class="summary-label">Rate:</span>
                        <span class="summary-value">{attendance_rate:.1f}%</span>
                    </div>
                </div>
            </div>
        ''')

    # Create HTML with CSS
    html_template = f'''
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Attendance Report - {month_name} {year}</title>
        <style>
            /* CSS Styles for the Report */
            * {{
                margin: 0;
                padding: 0;
                box-sizing: border-box;
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            }}

            body {{
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                min-height: 100vh;
                padding: 20px;
            }}

            .report-container {{
                max-width: 1200px;
                margin: 0 auto;
                background: white;
                border-radius: 20px;
                box-shadow: 0 20px 60px rgba(0,0,0,0.3);
                overflow: hidden;
            }}

            .report-header {{
                background: linear-gradient(90deg, #001D39, #0A4174);
                color: white;
                padding: 30px;
                text-align: center;
            }}

            .company-logo {{
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 15px;
                margin-bottom: 20px;
            }}

            .logo-icon {{
                font-size: 40px;
                color: #4CAF50;
            }}

            .report-title {{
                font-size: 28px;
                font-weight: 700;
                margin-bottom: 10px;
                text-shadow: 0 2px 4px rgba(0,0,0,0.3);
            }}

            .report-subtitle {{
                font-size: 18px;
                opacity: 0.9;
                margin-bottom: 5px;
            }}

            .report-meta {{
                display: flex;
                justify-content: space-between;
                background: #f8f9fa;
                padding: 15px 30px;
                border-bottom: 2px solid #e9ecef;
                font-size: 14px;
                color: #495057;
            }}

            .meta-item {{
                display: flex;
                align-items: center;
                gap: 8px;
            }}

            .meta-icon {{
                color: #49769F;
                font-size: 16px;
            }}

            .legend {{
                display: flex;
                justify-content: center;
                gap: 20px;
                padding: 20px;
                background: #f8f9fa;
                border-bottom: 1px solid #dee2e6;
                flex-wrap: wrap;
            }}

            .legend-item {{
                display: flex;
                align-items: center;
                gap: 8px;
                font-size: 14px;
                font-weight: 500;
            }}

            .legend-color {{
                width: 20px;
                height: 20px;
                border-radius: 4px;
                border: 1px solid #ddd;
            }}

            .legend-present {{ background-color: #4CAF50; }}
            .legend-absent {{ background-color: #f44336; }}
            .legend-leave {{ background-color: #FF9800; }}
            .legend-duty_other {{ background-color: #2196F3; }}
            .legend-holiday {{ background-color: #FFEB3B; }}
            .legend-no_record {{ background-color: #9E9E9E; }}
            .legend-weekend {{ background-color: #E0E0E0; }}

            .calendar-header {{
                display: grid;
                grid-template-columns: 250px repeat({days_in_month}, 1fr) 150px;
                background: #49769F;
                color: white;
                font-weight: 600;
                font-size: 12px;
                text-align: center;
                position: sticky;
                top: 0;
                z-index: 100;
            }}

            .header-cell {{
                padding: 12px 5px;
                border-right: 1px solid rgba(255,255,255,0.1);
            }}

            .day-header {{
                padding: 12px 5px;
                border-right: 1px solid rgba(255,255,255,0.1);
                font-size: 11px;
            }}

            .summary-header {{
                padding: 12px 5px;
            }}

            .employee-container {{
                max-height: 600px;
                overflow-y: auto;
                border-bottom: 2px solid #e9ecef;
            }}

            .employee-row {{
                display: grid;
                grid-template-columns: 250px repeat({days_in_month}, 1fr) 150px;
                border-bottom: 1px solid #e9ecef;
                transition: background-color 0.2s;
            }}

            .employee-row:hover {{
                background-color: #f8f9fa;
            }}

            .employee-info {{
                padding: 15px;
                border-right: 1px solid #e9ecef;
                background: #f8f9fa;
                display: flex;
                flex-direction: column;
                justify-content: center;
            }}

            .employee-name {{
                font-weight: 600;
                color: #001D39;
                margin-bottom: 5px;
                font-size: 14px;
            }}

            .employee-details {{
                font-size: 12px;
                color: #666;
            }}

            .attendance-cells {{
                display: grid;
                grid-template-columns: repeat({days_in_month}, 1fr);
            }}

            .day-cell {{
                padding: 10px 5px;
                border-right: 1px solid #e9ecef;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                text-align: center;
                font-size: 12px;
                min-height: 50px;
                transition: all 0.2s;
                cursor: default;
            }}

            .day-cell:hover {{
                transform: scale(1.1);
                z-index: 10;
                box-shadow: 0 2px 8px rgba(0,0,0,0.2);
            }}

            .day-number {{
                font-weight: 600;
                margin-bottom: 3px;
                font-size: 11px;
            }}

            .day-status {{
                font-weight: 700;
                font-size: 14px;
            }}

            /* Status Colors */
            .present {{ background-color: #E8F5E9; color: #2E7D32; }}
            .absent {{ background-color: #FFEBEE; color: #C62828; }}
            .leave {{ background-color: #FFF3E0; color: #EF6C00; }}
            .duty_other {{ background-color: #E3F2FD; color: #1565C0; }}
            .holiday {{ background-color: #FFFDE7; color: #F57F17; }}
            .no_record {{ background-color: #F5F5F5; color: #757575; }}
            .weekend {{ background-color: #FAFAFA; }}

            .attendance-summary {{
                padding: 15px;
                border-left: 1px solid #e9ecef;
                display: flex;
                flex-direction: column;
                justify-content: center;
                gap: 8px;
                background: #f8f9fa;
            }}

            .summary-item {{
                display: flex;
                justify-content: space-between;
                align-items: center;
                font-size: 12px;
            }}

            .summary-label {{
                color: #666;
                font-weight: 500;
            }}

            .summary-value {{
                color: #001D39;
                font-weight: 600;
                font-size: 14px;
            }}

            .report-footer {{
                padding: 20px 30px;
                background: #f8f9fa;
                border-top: 1px solid #dee2e6;
                text-align: center;
                color: #666;
                font-size: 14px;
            }}

            .footer-stats {{
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                gap: 20px;
                margin-bottom: 20px;
            }}

            .stat-box {{
                background: white;
                padding: 15px;
                border-radius: 10px;
                box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            }}

            .stat-value {{
                font-size: 24px;
                font-weight: 700;
                color: #001D39;
                margin-bottom: 5px;
            }}

            .stat-label {{
                font-size: 12px;
                color: #666;
                text-transform: uppercase;
                letter-spacing: 1px;
            }}

            .print-button {{
                background: linear-gradient(135deg, #4CAF50, #45a049);
                color: white;
                border: none;
                padding: 12px 30px;
                border-radius: 25px;
                font-size: 16px;
                font-weight: 600;
                cursor: pointer;
                transition: all 0.3s;
                margin-top: 20px;
            }}

            .print-button:hover {{
                transform: translateY(-2px);
                box-shadow: 0 5px 15px rgba(76, 175, 80, 0.4);
            }}

            /* Responsive Design */
            @media print {{
                body {{
                    background: white !important;
                    padding: 0 !important;
                }}

                .report-container {{
                    box-shadow: none !important;
                    border-radius: 0 !important;
                }}

                .print-button {{
                    display: none !important;
                }}

                .employee-container {{
                    max-height: none !important;
                    overflow: visible !important;
                }}
            }}

            @media (max-width: 1200px) {{
                .calendar-header,
                .employee-row {{
                    grid-template-columns: 200px repeat({days_in_month}, 1fr) 120px;
                }}

                .employee-info {{
                    padding: 10px;
                }}
            }}

            @media (max-width: 768px) {{
                .calendar-header {{
                    display: none;
                }}

                .employee-row {{
                    display: block;
                    margin-bottom: 20px;
                    border: 1px solid #dee2e6;
                    border-radius: 10px;
                    overflow: hidden;
                }}

                .employee-info {{
                    background: #49769F;
                    color: white;
                    text-align: center;
                }}

                .employee-name {{
                    color: white;
                    font-size: 16px;
                }}

                .employee-details {{
                    color: rgba(255,255,255,0.9);
                }}

                .attendance-cells {{
                    display: grid;
                    grid-template-columns: repeat(7, 1fr);
                    gap: 5px;
                    padding: 15px;
                }}

                .day-cell {{
                    border: 1px solid #e9ecef;
                    border-radius: 5px;
                    padding: 8px 3px;
                    min-height: 40px;
                }}

                .attendance-summary {{
                    background: #f8f9fa;
                    padding: 15px;
                    text-align: center;
                }}

                .summary-item {{
                    justify-content: center;
                    gap: 10px;
                }}
            }}
        </style>
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
    </head>
    <body>
        <div class="report-container">
            <!-- Header -->
            <div class="report-header">
                <div class="company-logo">
                    <i class="fas fa-building logo-icon"></i>
                    <div>
                        <h1 class="report-title">GENERAL SERVICES UNIT</h1>
                        <p class="report-subtitle">Comprehensive Attendance Report</p>
                        <p class="report-subtitle">{month_name} {year}</p>
                    </div>
                </div>
            </div>

            <!-- Meta Information -->
            <div class="report-meta">
                <div class="meta-item">
                    <i class="fas fa-calendar-alt meta-icon"></i>
                    <span>Report Period: {month_name} 1-{days_in_month}, {year}</span>
                </div>
                <div class="meta-item">
                    <i class="fas fa-users meta-icon"></i>
                    <span>Total Employees: {total_employees}</span>
                </div>
                <div class="meta-item">
                    <i class="fas fa-file-alt meta-icon"></i>
                    <span>Generated: {datetime.now().strftime("%Y-%m-%d %H:%M")}</span>
                </div>
            </div>

            <!-- Legend -->
            <div class="legend">
                <div class="legend-item">
                    <div class="legend-color legend-present"></div>
                    <span>Present (P)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color legend-absent"></div>
                    <span>Absent (A)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color legend-leave"></div>
                    <span>Leave (L)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color legend-duty_other"></div>
                    <span>Duty Other (D)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color legend-holiday"></div>
                    <span>Holiday (H)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color legend-no_record"></div>
                    <span>No Record (-)</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color legend-weekend"></div>
                    <span>Weekend</span>
                </div>
            </div>

            <!-- Calendar Header -->
            <div class="calendar-header">
                <div class="header-cell">Employee Information</div>
                {"".join([f'<div class="day-header">{day}</div>' for day in range(1, days_in_month + 1)])}
                <div class="summary-header">Summary</div>
            </div>

            <!-- Employee Attendance Data -->
            <div class="employee-container">
                {"".join(attendance_tables)}
            </div>

            <!-- Footer with Statistics -->
            <div class="report-footer">
                <div class="footer-stats">
                    <div class="stat-box">
                        <div class="stat-value">{total_employees}</div>
                        <div class="stat-label">Total Employees</div>
                    </div>
                    <div class="stat-box">
                        <div class="stat-value">{days_in_month}</div>
                        <div class="stat-label">Days in Month</div>
                    </div>
                    <div class="stat-box">
                        <div class="stat-value">{datetime.now().strftime("%Y-%m-%d")}</div>
                        <div class="stat-label">Report Date</div>
                    </div>
                </div>

                <p>This report was automatically generated by the GSU Attendance Monitoring System.</p>
                <button class="print-button" onclick="window.print()">
                    <i class="fas fa-print"></i> Print Report
                </button>
            </div>
        </div>

        <script>
            // Add tooltip functionality
            document.addEventListener('DOMContentLoaded', function() {{
                const dayCells = document.querySelectorAll('.day-cell');
                dayCells.forEach(cell => {{
                    const title = cell.getAttribute('title');
                    if (title) {{
                        cell.addEventListener('mouseenter', function(e) {{
                            const tooltip = document.createElement('div');
                            tooltip.className = 'tooltip';
                            tooltip.textContent = title;
                            tooltip.style.cssText = `
                                position: absolute;
                                background: rgba(0,0,0,0.8);
                                color: white;
                                padding: 5px 10px;
                                border-radius: 4px;
                                font-size: 12px;
                                z-index: 1000;
                                pointer-events: none;
                                white-space: nowrap;
                            `;
                            document.body.appendChild(tooltip);

                            const rect = cell.getBoundingClientRect();
                            tooltip.style.left = (rect.left + rect.width/2 - tooltip.offsetWidth/2) + 'px';
                            tooltip.style.top = (rect.top - tooltip.offsetHeight - 5) + 'px';
                        }});

                        cell.addEventListener('mouseleave', function() {{
                            const tooltip = document.querySelector('.tooltip');
                            if (tooltip) {{
                                tooltip.remove();
                            }}
                        }});
                    }}
                }});
            }});
        </script>
    </body>
    </html>
    '''

    return html_template

# -------------------- INVENTORY MANAGEMENT --------------------

@app.route('/api/inventory', methods=['GET'])
def get_inventory():
    try:
        # Get filter parameters
        category = request.args.get('category', 'all')
        search = request.args.get('search', '').strip()

        print(f"DEBUG: Fetching inventory with category={category}, search={search}")

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        # First check if tables exist
        cursor.execute("SHOW TABLES LIKE 'items'")
        if not cursor.fetchone():
            print("DEBUG: items table does not exist")
            cursor.close()
            connection.close()
            return jsonify({"items": []})

        cursor.execute("SHOW TABLES LIKE 'categories'")
        if not cursor.fetchone():
            print("DEBUG: categories table does not exist")
            cursor.close()
            connection.close()
            return jsonify({"items": []})

        query = """
            SELECT i.*, c.category_name, c.category_color
            FROM items i
            JOIN categories c ON i.category_id = c.category_id
            WHERE i.archived_at IS NULL
        """
        params = []

        if category and category != 'all':
            query += " AND c.category_name = %s"
            params.append(category)

        if search:
            query += " AND (i.item_name LIKE %s OR c.category_name LIKE %s OR i.description LIKE %s)"
            search_param = f"%{search}%"
            params.extend([search_param, search_param, search_param])

        query += " ORDER BY i.item_name"

        print(f"DEBUG: Executing query: {query}")
        print(f"DEBUG: With params: {params}")

        cursor.execute(query, params)
        items = cursor.fetchall()

        print(f"DEBUG: Found {len(items)} items")

        # Transform the data to match the expected format
        transformed_items = []
        for item in items:
            transformed_items.append({
                'id': item['item_id'],
                'name': item['item_name'],
                'category': item['category_name'],
                'currentStock': item['current_stock'],
                'stockAlert': item['stock_alert'],
                'unit': item['unit'],
                'image': item['image_path'] or 'https://via.placeholder.com/300x200?text=No+Image',
                'description': item['description'] or '',
                'isBorrowable': item['is_borrowable'],
                'categoryColor': item['category_color']
            })

        cursor.close()
        connection.close()

        return jsonify({"items": transformed_items})

    except Exception as e:
        print(f"Error fetching inventory: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e), "items": []}), 500

@app.route('/api/inventory', methods=['POST'])
def add_inventory_item():
    try:
        name = request.form.get('item_name', '').strip()
        category_name = request.form.get('category_name', '')
        current_stock = int(request.form.get('current_stock', 0))
        stock_alert = int(request.form.get('stock_alert', 0))
        unit = request.form.get('unit', 'pcs').strip()
        description = request.form.get('description', '').strip()
        is_borrowable = request.form.get('is_borrowable', 'true').lower() == 'true'

        # Handle image upload
        image_path = None
        if 'image' in request.files:
            image_file = request.files['image']
            if image_file and image_file.filename:
                filename = secure_filename(image_file.filename)
                image_file.save(os.path.join(app.config["UPLOAD_FOLDER"], filename))
                image_path = f"/static/uploads/{filename}"

        if not name or not category_name:
            return jsonify({"error": "Name and category are required"}), 400

        connection = get_connection()
        cursor = connection.cursor()

        # Get category_id
        cursor.execute("SELECT category_id FROM categories WHERE category_name = %s", (category_name,))
        category_result = cursor.fetchone()
        if not category_result:
            cursor.close()
            connection.close()
            return jsonify({"error": "Invalid category"}), 400

        category_id = category_result[0]

        cursor.execute("""
            INSERT INTO items (item_name, category_id, current_stock, stock_alert, unit, image_path, description, is_borrowable)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        """, (name, category_id, current_stock, stock_alert, unit, image_path, description, is_borrowable))

        item_id = cursor.lastrowid
        connection.commit()

        cursor.close()
        connection.close()

        return jsonify({
            "message": "Item added successfully",
            "item_id": item_id
        })

    except Exception as e:
        print(f"Error adding inventory item: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/inventory/<int:item_id>', methods=['PUT'])
def update_inventory_item(item_id):
    try:
        # Get provided fields
        name = request.form.get('item_name')
        category_name = request.form.get('category_name')
        stock_alert = request.form.get('stock_alert')
        unit = request.form.get('unit')

        # Handle image upload (optional - only update if new image provided)
        image_path = None
        if 'image' in request.files:
            image_file = request.files['image']
            if image_file and image_file.filename:
                filename = secure_filename(image_file.filename)
                image_file.save(os.path.join(app.config["UPLOAD_FOLDER"], filename))
                image_path = f"/static/uploads/{filename}"

        if not name or not category_name:
            return jsonify({"error": "Name and category are required"}), 400

        connection = get_connection()
        cursor = connection.cursor()

        # Get category_id
        cursor.execute("SELECT category_id FROM categories WHERE category_name = %s", (category_name,))
        category_result = cursor.fetchone()
        if not category_result:
            cursor.close()
            connection.close()
            return jsonify({"error": "Invalid category"}), 400

        category_id = category_result[0]

        # Build dynamic update query based on provided fields
        update_fields = []
        update_values = []

        update_fields.append("item_name = %s")
        update_values.append(name.strip())

        update_fields.append("category_id = %s")
        update_values.append(category_id)

        if stock_alert is not None:
            update_fields.append("stock_alert = %s")
            update_values.append(int(stock_alert))

        if unit is not None:
            update_fields.append("unit = %s")
            update_values.append(unit.strip() or 'pcs')

        if image_path:
            update_fields.append("image_path = %s")
            update_values.append(image_path)

        update_values.append(item_id)

        query = f"""
            UPDATE items
            SET {', '.join(update_fields)}
            WHERE item_id = %s
        """

        cursor.execute(query, update_values)

        connection.commit()

        cursor.close()
        connection.close()

        return jsonify({"message": "Item updated successfully"})

    except Exception as e:
        print(f"Error updating inventory item: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/inventory/<int:item_id>', methods=['DELETE'])
def delete_inventory_item(item_id):
    try:
        connection = get_connection()
        cursor = connection.cursor()

        cursor.execute("DELETE FROM items WHERE item_id = %s", (item_id,))

        connection.commit()

        cursor.close()
        connection.close()

        return jsonify({"message": "Item deleted successfully"})

    except Exception as e:
        print(f"Error deleting inventory item: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/inventory/<int:item_id>/stock-in', methods=['POST'])
def stock_in_inventory_item(item_id):
    try:
        data = request.get_json()
        quantity = int(data.get('quantity', 0))
        reason = data.get('reason', 'Stock adjustment')

        if quantity <= 0:
            return jsonify({"error": "Quantity must be greater than 0"}), 400

        connection = get_connection()
        cursor = connection.cursor()

        # Get current stock before update
        cursor.execute("SELECT current_stock FROM items WHERE item_id = %s", (item_id,))
        result = cursor.fetchone()

        if not result:
            cursor.close()
            connection.close()
            return jsonify({"error": "Item not found"}), 404

        previous_stock = result[0]

        # Update stock by adding quantity
        cursor.execute("""
            UPDATE items
            SET current_stock = current_stock + %s
            WHERE item_id = %s
        """, (quantity, item_id))

        # Log the change
        cursor.execute("""
            INSERT INTO inventory_logs (item_id, previous_stock, new_stock, change_type, reason)
            VALUES (%s, %s, %s, 'IN', %s)
        """, (item_id, previous_stock, previous_stock + quantity, reason))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"message": f"Added {quantity} items to stock"})

    except Exception as e:
        print(f"Error updating stock in: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/inventory/<int:item_id>/stock-out', methods=['POST'])
def stock_out_inventory_item(item_id):
    try:
        data = request.get_json()
        quantity = int(data.get('quantity', 0))
        reason = data.get('reason', 'Stock adjustment')

        if quantity <= 0:
            return jsonify({"error": "Quantity must be greater than 0"}), 400

        connection = get_connection()
        cursor = connection.cursor()

        # First check current stock
        cursor.execute("SELECT current_stock FROM items WHERE item_id = %s", (item_id,))
        result = cursor.fetchone()

        if not result:
            cursor.close()
            connection.close()
            return jsonify({"error": "Item not found"}), 404

        current_stock = result[0]
        if quantity > current_stock:
            cursor.close()
            connection.close()
            return jsonify({"error": f"Insufficient stock. Only {current_stock} items available"}), 400

        previous_stock = current_stock

        # Update stock by subtracting quantity
        cursor.execute("""
            UPDATE items
            SET current_stock = current_stock - %s
            WHERE item_id = %s
        """, (quantity, item_id))

        # Log the change
        cursor.execute("""
            INSERT INTO inventory_logs (item_id, previous_stock, new_stock, change_type, reason)
            VALUES (%s, %s, %s, 'OUT', %s)
        """, (item_id, previous_stock, previous_stock - quantity, reason))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"message": f"Removed {quantity} items from stock"})

    except Exception as e:
        print(f"Error updating stock out: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/inventory/alerts', methods=['GET'])
def get_inventory_alerts():
    try:
        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        # Get items that need attention (low stock or out of stock)
        cursor.execute("""
            SELECT i.item_id as id, i.item_name as name, c.category_name as category,
                   i.current_stock, i.stock_alert, i.unit
            FROM items i
            JOIN categories c ON i.category_id = c.category_id
            WHERE i.current_stock <= i.stock_alert
            ORDER BY i.current_stock ASC, i.item_name
        """)

        alerts = cursor.fetchall()
        cursor.close()
        connection.close()

        return jsonify({"alerts": alerts})

    except Exception as e:
        print(f"Error fetching inventory alerts: {e}")
        return jsonify({"error": str(e)}), 500

# -------------------- BORROWING MANAGEMENT --------------------

@app.route('/api/borrowing/available-items', methods=['GET'])
def get_available_borrowable_items():
    try:
        # Get filter parameters
        category = request.args.get('category', 'all')
        search = request.args.get('search', '').strip()

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT
                i.item_id,
                i.item_name,
                c.category_name,
                c.category_color,
                i.current_stock as available_quantity,
                i.stock_alert,
                i.unit,
                i.image_path,
                i.description
            FROM items i
            JOIN categories c ON i.category_id = c.category_id
            WHERE i.is_borrowable = TRUE AND i.current_stock > 0 AND i.archived_at IS NULL
        """
        params = []

        if category and category != 'all':
            query += " AND c.category_name = %s"
            params.append(category)

        if search:
            query += " AND (i.item_name LIKE %s OR i.description LIKE %s OR i.item_id LIKE %s)"
            search_param = f"%{search}%"
            params.extend([search_param, search_param, search_param])

        query += " ORDER BY i.item_name"

        cursor.execute(query, params)
        items = cursor.fetchall()

        # Transform the data
        transformed_items = []
        for item in items:
            transformed_items.append({
                'id': item['item_id'],
                'name': item['item_name'],
                'category': item['category_name'],
                'availableQuantity': item['available_quantity'],
                'stockAlert': item['stock_alert'],
                'unit': item['unit'],
                'image': item['image_path'] or 'https://via.placeholder.com/300x200?text=No+Image',
                'description': item['description'] or '',
                'categoryColor': item['category_color']
            })

        cursor.close()
        connection.close()

        return jsonify({"items": transformed_items})

    except Exception as e:
        print(f"Error fetching available items: {e}")
        return jsonify({"error": str(e), "items": []}), 500

@app.route('/api/borrowing/borrowers', methods=['GET'])
def get_borrowers():
    try:
        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute("""
            SELECT borrower_id, employee_id, full_name, department, position
            FROM borrowers
            ORDER BY full_name
        """)

        borrowers = cursor.fetchall()
        cursor.close()
        connection.close()

        return jsonify({"borrowers": borrowers})

    except Exception as e:
        print(f"Error fetching borrowers: {e}")
        return jsonify({"error": str(e), "borrowers": []}), 500

@app.route('/api/borrowing/transactions', methods=['GET'])
def get_borrowing_transactions():
    try:
        status_filter = request.args.get('status', 'all')
        search_term = request.args.get('search', '').strip()

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        query = """
            SELECT
                bt.transaction_id,
                bt.borrower_name,
                bt.transaction_code,
                bt.borrow_date,
                bt.expected_return_date,
                bt.actual_return_date,
                bt.status,
                GROUP_CONCAT(
                    CONCAT(bi.quantity_borrowed, 'x ', i.item_name)
                    SEPARATOR ', '
                ) as items_text,
                JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'image', COALESCE(i.image_path, 'https://via.placeholder.com/100x100?text=No+Image'),
                        'name', i.item_name,
                        'quantity', bi.quantity_borrowed
                    )
                ) as item_images
            FROM borrowing_transactions bt
            LEFT JOIN borrowed_items bi ON bt.transaction_id = bi.transaction_id
            LEFT JOIN items i ON bi.item_id = i.item_id
        """

        params = []
        where_conditions = []

        if status_filter and status_filter != 'all':
            where_conditions.append("bt.status = %s")
            params.append(status_filter)

        if search_term:
            where_conditions.append("(bt.borrower_name LIKE %s OR bt.transaction_code LIKE %s)")
            search_param = f"%{search_term}%"
            params.extend([search_param, search_param])

        if where_conditions:
            query += " WHERE " + " AND ".join(where_conditions)

        query += " GROUP BY bt.transaction_id ORDER BY bt.created_at DESC"

        cursor.execute(query, params)
        transactions = cursor.fetchall()

        cursor.close()
        connection.close()

        return jsonify({"transactions": transactions})

    except Exception as e:
        print(f"Error fetching transactions: {e}")
        return jsonify({"error": str(e), "transactions": []}), 500

@app.route('/api/borrowing/submit', methods=['POST'])
def submit_borrow_request():
    try:
        data = request.get_json()
        borrower_name = data.get('borrower_name', '').strip()
        expected_return_date = data.get('expected_return_date', '')
        items = data.get('items', [])

        if not borrower_name or not expected_return_date or not items:
            return jsonify({"error": "Borrower name, expected return date, and items are required"}), 400

        # Generate transaction code
        import random
        import string
        transaction_code = 'BR' + ''.join(random.choices(string.digits, k=6))

        connection = get_connection()
        cursor = connection.cursor()

        # Insert borrowing transaction
        cursor.execute("""
            INSERT INTO borrowing_transactions (borrower_name, transaction_code, borrow_date, expected_return_date, status)
            VALUES (%s, %s, NOW(), %s, 'borrowed')
        """, (borrower_name, transaction_code, expected_return_date))

        transaction_id = cursor.lastrowid

        # Insert borrowed items
        for item in items:
            cursor.execute("""
                INSERT INTO borrowed_items (transaction_id, item_id, quantity_borrowed)
                VALUES (%s, %s, %s)
            """, (transaction_id, item['item_id'], item['quantity']))

            # Update item stock
            cursor.execute("""
                UPDATE items
                SET current_stock = current_stock - %s
                WHERE item_id = %s
            """, (item['quantity'], item['item_id']))

            # Log the change
            cursor.execute("""
                INSERT INTO inventory_logs (item_id, change_type, transaction_id, previous_stock, new_stock, reason)
                SELECT item_id, 'BORROW', %s, current_stock + %s, current_stock, 'Borrowed'
                FROM items WHERE item_id = %s
            """, (transaction_id, item['quantity'], item['item_id']))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({
            "message": "Borrow request submitted successfully",
            "transaction_code": transaction_code,
            "transaction_id": transaction_id
        })

    except Exception as e:
        print(f"Error submitting borrow request: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/borrowing/transactions/<int:transaction_id>/return', methods=['PUT'])
def mark_transaction_as_returned(transaction_id):
    try:
        connection = get_connection()
        cursor = connection.cursor()

        # Check if transaction exists and is borrowed
        cursor.execute("""
            SELECT status FROM borrowing_transactions
            WHERE transaction_id = %s
        """, (transaction_id,))
        result = cursor.fetchone()

        if not result:
            cursor.close()
            connection.close()
            return jsonify({"error": "Transaction not found"}), 404

        if result[0] != 'borrowed':
            cursor.close()
            connection.close()
            return jsonify({"error": "Transaction is not in borrowed status"}), 400

        # Update transaction status and return date
        cursor.execute("""
            UPDATE borrowing_transactions
            SET status = 'returned', actual_return_date = NOW()
            WHERE transaction_id = %s
        """, (transaction_id,))

        # Get all borrowed items for this transaction
        cursor.execute("""
            SELECT item_id, quantity_borrowed FROM borrowed_items
            WHERE transaction_id = %s
        """, (transaction_id,))
        borrowed_items = cursor.fetchall()

        # Update item stock and log returns
        for item_id, quantity in borrowed_items:
            # Update stock
            cursor.execute("""
                UPDATE items
                SET current_stock = current_stock + %s
                WHERE item_id = %s
            """, (quantity, item_id))

            # Log the return
            cursor.execute("""
                INSERT INTO inventory_logs (item_id, change_type, transaction_id, previous_stock, new_stock, reason)
                SELECT item_id, 'RETURN', %s, current_stock - %s, current_stock, 'Returned'
                FROM items WHERE item_id = %s
            """, (transaction_id, quantity, item_id))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"message": "Transaction marked as returned successfully"})

    except Exception as e:
        print(f"Error marking transaction as returned: {e}")
        return jsonify({"error": str(e)}), 500

@app.route('/api/borrowing/transactions/<int:transaction_id>', methods=['DELETE'])
def archive_transaction(transaction_id):
    try:
        connection = get_connection()
        cursor = connection.cursor()

        # Check if transaction exists and can be archived (returned or overdue)
        cursor.execute("""
            SELECT status FROM borrowing_transactions
            WHERE transaction_id = %s
        """, (transaction_id,))
        result = cursor.fetchone()

        if not result:
            cursor.close()
            connection.close()
            return jsonify({"error": "Transaction not found"}), 404

        if result[0] not in ['returned', 'overdue']:
            cursor.close()
            connection.close()
            return jsonify({"error": "Transaction can only be archived if returned or overdue"}), 400

        # Delete associated inventory logs first
        cursor.execute("""
            DELETE FROM inventory_logs
            WHERE transaction_id = %s
        """, (transaction_id,))

        # Delete the transaction (borrowed_items will be deleted due to CASCADE)
        cursor.execute("""
            DELETE FROM borrowing_transactions
            WHERE transaction_id = %s
        """, (transaction_id,))

        connection.commit()
        cursor.close()
        connection.close()

        return jsonify({"message": "Transaction archived successfully"})

    except Exception as e:
        print(f"Error archiving transaction: {e}")
        return jsonify({"error": str(e)}), 500

# -------------------- GRAPH DATA ENDPOINTS --------------------

@app.route('/api/graph/most-borrowed', methods=['GET'])
def get_most_borrowed_items():
    try:
        limit = request.args.get('limit', 10, type=int)
        period = request.args.get('period', 'all')
        sort = request.args.get('sort', 'desc').upper()
        if limit not in [10, 25, 50, 100]:
            limit = 10
        if sort not in ['ASC', 'DESC']:
            sort = 'DESC'

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        # Build date filter based on period
        date_filter = ""
        if period == 'week':
            date_filter = "AND bt.borrow_date >= DATE_SUB(CURDATE(), INTERVAL 1 WEEK)"
        elif period == 'month':
            date_filter = "AND bt.borrow_date >= DATE_SUB(CURDATE(), INTERVAL 1 MONTH)"
        elif period == 'year':
            date_filter = "AND bt.borrow_date >= DATE_SUB(CURDATE(), INTERVAL 1 YEAR)"

        query = f"""
            SELECT i.item_name, SUM(bi.quantity_borrowed) as total_borrowed
            FROM borrowed_items bi
            JOIN items i ON bi.item_id = i.item_id
            JOIN borrowing_transactions bt ON bi.transaction_id = bt.transaction_id
            WHERE 1=1 {date_filter}
            GROUP BY i.item_id, i.item_name
            ORDER BY total_borrowed {sort}
            LIMIT %s
        """

        cursor.execute(query, (limit,))

        items = cursor.fetchall()
        cursor.close()
        connection.close()

        return jsonify({"items": items})

    except Exception as e:
        print(f"Error fetching most borrowed items: {e}")
        return jsonify({"error": str(e), "items": []}), 500

@app.route('/api/graph/most-stock', methods=['GET'])
def get_most_stock_items():
    try:
        limit = request.args.get('limit', 10, type=int)
        sort = request.args.get('sort', 'desc').upper()
        if limit not in [10, 25, 50, 100]:
            limit = 10
        if sort not in ['ASC', 'DESC']:
            sort = 'DESC'

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute(f"""
            SELECT item_name, current_stock
            FROM items
            ORDER BY current_stock {sort}
            LIMIT %s
        """, (limit,))

        items = cursor.fetchall()
        cursor.close()
        connection.close()

        return jsonify({"items": items})

    except Exception as e:
        print(f"Error fetching most stock items: {e}")
        return jsonify({"error": str(e), "items": []}), 500

if __name__ == '__main__':
    init_database()
    app.run(debug=True, host='0.0.0.0', port=5000)
