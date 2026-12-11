from tests.conftest import auth, due


def test_developer_cannot_create_project(client, dev):
    r = client.post("/api/projects", headers=auth(dev),
                    json={"name": "Hack", "start_date": due(0), "end_date": due(5)})
    assert r.status_code == 403
    assert r.json()["code"] == "forbidden"


def test_pm_cannot_access_user_management(client, pm):
    assert client.get("/api/users", headers=auth(pm)).status_code == 403


def test_developer_cannot_read_another_developers_task(client, db, pm, dev, dev2, project, create_task):
    # dev2 joins the project and gets a task; dev must not see it by guessing the ID.
    client.post(f"/api/projects/{project.id}/members", json={"user_id": dev2.id}, headers=auth(pm))
    task_id = create_task(title="Private task", assignee_id=dev2.id).json()["id"]
    assert client.get(f"/api/tasks/{task_id}", headers=auth(dev2)).status_code == 200
    for method, path, body in [
        ("get", f"/api/tasks/{task_id}", None),
        ("patch", f"/api/tasks/{task_id}/status", {"status": "in_progress"}),
        ("get", f"/api/tasks/{task_id}/comments", None),
        ("post", f"/api/tasks/{task_id}/comments", {"body": "sneaky"}),
    ]:
        r = client.request(method, path, json=body, headers=auth(dev))
        assert r.status_code == 404, (method, path, r.status_code)
    # and it does not appear in dev's list
    assert client.get("/api/tasks", headers=auth(dev)).json()["total"] == 0


def test_pm_cannot_open_project_they_do_not_manage(client, pm2, project):
    assert client.get(f"/api/projects/{project.id}", headers=auth(pm2)).status_code == 404
    r = client.post("/api/tasks", headers=auth(pm2),
                    json={"title": "Injected", "project_id": project.id, "due_date": due(3)})
    assert r.status_code == 404


def test_developer_cannot_delete_or_reassign_task(client, dev, create_task):
    task_id = create_task(assignee_id=dev.id).json()["id"]
    assert client.delete(f"/api/tasks/{task_id}", headers=auth(dev)).status_code == 403
    assert client.patch(f"/api/tasks/{task_id}/assign", json={"assignee_id": None},
                        headers=auth(dev)).status_code == 403
