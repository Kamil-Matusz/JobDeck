from app.models import Company, Offer


def test_create_and_list_sorted(client):
    for name in ["zeta", "Alfa"]:
        assert client.post("/api/companies", json={"name": name}).status_code == 201
    r = client.get("/api/companies")
    assert r.status_code == 200
    assert [c["name"] for c in r.json()] == ["Alfa", "zeta"]


def test_create_returns_company(client):
    r = client.post(
        "/api/companies",
        json={"name": "ACME", "careers_url": "https://acme.pl/kariera", "notes": "fajni"},
    )
    assert r.status_code == 201
    body = r.json()
    assert body["name"] == "ACME"
    assert body["careers_url"] == "https://acme.pl/kariera"
    assert body["notes"] == "fajni"
    assert body["offers_count"] == 0


def test_duplicate_name_409(client):
    client.post("/api/companies", json={"name": "ACME"})
    r = client.post("/api/companies", json={"name": "ACME"})
    assert r.status_code == 409
    assert r.json()["detail"] == "company_exists"


def test_careers_url_must_be_http(client):
    r = client.post("/api/companies", json={"name": "ACME", "careers_url": "ftp://x"})
    assert r.status_code == 422


def test_empty_name_422(client):
    assert client.post("/api/companies", json={"name": "  "}).status_code == 422


def test_list_includes_offers_count(client, session):
    c = Company(name="ACME")
    session.add(c)
    session.commit()
    session.add(Offer(company_id=c.id, title="Dev", url="https://acme.pl/jobs/1"))
    session.add(Offer(company_id=c.id, title="QA", url="https://acme.pl/jobs/2"))
    session.commit()
    assert client.get("/api/companies").json()[0]["offers_count"] == 2


def test_patch_updates_fields(client):
    cid = client.post("/api/companies", json={"name": "ACME"}).json()["id"]
    r = client.patch(
        f"/api/companies/{cid}",
        json={"careers_url": "https://acme.pl/jobs", "notes": "x"},
    )
    assert r.status_code == 200
    assert r.json()["name"] == "ACME"
    assert r.json()["careers_url"] == "https://acme.pl/jobs"
    assert r.json()["notes"] == "x"


def test_patch_null_name_422(client):
    cid = client.post("/api/companies", json={"name": "ACME"}).json()["id"]
    assert client.patch(f"/api/companies/{cid}", json={"name": None}).status_code == 422


def test_patch_to_duplicate_name_409(client):
    client.post("/api/companies", json={"name": "ACME"})
    cid = client.post("/api/companies", json={"name": "Beta"}).json()["id"]
    r = client.patch(f"/api/companies/{cid}", json={"name": "ACME"})
    assert r.status_code == 409


def test_unknown_company_404(client):
    assert client.patch("/api/companies/999", json={"notes": "x"}).status_code == 404
    assert client.delete("/api/companies/999").status_code == 404


def test_delete_with_offers_409(client, session):
    c = Company(name="ACME")
    session.add(c)
    session.commit()
    session.add(Offer(company_id=c.id, title="Dev", url="https://acme.pl/jobs/1"))
    session.commit()
    r = client.delete(f"/api/companies/{c.id}")
    assert r.status_code == 409
    assert r.json()["detail"] == "company_has_offers"


def test_delete_empty_204(client):
    cid = client.post("/api/companies", json={"name": "ACME"}).json()["id"]
    assert client.delete(f"/api/companies/{cid}").status_code == 204
    assert client.get("/api/companies").json() == []
