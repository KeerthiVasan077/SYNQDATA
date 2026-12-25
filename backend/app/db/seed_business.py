from __future__ import annotations

import random
import sqlite3
from datetime import date, timedelta
from pathlib import Path

from app import config
from app.db.app_db import init_app_db


def seed_business_db(db_path: Path | None = None, force: bool = False) -> Path:
    """
    Create and populate backend/data/business.db with realistic sample data:
    - 16 products
    - 32 customers (with emails & phones)
    - 120 orders across the past 6 months (delivered, pending, refunded) + order_items
    - 4 departments
    - 20 employees (with emails & salaries)
    - 100 attendance rows
    - invoices, expenses, and monthly_targets
    """
    target_path = Path(db_path) if db_path is not None else config.TARGET_DB_PATH
    target_path.parent.mkdir(parents=True, exist_ok=True)

    if target_path.exists() and not force:
        return target_path

    if target_path.exists() and force:
        target_path.unlink()

    rng = random.Random(42)
    today = date.today()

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

        # 1. Products (16 items)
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
            (13, "Workstation Mini PC", "Electronics", 1120.00, 24),
            (14, "Studio Condenser Mic", "Audio", 230.00, 67),
            (15, "Dual-Arm Monitor Mount", "Furniture", 145.00, 95),
            (16, "Managed 10GbE Switch", "Networking", 490.00, 31),
        ]
        conn.executemany(
            "INSERT INTO products (id, name, category, unit_price, stock_qty) VALUES (?, ?, ?, ?, ?)",
            products,
        )

        # 2. Customers (32 items)
        customer_names = [
            ("Aarav Sharma", "San Francisco"),
            ("Maya Lin", "Seattle"),
            ("Liam O'Connor", "Boston"),
            ("Sofia Martinez", "Austin"),
            ("Noah Kim", "New York"),
            ("Elena Petrova", "Chicago"),
            ("Marcus Vance", "Denver"),
            ("Priya Nair", "San Jose"),
            ("Lucas Weber", "San Francisco"),
            ("Chloe Dubois", "New York"),
            ("Ethan Brooks", "Austin"),
            ("Hannah Abbott", "Seattle"),
            ("Daniel Ortega", "Phoenix"),
            ("Zoe Chen", "Boston"),
            ("Omar Farooq", "Chicago"),
            ("Nadia Kowalski", "Denver"),
            ("Caleb Foster", "Atlanta"),
            ("Amara Okafor", "New York"),
            ("Julian Mercer", "San Francisco"),
            ("Sienna Hayes", "Austin"),
            ("Victor Rossi", "Miami"),
            ("Aria Takahashi", "Seattle"),
            ("Mateo Silva", "Los Angeles"),
            ("Freya Lindqvist", "Minneapolis"),
            ("Gavin Wallace", "Dallas"),
            ("Leila Haddad", "Boston"),
            ("Owen Gallagher", "Chicago"),
            ("Tessa Novak", "Portland"),
            ("Rohan Deshmukh", "San Jose"),
            ("Clara Moreau", "New York"),
            ("Isaac Alvarez", "San Diego"),
            ("Nina Kapoor", "Austin"),
        ]
        customers = []
        for cid, (full_name, city) in enumerate(customer_names, start=1):
            slug = full_name.lower().replace("'", "").replace(" ", ".")
            email = f"{slug}@example.com"
            phone = f"+1-415-555-{1000 + cid:04d}"
            signup = (today - timedelta(days=rng.randint(180, 540))).isoformat()
            customers.append((cid, full_name, email, phone, city, signup))
        conn.executemany(
            "INSERT INTO customers (id, full_name, email, phone, city, signup_date) VALUES (?, ?, ?, ?, ?, ?)",
            customers,
        )

        # 3. Orders (120 orders across past 6 months) + Order Items + Invoices
        price_map = {p[0]: p[3] for p in products}
        orders_rows = []
        order_items_rows = []
        invoice_rows = []
        item_id = 1
        inv_id = 1

        for oid in range(1, 121):
            cid = rng.randint(1, len(customers))
            days_ago = rng.randint(1, 179)
            odate = today - timedelta(days=days_ago)

            roll = rng.random()
            if roll < 0.72:
                status = "delivered"
                paid = 1
            elif roll < 0.88:
                status = "pending"
                paid = 0
            else:
                status = "refunded"
                paid = 0

            num_items = rng.randint(1, 3)
            chosen_pids = rng.sample(range(1, len(products) + 1), k=num_items)
            order_total = 0.0
            for pid in chosen_pids:
                qty = rng.randint(1, 5)
                lt = round(price_map[pid] * qty, 2)
                order_total += lt
                order_items_rows.append((item_id, oid, pid, qty, lt))
                item_id += 1

            order_total = round(order_total, 2)
            orders_rows.append((oid, cid, odate.isoformat(), status, paid, order_total))

            due_date = odate + timedelta(days=30)
            if status == "delivered" and paid == 1:
                inv_status = "paid"
            elif status == "refunded":
                inv_status = "refunded"
            elif due_date < today:
                inv_status = "overdue"
            else:
                inv_status = "pending"

            invoice_rows.append(
                (inv_id, oid, odate.isoformat(), due_date.isoformat(), order_total, inv_status)
            )
            inv_id += 1

        conn.executemany(
            "INSERT INTO orders (id, customer_id, order_date, status, paid, total_amount) VALUES (?, ?, ?, ?, ?, ?)",
            orders_rows,
        )
        conn.executemany(
            "INSERT INTO order_items (id, order_id, product_id, quantity, line_total) VALUES (?, ?, ?, ?, ?)",
            order_items_rows,
        )
        conn.executemany(
            "INSERT INTO invoices (id, order_id, issued_date, due_date, amount, status) VALUES (?, ?, ?, ?, ?, ?)",
            invoice_rows,
        )

        # 4. Departments (4 departments)
        departments = [
            (1, "Engineering", "San Francisco"),
            (2, "Sales", "New York"),
            (3, "Finance", "Chicago"),
            (4, "People & HR", "Austin"),
        ]
        conn.executemany(
            "INSERT INTO departments (id, name, location) VALUES (?, ?, ?)",
            departments,
        )

        # 5. Employees (20 employees across 4 departments)
        employees = [
            (1, "Sophia Chen", "sophia.chen@synqdata.io", 1, "VP of Engineering", 215000.0, "2022-03-15"),
            (2, "Liam Patel", "liam.patel@synqdata.io", 1, "Staff Backend Engineer", 178000.0, "2023-01-10"),
            (3, "Maya Rodriguez", "maya.rodriguez@synqdata.io", 1, "Senior Data Engineer", 162000.0, "2023-07-01"),
            (4, "Lucas Wright", "lucas.wright@synqdata.io", 1, "Frontend Architect", 168000.0, "2024-02-12"),
            (5, "Aiden Park", "aiden.park@synqdata.io", 1, "Platform Security Engineer", 159000.0, "2024-09-04"),
            (6, "Grace Liu", "grace.liu@synqdata.io", 1, "ML Infrastructure Engineer", 172000.0, "2025-02-18"),
            (7, "Olivia Bennett", "olivia.bennett@synqdata.io", 2, "Enterprise Sales Director", 155000.0, "2022-08-20"),
            (8, "Ethan Carter", "ethan.carter@synqdata.io", 2, "Senior Account Executive", 125000.0, "2023-05-15"),
            (9, "Ava Thompson", "ava.thompson@synqdata.io", 2, "Account Executive", 108000.0, "2024-06-03"),
            (10, "Noah Garcia", "noah.garcia@synqdata.io", 2, "Sales Operations Analyst", 96000.0, "2025-01-20"),
            (11, "Chloe Bennett", "chloe.bennett@synqdata.io", 2, "Solutions Consultant", 118000.0, "2024-11-11"),
            (12, "Isabella Rossi", "isabella.rossi@synqdata.io", 3, "Finance Controller", 148000.0, "2022-11-01"),
            (13, "James Miller", "james.miller@synqdata.io", 3, "Senior FP&A Analyst", 118000.0, "2023-09-18"),
            (14, "Daniel Kim", "daniel.kim@synqdata.io", 3, "Revenue Accountant", 104000.0, "2024-04-22"),
            (15, "Evelyn Brooks", "evelyn.brooks@synqdata.io", 3, "Treasury Specialist", 99000.0, "2025-03-03"),
            (16, "Amelia Foster", "amelia.foster@synqdata.io", 4, "Head of People", 142000.0, "2022-05-09"),
            (17, "Benjamin Hayes", "benjamin.hayes@synqdata.io", 4, "Technical Recruiter", 98000.0, "2024-03-25"),
            (18, "Charlotte Jenkins", "charlotte.jenkins@synqdata.io", 4, "People Operations Lead", 112000.0, "2023-04-04"),
            (19, "Henry Nguyen", "henry.nguyen@synqdata.io", 4, "Compensation Analyst", 106000.0, "2024-08-12"),
            (20, "Mia Sullivan", "mia.sullivan@synqdata.io", 4, "HR Coordinator", 84000.0, "2025-04-01"),
        ]
        conn.executemany(
            "INSERT INTO employees (id, full_name, email, department_id, title, salary, hire_date) VALUES (?, ?, ?, ?, ?, ?, ?)",
            employees,
        )

        # 6. Attendance (100 rows: 5 days x 20 employees)
        attendance_rows = []
        att_id = 1
        statuses = ["present", "present", "present", "present", "remote", "leave", "absent"]
        for day_offset in range(1, 6):
            att_date = (today - timedelta(days=day_offset)).isoformat()
            for emp_id in range(1, 21):
                st = statuses[(emp_id * 3 + day_offset) % len(statuses)]
                attendance_rows.append((att_id, emp_id, att_date, st))
                att_id += 1
        conn.executemany(
            "INSERT INTO attendance (id, employee_id, date, status) VALUES (?, ?, ?, ?)",
            attendance_rows,
        )

        # 7. Expenses (24 rows across 4 departments and past 6 months)
        expense_categories = [
            (1, "Cloud Infrastructure", "Compute, storage, and Kubernetes cluster"),
            (1, "Software Licenses", "Observability and developer tooling"),
            (2, "Travel & Events", "Enterprise customer summit and roadshow"),
            (2, "Marketing Campaigns", "B2B demand generation"),
            (3, "Audit & Legal", "Compliance audit and advisory"),
            (4, "Recruiting", "Technical sourcing and job boards"),
        ]
        expenses_rows = []
        exp_id = 1
        for month_back in range(6):
            exp_day = today - timedelta(days=month_back * 28 + 5)
            for dept_id, cat, desc in expense_categories[:4]:
                amt = round(rng.uniform(3500.0, 16500.0), 2)
                expenses_rows.append(
                    (exp_id, cat, dept_id if dept_id <= 4 else 1, exp_day.isoformat(), amt, f"{desc} ({exp_day.strftime('%b %Y')})")
                )
                exp_id += 1
        conn.executemany(
            "INSERT INTO expenses (id, category, department_id, expense_date, amount, description) VALUES (?, ?, ?, ?, ?, ?)",
            expenses_rows,
        )

        # 8. Monthly Targets (24 rows: 6 months x 4 departments)
        months_list = sorted({(today - timedelta(days=m * 30)).strftime("%Y-%m") for m in range(6)})
        base_targets = {1: 22000.0, 2: 28000.0, 3: 10000.0, 4: 9000.0}
        target_rows = []
        tid = 1
        for m_idx, month_str in enumerate(months_list):
            for dept_id in range(1, 5):
                target_amt = round(base_targets[dept_id] * (1.0 + m_idx * 0.04), 2)
                target_rows.append((tid, month_str, dept_id, target_amt))
                tid += 1
        conn.executemany(
            "INSERT INTO monthly_targets (id, month, department_id, target_amount) VALUES (?, ?, ?, ?)",
            target_rows,
        )

        conn.commit()
    finally:
        conn.close()
    return target_path


def seed_all(force: bool = True) -> tuple[Path, Path]:
    """Create and seed both business.db and app_meta.db."""
    business_path = seed_business_db(force=force)
    app_path = init_app_db()
    return business_path, app_path


if __name__ == "__main__":
    biz_path, meta_path = seed_all(force=True)
    print(f"Seeded business database at {biz_path}")
    print(f"Initialized app metadata database at {meta_path}")
