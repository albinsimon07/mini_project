"""Create a small SQLite shop database to try the API with.

    python scripts/create_sample_db.py            -> backend/sample.db
    python scripts/create_sample_db.py my.db
"""

import sqlite3
import sys
from pathlib import Path

SCHEMA = """
CREATE TABLE customers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    city TEXT,
    joined_on DATE NOT NULL
);
CREATE TABLE products (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price NUMERIC NOT NULL
);
CREATE TABLE orders (
    id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id),
    order_date DATE NOT NULL,
    status TEXT NOT NULL
);
CREATE TABLE order_items (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity INTEGER NOT NULL
);
"""

CUSTOMERS = [
    (1, "Asha Nair", "asha@example.com", "Kochi", "2024-01-15"),
    (2, "Rahul Mehta", "rahul@example.com", "Mumbai", "2024-03-02"),
    (3, "Priya Sharma", "priya@example.com", "Delhi", "2024-05-21"),
    (4, "John Thomas", "john@example.com", "Kochi", "2024-07-09"),
    (5, "Meera Iyer", "meera@example.com", "Chennai", "2025-01-30"),
]
PRODUCTS = [
    (1, "Laptop", "Electronics", 55000),
    (2, "Headphones", "Electronics", 2500),
    (3, "Desk Chair", "Furniture", 7000),
    (4, "Notebook", "Stationery", 60),
    (5, "Monitor", "Electronics", 12000),
]
ORDERS = [
    (1, 1, "2025-01-10", "delivered"),
    (2, 2, "2025-01-12", "delivered"),
    (3, 1, "2025-02-03", "shipped"),
    (4, 3, "2025-02-14", "cancelled"),
    (5, 4, "2025-03-01", "delivered"),
    (6, 5, "2025-03-05", "pending"),
    (7, 2, "2025-03-18", "delivered"),
]
ORDER_ITEMS = [
    (1, 1, 1, 1), (2, 1, 2, 2), (3, 2, 4, 10), (4, 3, 5, 1), (5, 4, 3, 1),
    (6, 5, 2, 1), (7, 5, 4, 5), (8, 6, 1, 1), (9, 7, 3, 2), (10, 7, 5, 2),
]


def main() -> None:
    target = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "sample.db")
    if target.exists():
        target.unlink()
    with sqlite3.connect(target) as db:
        db.executescript(SCHEMA)
        db.executemany("INSERT INTO customers VALUES (?, ?, ?, ?, ?)", CUSTOMERS)
        db.executemany("INSERT INTO products VALUES (?, ?, ?, ?)", PRODUCTS)
        db.executemany("INSERT INTO orders VALUES (?, ?, ?, ?)", ORDERS)
        db.executemany("INSERT INTO order_items VALUES (?, ?, ?, ?)", ORDER_ITEMS)
    print(f"Sample database written to {target}")
    print(f"Connect with URL: sqlite:///{target.as_posix()}")


if __name__ == "__main__":
    main()
