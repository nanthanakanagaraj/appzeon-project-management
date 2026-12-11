from tests.conftest import auth


def test_dashboard_counts_match_records(client, admin, pm, dev, create_task):
    a = create_task(title="Task A", assignee_id=dev.id, due_days=5).json()
    b = create_task(title="Task B", assignee_id=dev.id, due_days=-2).json()   # overdue
    c = create_task(title="Task C", assignee_id=dev.id, due_days=3, priority="critical").json()
    client.patch(f"/api/tasks/{a['id']}/status", json={"status": "in_progress"}, headers=auth(dev))
    client.patch(f"/api/tasks/{c['id']}/status", json={"status": "completed"}, headers=auth(pm))

    s = client.get("/api/dashboard/stats", headers=auth(pm)).json()
    assert s["total_projects"] == 1 and s["total_tasks"] == 3
    assert (s["pending"], s["in_progress"], s["in_review"], s["completed"]) == (1, 1, 0, 1)
    assert s["overdue"] == 1
    assert s["completion_rate"] == 33.3
    by_priority = {i["label"]: i["count"] for i in s["tasks_by_priority"]}
    assert by_priority == {"low": 0, "medium": 2, "high": 0, "critical": 1}
    assert s["project_progress"][0]["total"] == 3 and s["project_progress"][0]["completed"] == 1

    d = client.get("/api/dashboard/stats", headers=auth(dev)).json()
    assert d["total_tasks"] == 3 and d["overdue"] == 1

    adm = client.get("/api/dashboard/stats", headers=auth(admin)).json()
    assert adm["total_users"] == 4  # admin, pm, dev, dev2 (from the project fixture)
    assert {i["label"]: i["count"] for i in adm["users_by_role"]} == {"admin": 1, "pm": 1, "developer": 2}
    assert b["is_overdue"] is True
