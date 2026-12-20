"""End-to-end tests of the LangGraph workflow through the API, with a scripted LLM."""


def ask(client, connection_id, question):
    resp = client.post("/api/query", json={"connection_id": connection_id, "question": question})
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_clear_question_runs_select(client, connection_id, llm):
    llm.queue_clear("List customers in Kochi")
    llm.queue_sql("SELECT name FROM customers WHERE city = 'Kochi' ORDER BY name")
    body = ask(client, connection_id, "customers in Kochi")
    assert body["status"] == "completed"
    assert body["result"]["rows"] == [["Asha Nair"], ["John Thomas"]]


def test_clarification_round_trip(client, connection_id, llm):
    llm.queue_unclear("By 'top', do you mean by number of orders or by total spend?")
    body = ask(client, connection_id, "show top customers")
    assert body["status"] == "needs_clarification"
    assert body["clarification_questions"]

    llm.queue_clear("Top 2 customers by number of orders")
    llm.queue_sql(
        "SELECT c.name, COUNT(*) AS n FROM customers c JOIN orders o ON o.customer_id = c.id "
        "GROUP BY c.name ORDER BY n DESC, c.name LIMIT 2"
    )
    resp = client.post(f"/api/query/{body['session_id']}/clarify", json={"answer": "number of orders, top 2"})
    body = resp.json()
    assert body["status"] == "completed", body
    assert body["result"]["rows"] == [["Asha Nair", 2], ["Rahul Mehta", 2]]
    # The clarity engine saw the full dialogue on the second pass.
    assert [m["role"] for m in llm.clarity_calls[1]["conversation"]] == ["user", "assistant", "user"]


def test_clarification_limit_forces_decision(client, connection_id, llm):
    llm.queue_unclear("Which metric?")
    body = ask(client, connection_id, "best products")
    llm.queue_unclear("Which time range?")
    body = client.post(f"/api/query/{body['session_id']}/clarify", json={"answer": "revenue"}).json()
    assert body["status"] == "needs_clarification"
    llm.queue_clear("Products by revenue", assumptions=["all time"])
    llm.queue_sql("SELECT name FROM products ORDER BY price DESC LIMIT 1")
    body = client.post(f"/api/query/{body['session_id']}/clarify", json={"answer": "whatever"}).json()
    assert body["status"] == "completed"
    assert llm.clarity_calls[-1]["must_decide"] is True


def test_harmful_text_rejected_before_llm(client, connection_id, llm):
    body = ask(client, connection_id, "drop the entire database")
    assert body["status"] == "rejected"
    assert llm.clarity_calls == []


def test_llm_flags_harmful(client, connection_id, llm):
    llm.queue_verdict("harmful", "This would delete every order.")
    body = ask(client, connection_id, "get rid of the orders")
    assert body["status"] == "rejected"
    assert "every order" in body["message"]


def test_generated_destructive_sql_blocked(client, connection_id, llm):
    llm.queue_clear("Remove orders")
    llm.queue_sql("DELETE FROM orders")
    body = ask(client, connection_id, "remove orders")
    assert body["status"] == "rejected"
    assert "WHERE" in body["message"]


def test_write_requires_confirmation_then_runs(client, connection_id, llm):
    llm.queue_clear("Delete order 4")
    llm.queue_sql("DELETE FROM order_items WHERE order_id = 4")
    body = ask(client, connection_id, "delete the items of order 4")
    assert body["status"] == "needs_confirmation"
    assert body["sql"].startswith("DELETE")

    body = client.post(f"/api/query/{body['session_id']}/confirm", json={"approve": True}).json()
    assert body["status"] == "completed"
    assert body["result"]["affected_rows"] == 1


def test_write_can_be_cancelled(client, connection_id, llm):
    llm.queue_clear("Delete order 4")
    llm.queue_sql("DELETE FROM order_items WHERE order_id = 4")
    sid = ask(client, connection_id, "delete the items of order 4")["session_id"]
    body = client.post(f"/api/query/{sid}/confirm", json={"approve": False}).json()
    assert body["status"] == "cancelled"


def test_write_touching_too_many_rows_rolled_back(client, connection_id, llm):
    # max_affected_rows is 2 in the test settings; 'Kochi' OR 'Mumbai' etc. hits 3+.
    llm.queue_clear("Set city to X for early customers")
    llm.queue_sql("UPDATE customers SET city = 'X' WHERE id <= 4")
    sid = ask(client, connection_id, "update city for customers 1 to 4")["session_id"]
    body = client.post(f"/api/query/{sid}/confirm", json={"approve": True}).json()
    assert body["status"] == "rejected"
    assert "rolled back" in body["message"]

    llm.queue_clear("Customers with city X")
    llm.queue_sql("SELECT COUNT(*) FROM customers WHERE city = 'X'")
    assert ask(client, connection_id, "count customers in X")["result"]["rows"] == [[0]]


def test_sql_error_is_repaired(client, connection_id, llm):
    llm.queue_clear("Count customers")
    llm.queue_sql("SELECT COUNT(*) FROM customer", "SELECT COUNT(*) FROM customers")
    body = ask(client, connection_id, "how many customers")
    assert body["status"] == "completed"
    assert body["result"]["rows"] == [[5]]
    assert "no such table" in llm.sql_calls[1]["previous_attempts"][0]["error"]


def test_gives_up_after_max_attempts(client, connection_id, llm):
    llm.queue_clear("Count customers")
    llm.queue_sql("SELECT x FROM nope", "SELECT y FROM nope", "SELECT z FROM nope")
    body = ask(client, connection_id, "how many customers")
    assert body["status"] == "error"
    assert "3 attempts" in body["message"]


def test_wrong_session_state(client, connection_id, llm):
    llm.queue_clear("Count customers")
    llm.queue_sql("SELECT COUNT(*) FROM customers")
    sid = ask(client, connection_id, "how many customers")["session_id"]
    assert client.post(f"/api/query/{sid}/clarify", json={"answer": "x"}).status_code == 409
    assert client.post("/api/query/nope/confirm", json={"approve": True}).status_code == 404


def test_summary_for_completed_query(client, connection_id, llm):
    llm.queue_clear("List customers in Kochi")
    llm.queue_sql("SELECT name FROM customers WHERE city = 'Kochi' ORDER BY name")
    body = ask(client, connection_id, "customers in Kochi")
    assert body["status"] == "completed"

    resp = client.post(f"/api/query/{body['session_id']}/summary")
    assert resp.status_code == 200, resp.text
    assert resp.json() == {"session_id": body["session_id"], "summary": "Summary of 2 row(s)."}
    call = llm.summary_calls[0]
    assert call["question"] == "List customers in Kochi"
    assert call["result"]["rows"] == [["Asha Nair"], ["John Thomas"]]

    # Cached: a second request does not call the LLM again.
    assert client.post(f"/api/query/{body['session_id']}/summary").status_code == 200
    assert len(llm.summary_calls) == 1


def test_summary_rejected_for_unfinished_query(client, connection_id, llm):
    llm.queue_unclear("Which metric?")
    body = ask(client, connection_id, "best products")
    resp = client.post(f"/api/query/{body['session_id']}/summary")
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "invalid_session_state"
    assert llm.summary_calls == []


def test_summary_unknown_session(client):
    resp = client.post("/api/query/nope/summary")
    assert resp.status_code == 404
