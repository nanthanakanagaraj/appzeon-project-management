from tests.conftest import PASSWORD, auth


def test_register_forces_developer_role(client):
    r = client.post("/api/auth/register", json={"name": "New User", "email": "new@test.com",
                                                "password": "Strong@123", "role": "admin"})
    assert r.status_code == 201
    body = r.json()
    assert body["role"] == "developer"
    assert "hashed_password" not in body and "password" not in body


def test_login_success_and_me(client, dev):
    r = client.post("/api/auth/login", json={"email": dev.email, "password": PASSWORD})
    assert r.status_code == 200
    token = r.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200 and me.json()["email"] == dev.email


def test_login_wrong_password_returns_401(client, dev):
    r = client.post("/api/auth/login", json={"email": dev.email, "password": "wrong-password"})
    assert r.status_code == 401
    assert r.json()["code"] == "invalid_credentials"


def test_me_without_token_returns_401(client):
    assert client.get("/api/auth/me").status_code == 401


def test_invalid_token_returns_401(client):
    r = client.get("/api/auth/me", headers={"Authorization": "Bearer not-a-real-token"})
    assert r.status_code == 401


def test_duplicate_email_returns_409(client, dev):
    r = client.post("/api/auth/register", json={"name": "Copy", "email": dev.email.upper(),
                                                "password": "Strong@123"})
    assert r.status_code == 409


def test_register_invalid_input_returns_422(client):
    r = client.post("/api/auth/register", json={"name": "x", "email": "bad", "password": "1"})
    assert r.status_code == 422
    fields = {e["field"] for e in r.json()["errors"]}
    assert {"name", "email", "password"} <= fields


def test_deactivated_user_token_rejected(client, admin, dev):
    assert client.delete(f"/api/users/{dev.id}", headers=auth(admin)).status_code == 204
    assert client.get("/api/auth/me", headers=auth(dev)).status_code == 401
