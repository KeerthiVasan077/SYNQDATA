from __future__ import annotations

import sqlite3
from pathlib import Path

from app.config import DATA_DIR, TARGET_DB_PATH


def seed_business_db(db_path: Path | None = None, force: bool = False) -> Path:
    """Create and populate backend/data/business.db with realistic sample data."""
    target_path = db_path or TARGET_DB_PATH
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    target_path.parent.mkdir(parents=True, exist_ok=True)

    if target_path.exists() and not force:
        return target_path

    if target_path.exists() and force:
        target_path.unlink()

    conn = sqlite3.connect(str(target_path))
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.executescript(
            """
            CREATE TABLE products (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                unit_price REAL NOT NULL,
                stock_qty INTEGER NOT NULL
            );

            CREATE TABLE customers (
                id INTEGER PRIMARY KEY,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT NOT NULL,
                city TEXT NOT NULL,
                signup_date TEXT NOT NULL
            );

            CREATE TABLE orders (
                id INTEGER PRIMARY KEY,
                customer_id INTEGER NOT NULL REFERENCES customers(id),
                order_date TEXT NOT NULL,
                status TEXT NOT NULL,
                paid INTEGER NOT NULL,
                total_amount REAL NOT NULL
            );

            CREATE TABLE order_items (
                id INTEGER PRIMARY KEY,
                order_id INTEGER NOT NULL REFERENCES orders(id),
                product_id INTEGER NOT NULL REFERENCES products(id),
                quantity INTEGER NOT NULL,
                line_total REAL NOT NULL
            );

            CREATE TABLE departments (
                id INTEGER PRIMARY KEY,
                name TEXT NOT NULL,
                location TEXT NOT NULL
            );

            CREATE TABLE employees (
                id INTEGER PRIMARY KEY,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL,
                department_id INTEGER NOT NULL REFERENCES departments(id),
                title TEXT NOT NULL,
                salary REAL NOT NULL,
                hire_date TEXT NOT NULL
            );

            CREATE TABLE attendance (
                id INTEGER PRIMARY KEY,
                employee_id INTEGER NOT NULL REFERENCES employees(id),
                date TEXT NOT NULL,
                status TEXT NOT NULL
            );

            CREATE TABLE invoices (
                id INTEGER PRIMARY KEY,
                order_id INTEGER NOT NULL REFERENCES orders(id),
                issued_date TEXT NOT NULL,
                due_date TEXT NOT NULL,
                amount REAL NOT NULL,
                status TEXT NOT NULL
            );

            CREATE TABLE expenses (
                id INTEGER PRIMARY KEY,
                category TEXT NOT NULL,
                department_id INTEGER NOT NULL REFERENCES departments(id),
                expense_date TEXT NOT NULL,
                amount REAL NOT NULL,
                description TEXT NOT NULL
            );

            CREATE TABLE monthly_targets (
                id INTEGER PRIMARY KEY,
                month TEXT NOT NULL,
                department_id INTEGER NOT NULL REFERENCES departments(id),
                target_amount REAL NOT NULL
            );
            """
        )

        products = [
            (1, "ProBook X1 Laptop", "Electronics", 1450.00, 38),
            (2, "UltraWide 34 Monitor", "Electronics", 680.00, 54),
            (3, "ErgoMech Keyboard", "Accessories", 165.00, 140),
            (4, "Precision Wireless Mouse", "Accessories", 85.00, 210),
            (5, "Studio ANC Headphones", "Audio", 320.00, 76),
            (6, "Thunderbolt 4 Dock", "Accessories", 240.00, 92),
            (7, "CloudMesh Router Pro", "Networking", 290.00, 61),
            (8, "NVMe 2TB External SSD", "Storage", 210.00, 115),
            (9, "4K Conference Webcam", "Electronics", 195.00, 88),
            (10, "AeroDesk Standing Frame", "Furniture", 540.00, 29),
            (11, "Lumbar Mesh Chair", "Furniture", 460.00, 42),
            (12, "USB-C GaN 140W Charger", "Accessories", 95.00, 185),
        ]
        conn.executemany(
            "INSERT INTO products (id, name, category, unit_price, stock_qty) VALUES (?, ?, ?, ?, ?)",
            products,
        )

        customers = [
            (1, "Aarav Sharma", "aarav.sharma@northstar.io", "+1-415-555-0101", "San Francisco", "2025-01-12"),
            (2, "Maya Lin", "maya.lin@pacificlabs.com", "+1-206-555-0102", "Seattle", "2025-02-04"),
            (3, "Liam O'Connor", "liam.oconnor@emeraldtech.co", "+1-617-555-0103", "Boston", "2025-02-19"),
            (4, "Sofia Martinez", "sofia.m@solarismedia.net", "+1-512-555-0104", "Austin", "2025-03-08"),
            (5, "Noah Kim", "noah.kim@kestrel.ai", "+1-212-555-0105", "New York", "2025-03-22"),
            (6, "Elena Petrova", "elena.p@veloce.org", "+1-312-555-0106", "Chicago", "2025-04-14"),
            (7, "Marcus Vance", "marcus.v@ironclad.io", "+1-303-555-0107", "Denver", "2025-05-03"),
            (8, "Priya Nair", "priya.nair@brightpath.com", "+1-408-555-0108", "San Jose", "2025-05-27"),
            (9, "Lucas Weber", "lucas.w@alpinestudio.de", "+1-415-555-0109", "San Francisco", "2025-06-11"),
            (10, "Chloe Dubois", "chloe.d@ateliercloud.fr", "+1-212-555-0110", "New York", "2025-07-02"),
            (11, "Ethan Brooks", "ethan.b@redwoodventures.com", "+1-512-555-0111", "Austin", "2025-07-25"),
            (12, "Hannah Abbott", "hannah.a@summitworks.co", "+1-206-555-0112", "Seattle", "2025-08-15"),
            (13, "Daniel Ortega", "daniel.o@canyonsoft.io", "+1-602-555-0113", "Phoenix", "2025-09-09"),
            (14, "Zoe Chen", "zoe.chen@quantumpulse.ai", "+1-617-555-0114", "Boston", "2025-10-01"),
            (15, "Omar Farooq", "omar.f@crescentdata.com", "+1-312-555-0115", "Chicago", "2025-11-18"),
        ]
        conn.executemany(
            "INSERT INTO customers (id, full_name, email, phone, city, signup_date) VALUES (?, ?, ?, ?, ?, ?)",
            customers,
        )

        # Orders + Order Items across 2026-01 to 2026-12
        order_defs = [
            (1, 1, "2026-01-10", "delivered", 1, [(1, 2), (6, 2)]),
            (2, 2, "2026-01-18", "delivered", 1, [(2, 3), (3, 3)]),
            (3, 3, "2026-02-05", "delivered", 1, [(5, 4), (4, 4)]),
            (4, 4, "2026-02-19", "cancelled", 0, [(1, 1)]),
            (5, 5, "2026-03-04", "delivered", 1, [(1, 3), (2, 2), (6, 3)]),
            (6, 6, "2026-03-21", "delivered", 1, [(10, 2), (11, 2)]),
            (7, 7, "2026-04-08", "delivered", 1, [(7, 5), (8, 4)]),
            (8, 8, "2026-04-23", "shipped", 1, [(1, 2), (9, 3)]),
            (9, 9, "2026-05-11", "delivered", 1, [(2, 4), (5, 3)]),
            (10, 10, "2026-05-26", "pending", 0, [(11, 5)]),
            (11, 11, "2026-06-07", "delivered", 1, [(1, 4), (3, 5), (4, 5)]),
            (12, 12, "2026-06-19", "delivered", 1, [(8, 6), (12, 8)]),
            (13, 13, "2026-07-03", "delivered", 1, [(10, 3), (11, 4)]),
            (14, 14, "2026-07-22", "delivered", 1, [(1, 3), (2, 3), (5, 2)]),
            (15, 15, "2026-08-06", "cancelled", 0, [(2, 2), (7, 2)]),
            (16, 1, "2026-08-18", "delivered", 1, [(6, 5), (9, 4), (12, 6)]),
            (17, 2, "2026-09-09", "delivered", 1, [(1, 5), (2, 4)]),
            (18, 5, "2026-09-24", "delivered", 1, [(5, 6), (3, 4)]),
            (19, 8, "2026-10-12", "delivered", 1, [(1, 2), (10, 2), (11, 2)]),
            (20, 10, "2026-10-28", "shipped", 1, [(7, 4), (8, 5)]),
            (21, 14, "2026-11-11", "delivered", 1, [(1, 4), (6, 4), (9, 3)]),
            (22, 3, "2026-11-25", "pending", 0, [(2, 3), (5, 2)]),
            (23, 4, "2026-12-04", "delivered", 1, [(1, 3), (11, 3), (12, 5)]),
            (24, 6, "2026-12-15", "delivered", 1, [(2, 5), (3, 6), (4, 6)]),
        ]

        price_map = {p[0]: p[3] for p in products}
        orders_rows = []
        order_items_rows = []
        item_id = 1
        for oid, cid, odate, status, paid, items in order_defs:
            total = 0.0
            for pid, qty in items:
                lt = round(price_map[pid] * qty, 2)
                total += lt
                order_items_rows.append((item_id, oid, pid, qty, lt))
                item_id += 1
            orders_rows.append((oid, cid, odate, status, paid, round(total, 2)))

        conn.executemany(
            "INSERT INTO orders (id, customer_id, order_date, status, paid, total_amount) VALUES (?, ?, ?, ?, ?, ?)",
            orders_rows,
        )
        conn.executemany(
            "INSERT INTO order_items (id, order_id, product_id, quantity, line_total) VALUES (?, ?, ?, ?, ?)",
            order_items_rows,
        )

        departments = [
            (1, "Engineering", "San Francisco"),
            (2, "Sales", "New York"),
            (3, "Finance", "Chicago"),
            (4, "People & HR", "Austin"),
            (5, "Operations", "Seattle"),
        ]
        conn.executemany(
            "INSERT INTO departments (id, name, location) VALUES (?, ?, ?)",
            departments,
        )

        employees = [
            (1, "Sophia Chen", "sophia.chen@company.com", 1, "VP of Engineering", 215000.0, "2022-03-15"),
            (2, "Liam Patel", "liam.patel@company.com", 1, "Staff Backend Engineer", 178000.0, "2023-01-10"),
            (3, "Maya Rodriguez", "maya.rodriguez@company.com", 1, "Senior Data Engineer", 162000.0, "2023-07-01"),
            (4, "Lucas Wright", "lucas.wright@company.com", 1, "Frontend Architect", 168000.0, "2024-02-12"),
            (5, "Olivia Bennett", "olivia.bennett@company.com", 2, "Enterprise Sales Director", 155000.0, "2022-08-20"),
            (6, "Ethan Park", "ethan.park@company.com", 2, "Senior Account Executive", 125000.0, "2023-05-15"),
            (7, "Ava Thompson", "ava.thompson@company.com", 2, "Account Executive", 108000.0, "2024-06-03"),
            (8, "Noah Garcia", "noah.garcia@company.com", 2, "Sales Operations Analyst", 96000.0, "2025-01-20"),
            (9, "Isabella Rossi", "isabella.rossi@company.com", 3, "Finance Controller", 148000.0, "2022-11-01"),
            (10, "James Miller", "james.miller@company.com", 3, "Senior FP&A Analyst", 118000.0, "2023-09-18"),
            (11, "Amelia Foster", "amelia.foster@company.com", 4, "Head of People", 142000.0, "2022-05-09"),
            (12, "Benjamin Hayes", "benjamin.hayes@company.com", 4, "Technical Recruiter", 98000.0, "2024-03-25"),
            (13, "Charlotte Jenkins", "charlotte.jenkins@company.com", 5, "Operations Manager", 132000.0, "2023-04-04"),
            (14, "Henry Nguyen", "henry.nguyen@company.com", 5, "Supply Chain Lead", 115000.0, "2024-08-12"),
            (15, "Mia Sullivan", "mia.sullivan@company.com", 5, "Logistics Coordinator", 84000.0, "2025-04-01"),
        ]
        conn.executemany(
            "INSERT INTO employees (id, full_name, email, department_id, title, salary, hire_date) VALUES (?, ?, ?, ?, ?, ?, ?)",
            employees,
        )

        # Attendance across 4 recent business days for all 15 employees (60 rows)
        attendance_dates = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"]
        attendance_rows = []
        att_id = 1
        for d_idx, dt in enumerate(attendance_dates):
            for emp_id in range(1, 16):
                if (emp_id + d_idx) % 11 == 0:
                    st = "leave"
                elif (emp_id + d_idx) % 7 == 0:
                    st = "remote"
                elif (emp_id + d_idx) % 13 == 0:
                    st = "absent"
                else:
                    st = "present"
                attendance_rows.append((att_id, emp_id, dt, st))
                att_id += 1
        conn.executemany(
            "INSERT INTO attendance (id, employee_id, date, status) VALUES (?, ?, ?, ?)",
            attendance_rows,
        )

        # Invoices linked to non-cancelled orders
        invoice_rows = []
        inv_id = 1
        for oid, cid, odate, status, paid, total in orders_rows:
            if status == "cancelled":
                continue
            year, month, day = map(int, odate.split("-"))
            due_month = month + 1 if month < 12 else 1
            due_year = year if month < 12 else year + 1
            due_date = f"{due_year:04d}-{due_month:02d}-{min(day, 28):02d}"
            if paid == 1:
                inv_status = "paid"
            elif oid in (10,):
                inv_status = "overdue"
            else:
                inv_status = "pending"
            invoice_rows.append((inv_id, oid, odate, due_date, total, inv_status))
            inv_id += 1
        conn.executemany(
            "INSERT INTO invoices (id, order_id, issued_date, due_date, amount, status) VALUES (?, ?, ?, ?, ?, ?)",
            invoice_rows,
        )

        expenses = [
            (1, "Cloud Infrastructure", 1, "2026-01-25", 14200.0, "AWS & Kubernetes cluster hosting"),
            (2, "Software Licenses", 1, "2026-02-15", 4800.0, "GitHub Enterprise & observability suite"),
            (3, "Travel & Events", 2, "2026-03-12", 6200.0, "Enterprise customer summit NYC"),
            (4, "Marketing Campaigns", 2, "2026-04-05", 9500.0, "Q2 B2B demand generation"),
            (5, "Audit & Legal", 3, "2026-04-28", 7800.0, "Annual SOC2 compliance audit"),
            (6, "Recruiting", 4, "2026-05-19", 5400.0, "Technical sourcing & job boards"),
            (7, "Office & Facilities", 5, "2026-06-08", 8900.0, "Seattle warehouse lease & utilities"),
            (8, "Cloud Infrastructure", 1, "2026-07-25", 15600.0, "GPU & analytics cluster scaling"),
            (9, "Travel & Events", 2, "2026-08-14", 5100.0, "West Coast partner roadshow"),
            (10, "Training & Wellness", 4, "2026-09-10", 3600.0, "Leadership & engineering workshops"),
            (11, "Logistics & Freight", 5, "2026-10-20", 11200.0, "Q4 hardware inventory fulfillment"),
            (12, "Software Licenses", 3, "2026-11-05", 3200.0, "ERP and billing platform renewal"),
            (13, "Cloud Infrastructure", 1, "2026-11-28", 16400.0, "Peak season compute & CDN"),
            (14, "Marketing Campaigns", 2, "2026-12-09", 10800.0, "Year-end enterprise outreach"),
            (15, "Office & Facilities", 5, "2026-12-18", 9200.0, "Q4 fulfillment center maintenance"),
        ]
        conn.executemany(
            "INSERT INTO expenses (id, category, department_id, expense_date, amount, description) VALUES (?, ?, ?, ?, ?, ?)",
            expenses,
        )

        monthly_targets = [
            (1, "2026-07", 2, 18000.0),
            (2, "2026-08", 2, 19000.0),
            (3, "2026-09", 2, 22000.0),
            (4, "2026-10", 2, 24000.0),
            (5, "2026-11", 2, 26000.0),
            (6, "2026-12", 2, 30000.0),
            (7, "2026-10", 1, 20000.0),
            (8, "2026-11", 1, 20000.0),
            (9, "2026-12", 1, 22000.0),
            (10, "2026-10", 3, 8000.0),
            (11, "2026-11", 3, 8000.0),
            (12, "2026-12", 3, 9000.0),
            (13, "2026-10", 5, 14000.0),
            (14, "2026-11", 5, 15000.0),
            (15, "2026-12", 5, 16000.0),
        ]
        conn.executemany(
            "INSERT INTO monthly_targets (id, month, department_id, target_amount) VALUES (?, ?, ?, ?)",
            monthly_targets,
        )

        conn.commit()
    finally:
        conn.close()
    return target_path


if __name__ == "__main__":
    path = seed_business_db(force=True)
    print(f"Seeded business database at {path}")
