from tests.conftest import auth


def activity_actions(client, task_id, user):
    return [a["action"] for a in client.get(f"/api/tasks/{task_id}/activity", headers=auth(user)).json()["items"]]


def test_pm_creates_and_assigns_task_to_member(client, pm, dev, create_task):
    r = create_task(assignee_id=dev.id, priority="high")
    assert r.status_code == 201
    task = r.json()
    assert task["assignee"]["id"] == dev.id and task["status"] == "pending" and task["priority"] == "high"
    assert set(activity_actions(client, task["id"], pm)) == {"created", "assigned"}


def test_assigning_non_member_returns_400(client, dev2, create_task):
    r = create_task(assignee_id=dev2.id)
    assert r.status_code == 400
    assert r.json()["code"] == "invalid_assignee"


def test_developer_moves_status_and_activity_is_logged(client, pm, dev, create_task):
    task_id = create_task(assignee_id=dev.id).json()["id"]
    r = client.patch(f"/api/tasks/{task_id}/status", json={"status": "in_progress"}, headers=auth(dev))
    assert r.status_code == 200 and r.json()["status"] == "in_progress"
    log = client.get(f"/api/tasks/{task_id}/activity", headers=auth(dev)).json()["items"][0]
    assert log["action"] == "status_changed"
    assert (log["old_value"], log["new_value"]) == ("pending", "in_progress")
    assert log["user"]["id"] == dev.id


def test_developer_cannot_mark_completed_but_pm_can(client, pm, dev, create_task):
    task_id = create_task(assignee_id=dev.id).json()["id"]
    r = client.patch(f"/api/tasks/{task_id}/status", json={"status": "completed"}, headers=auth(dev))
    assert r.status_code == 403
    client.patch(f"/api/tasks/{task_id}/status", json={"status": "in_review"}, headers=auth(dev))
    r = client.patch(f"/api/tasks/{task_id}/status", json={"status": "completed"}, headers=auth(pm))
    assert r.status_code == 200 and r.json()["status"] == "completed"


def test_invalid_priority_returns_422(client, create_task):
    r = create_task(priority="urgent")
    assert r.status_code == 422
    assert r.json()["code"] == "validation_error"


def test_overdue_filter_returns_only_overdue(client, pm, dev, create_task):
    late = create_task(title="Late task", assignee_id=dev.id, due_days=-3).json()
    create_task(title="Future task", assignee_id=dev.id, due_days=5)
    done_late = create_task(title="Done late", assignee_id=dev.id, due_days=-5).json()
    client.patch(f"/api/tasks/{done_late['id']}/status", json={"status": "completed"}, headers=auth(pm))

    r = client.get("/api/tasks?overdue=true", headers=auth(pm)).json()
    assert r["total"] == 1
    assert r["items"][0]["id"] == late["id"] and r["items"][0]["is_overdue"] is True


def test_search_filter_and_sort(client, pm, dev, create_task):
    create_task(title="Alpha API", due_days=9, priority="low")
    create_task(title="Beta API", due_days=2, priority="critical")
    create_task(title="Gamma UI", due_days=5, priority="critical")
    h = auth(pm)
    assert client.get("/api/tasks?q=api", headers=h).json()["total"] == 2
    assert client.get("/api/tasks?priority=critical", headers=h).json()["total"] == 2
    titles = [t["title"] for t in client.get("/api/tasks?sort=due_date", headers=h).json()["items"]]
    assert titles == ["Beta API", "Gamma UI", "Alpha API"]


def test_comments_by_developer_and_pm(client, pm, dev, create_task):
    task_id = create_task(assignee_id=dev.id).json()["id"]
    assert client.post(f"/api/tasks/{task_id}/comments", json={"body": "Started work"},
                       headers=auth(dev)).status_code == 201
    assert client.post(f"/api/tasks/{task_id}/comments", json={"body": "Thanks!"},
                       headers=auth(pm)).status_code == 201
    comments = client.get(f"/api/tasks/{task_id}/comments", headers=auth(dev)).json()
    assert [c["body"] for c in comments["items"]] == ["Started work", "Thanks!"]
    assert client.post(f"/api/tasks/{task_id}/comments", json={"body": "   "},
                       headers=auth(dev)).status_code == 422


def test_pm_updates_and_deletes_task(client, pm, create_task):
    task_id = create_task().json()["id"]
    r = client.put(f"/api/tasks/{task_id}", json={"title": "Renamed task", "priority": "critical"},
                   headers=auth(pm))
    assert r.status_code == 200 and r.json()["title"] == "Renamed task"
    assert client.delete(f"/api/tasks/{task_id}", headers=auth(pm)).status_code == 204
    assert client.get(f"/api/tasks/{task_id}", headers=auth(pm)).status_code == 404
