def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_supported_databases(client):
    dialects = {d["dialect"] for d in client.get("/api/databases/supported").json()}
    assert {"sqlite", "postgresql", "mysql", "mssql", "oracle"} <= dialects


def test_connect_sqlite_and_read_schema(client, connection_id):
    schema = client.get(f"/api/connections/{connection_id}/schema").json()
    names = {t["name"] for t in schema["tables"]}
    assert {"customers", "orders", "order_items", "products"} <= names


def test_unsupported_database(client):
    resp = client.post("/api/connections", json={"url": "mongodb://localhost:27017/shop"})
    assert resp.status_code == 400
    body = resp.json()["error"]
    assert body["code"] == "database_not_supported"
    assert "not supported" in body["message"]


def test_driver_not_installed(client):
    resp = client.post("/api/connections", json={"url": "postgresql+asyncpg://u:p@localhost/db"})
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "driver_not_installed"


def test_connection_failure_is_reported_without_password(client):
    resp = client.post(
        "/api/connections",
        json={"dialect": "postgresql", "host": "127.0.0.1", "port": 1, "username": "u", "password": "s3cret", "database": "x"},
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "database_connection_failed"
    assert "s3cret" not in resp.text


def test_delete_connection(client, connection_id):
    assert client.delete(f"/api/connections/{connection_id}").status_code == 204
    assert client.get(f"/api/connections/{connection_id}/schema").status_code == 404
