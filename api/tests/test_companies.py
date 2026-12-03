from datetime import UTC, datetime

from app.models import Company, Offer


def test_create_and_list_sorted(auth_client):
    for name in ["zeta", "Alfa"]:
        assert auth_client.post("/api/companies", json={"name": name}).status_code == 201
    r = auth_client.get("/api/companies")
    assert r.status_code == 200
    assert [c["name"] for c in r.json()] == ["Alfa", "zeta"]


def test_create_returns_company(auth_client):
    r = auth_client.post(
        "/api/companies",
        json={"name": "ACME", "careers_url": "https://acme.pl/kariera", "notes": "fajni"},
    )
    assert r.status_code == 201
    body = r.json()
    assert body["name"] == "ACME"
    assert body["careers_url"] == "https://acme.pl/kariera"
    assert body["notes"] == "fajni"
    assert body["offers_count"] == 0


def test_duplicate_name_409(auth_client):
    auth_client.post("/api/companies", json={"name": "ACME"})
    r = auth_client.post("/api/companies", json={"name": "ACME"})
    assert r.status_code == 409
    assert r.json()["detail"] == "company_exists"


def test_careers_url_must_be_http(auth_client):
    r = auth_client.post("/api/companies", json={"name": "ACME", "careers_url": "ftp://x"})
    assert r.status_code == 422


def test_empty_name_422(auth_client):
    assert auth_client.post("/api/companies", json={"name": "  "}).status_code == 422


def test_list_includes_offers_count(auth_client, session):
    c = Company(name="ACME")
    session.add(c)
    session.commit()
    session.add(Offer(company_id=c.id, title="Dev", url="https://acme.pl/jobs/1"))
    session.add(Offer(company_id=c.id, title="QA", url="https://acme.pl/jobs/2"))
    session.commit()
    assert auth_client.get("/api/companies").json()[0]["offers_count"] == 2


def test_patch_updates_fields(auth_client):
    cid = auth_client.post("/api/companies", json={"name": "ACME"}).json()["id"]
    r = auth_client.patch(
        f"/api/companies/{cid}",
        json={"careers_url": "https://acme.pl/jobs", "notes": "x"},
    )
    assert r.status_code == 200
    assert r.json()["name"] == "ACME"
    assert r.json()["careers_url"] == "https://acme.pl/jobs"
    assert r.json()["notes"] == "x"


def test_patch_null_name_422(auth_client):
    cid = auth_client.post("/api/companies", json={"name": "ACME"}).json()["id"]
    assert auth_client.patch(f"/api/companies/{cid}", json={"name": None}).status_code == 422


def test_patch_to_duplicate_name_409(auth_client):
    auth_client.post("/api/companies", json={"name": "ACME"})
    cid = auth_client.post("/api/companies", json={"name": "Beta"}).json()["id"]
    r = auth_client.patch(f"/api/companies/{cid}", json={"name": "ACME"})
    assert r.status_code == 409


def test_unknown_company_404(auth_client):
    assert auth_client.patch("/api/companies/999", json={"notes": "x"}).status_code == 404
    assert auth_client.delete("/api/companies/999").status_code == 404


def test_delete_with_offers_409(auth_client, session):
    c = Company(name="ACME")
    session.add(c)
    session.commit()
    session.add(Offer(company_id=c.id, title="Dev", url="https://acme.pl/jobs/1"))
    session.commit()
    r = auth_client.delete(f"/api/companies/{c.id}")
    assert r.status_code == 409
    assert r.json()["detail"] == "company_has_offers"


def test_delete_empty_204(auth_client):
    cid = auth_client.post("/api/companies", json={"name": "ACME"}).json()["id"]
    assert auth_client.delete(f"/api/companies/{cid}").status_code == 204
    assert auth_client.get("/api/companies").json() == []


def test_new_company_never_checked(auth_client):
    body = auth_client.post("/api/companies", json={"name": "ACME"}).json()
    assert body["last_checked_at"] is None


def test_mark_checked_sets_timestamp(auth_client):
    cid = auth_client.post("/api/companies", json={"name": "ACME"}).json()["id"]
    before = datetime.now(UTC)
    r = auth_client.post(f"/api/companies/{cid}/checked")
    assert r.status_code == 200
    checked = datetime.fromisoformat(r.json()["last_checked_at"])
    assert checked.tzinfo is not None
    assert before <= checked <= datetime.now(UTC)
    listed = auth_client.get("/api/companies").json()[0]
    assert listed["last_checked_at"] == r.json()["last_checked_at"]


def test_mark_checked_404(auth_client):
    r = auth_client.post("/api/companies/999/checked")
    assert r.status_code == 404
    assert r.json()["detail"] == "company_not_found"


def test_offers_count_includes_archived(auth_client):
    cid = auth_client.post("/api/companies", json={"name": "ACME"}).json()["id"]
    oid = auth_client.post(
        "/api/offers", json={"company_id": cid, "title": "Dev", "url": "https://acme.pl/jobs/1"}
    ).json()["id"]
    auth_client.patch(f"/api/offers/{oid}/status", json={"status": "rejected"})
    assert auth_client.post(f"/api/offers/{oid}/archive").status_code == 200
    assert auth_client.get("/api/companies").json()[0]["offers_count"] == 1
    assert auth_client.delete(f"/api/companies/{cid}").status_code == 409
