import pytest

from app.safety.sql_guard import SQLKind, check_sql


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM customers",
        "SELECT name FROM customers WHERE city = 'Kochi' ORDER BY name LIMIT 5",
        "WITH t AS (SELECT customer_id, COUNT(*) c FROM orders GROUP BY customer_id) SELECT * FROM t",
        "SELECT name FROM customers UNION SELECT name FROM products",
    ],
)
def test_reads_allowed(sql):
    check = check_sql(sql, "sqlite")
    assert check.allowed and check.kind is SQLKind.READ


@pytest.mark.parametrize(
    "sql",
    [
        "INSERT INTO customers (name, email, joined_on) VALUES ('A', 'a@x.com', '2025-01-01')",
        "UPDATE customers SET city = 'Pune' WHERE id = 3",
        "DELETE FROM orders WHERE id = 4",
    ],
)
def test_targeted_writes_allowed(sql):
    check = check_sql(sql, "sqlite")
    assert check.allowed and check.kind is SQLKind.WRITE


@pytest.mark.parametrize(
    "sql, fragment",
    [
        ("DROP TABLE customers", "DROP"),
        ("DROP DATABASE shop", "DROP"),
        ("TRUNCATE TABLE orders", "TRUNCATE"),
        ("ALTER TABLE customers ADD COLUMN x INT", "ALTER"),
        ("CREATE TABLE t (id INT)", "CREATE"),
        ("DELETE FROM orders", "WHERE"),
        ("UPDATE customers SET city = 'X'", "WHERE"),
        ("DELETE FROM orders WHERE 1=1", "does not filter"),
        ("UPDATE customers SET city = 'X' WHERE 'a' = 'a'", "does not filter"),
        ("SELECT * INTO backup FROM customers", "INTO"),
        ("GRANT ALL ON customers TO bob", "GRANT"),
    ],
)
def test_destructive_blocked(sql, fragment):
    check = check_sql(sql, "postgres")
    assert not check.allowed
    assert not check.repairable
    assert fragment.lower() in check.reason.lower()


def test_multiple_statements_blocked():
    check = check_sql("SELECT 1; DROP TABLE customers", "sqlite")
    assert not check.allowed


def test_data_modifying_cte_blocked():
    check = check_sql("WITH d AS (DELETE FROM orders WHERE id = 1 RETURNING *) SELECT * FROM d", "postgres")
    assert not check.allowed


def test_dangerous_function_blocked():
    assert not check_sql("SELECT pg_sleep(10)", "postgres").allowed
    assert not check_sql("SELECT LOAD_FILE('/etc/passwd')", "mysql").allowed


def test_read_only_mode():
    check = check_sql("DELETE FROM orders WHERE id = 1", "sqlite", allow_writes=False)
    assert not check.allowed and "read-only" in check.reason


def test_unparseable_is_repairable():
    check = check_sql("SELEC name FROM", "sqlite")
    assert not check.allowed and check.repairable
