from tests.conftest import auth, due


def test_admin_project_crud(client, admin, pm, dev):
    h = auth(admin)
    r = client.post("/api/projects", headers=h, json={
        "name": "Website Relaunch", "description": "New site", "status": "planned",
        "start_date": due(0), "end_date": due(30), "manager_id": pm.id, "member_ids": [dev.id]})
    assert r.status_code == 201
    p = r.json()
    assert p["manager"]["id"] == pm.id and [m["id"] for m in p["members"]] == [dev.id]

    assert client.get(f"/api/projects/{p['id']}", headers=h).status_code == 200
    listing = client.get("/api/projects?q=relaunch&page=1&page_size=5", headers=h).json()
    assert listing["total"] == 1 and listing["page_size"] == 5

    r = client.put(f"/api/projects/{p['id']}", headers=h, json={"name": "Website v2", "status": "active"})
    assert r.status_code == 200 and r.json()["name"] == "Website v2" and r.json()["status"] == "active"

    assert client.delete(f"/api/projects/{p['id']}", headers=h).status_code == 204
    assert client.get(f"/api/projects/{p['id']}", headers=h).status_code == 404


def test_end_date_before_start_date_returns_422(client, admin):
    r = client.post("/api/projects", headers=auth(admin),
                    json={"name": "Bad Dates", "start_date": due(10), "end_date": due(1)})
    assert r.status_code == 422


def test_manager_must_have_pm_role(client, admin, dev):
    r = client.post("/api/projects", headers=auth(admin),
                    json={"name": "Wrong PM", "start_date": due(0), "end_date": due(5), "manager_id": dev.id})
    assert r.status_code == 400


def test_pm_can_only_edit_status_and_description(client, pm, project):
    h = auth(pm)
    assert client.put(f"/api/projects/{project.id}", headers=h, json={"status": "on_hold"}).status_code == 200
    assert client.put(f"/api/projects/{project.id}", headers=h, json={"name": "Renamed"}).status_code == 403


def test_project_list_is_scoped_and_paginated(client, admin, pm, pm2, project):
    assert client.get("/api/projects", headers=auth(pm)).json()["total"] == 1
    assert client.get("/api/projects", headers=auth(pm2)).json()["total"] == 0
    assert client.get("/api/projects?status=active", headers=auth(admin)).json()["total"] == 1
