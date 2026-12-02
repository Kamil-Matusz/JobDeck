from sqlmodel import select

from app.models import StatusChange


def make_company(client, name="ACME"):
    return client.post("/api/companies", json={"name": name}).json()["id"]


def make_offer(client, company_id, url="https://acme.pl/jobs/1", title="Python Dev", **extra):
    r = client.post(
        "/api/offers", json={"company_id": company_id, "title": title, "url": url, **extra}
    )
    assert r.status_code == 201, r.text
    return r.json()


def history(client, offer_id):
    return [
        (h["from_status"], h["to_status"])
        for h in client.get(f"/api/offers/{offer_id}").json()["history"]
    ]


def set_status(client, offer_id, status):
    return client.patch(f"/api/offers/{offer_id}/status", json={"status": status})


def test_create_offer_returns_read(client):
    cid = make_company(client)
    o = make_offer(client, cid, salary_text="20k", work_mode="remote", source="justjoin")
    assert o["company_name"] == "ACME"
    assert o["status"] == "saved"
    assert o["work_mode"] == "remote"
    assert o["salary_text"] == "20k"
    assert o["applied_at"] is None


def test_create_offer_records_initial_history(client):
    o = make_offer(client, make_company(client))
    assert history(client, o["id"]) == [(None, "saved")]


def test_duplicate_url_returns_existing_id(client):
    cid = make_company(client)
    first = make_offer(client, cid)
    r = client.post(
        "/api/offers", json={"company_id": cid, "title": "Inna", "url": "https://acme.pl/jobs/1"}
    )
    assert r.status_code == 409
    assert r.json() == {"detail": "offer_exists", "existing_offer_id": first["id"]}


def test_patch_to_duplicate_url_409(client):
    cid = make_company(client)
    first = make_offer(client, cid, url="https://acme.pl/jobs/1")
    second = make_offer(client, cid, url="https://acme.pl/jobs/2")
    r = client.patch(f"/api/offers/{second['id']}", json={"url": "https://acme.pl/jobs/1"})
    assert r.status_code == 409
    assert r.json()["existing_offer_id"] == first["id"]


def test_patch_same_url_is_not_duplicate(client):
    o = make_offer(client, make_company(client))
    r = client.patch(f"/api/offers/{o['id']}", json={"url": o["url"], "notes": "x"})
    assert r.status_code == 200
    assert r.json()["notes"] == "x"


def test_url_must_be_http(client):
    cid = make_company(client)
    r = client.post("/api/offers", json={"company_id": cid, "title": "Dev", "url": "ftp://x"})
    assert r.status_code == 422


def test_create_with_unknown_company_404(client):
    r = client.post("/api/offers", json={"company_id": 999, "title": "Dev", "url": "https://x.pl"})
    assert r.status_code == 404
    assert r.json()["detail"] == "company_not_found"


def test_filter_by_status_and_q(client):
    acme = make_company(client, "ACME")
    beta = make_company(client, "Beta")
    a = make_offer(client, acme, url="https://acme.pl/1", title="Backend")
    b = make_offer(client, beta, url="https://beta.pl/1", title="Frontend")
    set_status(client, b["id"], "applied")

    ids = lambda params: [o["id"] for o in client.get("/api/offers", params=params).json()]  # noqa: E731
    assert ids({"q": "acme"}) == [a["id"]]
    assert ids({"q": "FRONT"}) == [b["id"]]
    assert ids({"status": "applied"}) == [b["id"]]
    assert ids({"company_id": acme}) == [a["id"]]
    assert ids({"q": "%"}) == []


def test_list_sorted_by_updated_at_desc(client):
    cid = make_company(client)
    a = make_offer(client, cid, url="https://acme.pl/1")
    b = make_offer(client, cid, url="https://acme.pl/2")
    assert [o["id"] for o in client.get("/api/offers").json()] == [b["id"], a["id"]]
    set_status(client, a["id"], "applied")
    assert [o["id"] for o in client.get("/api/offers").json()] == [a["id"], b["id"]]


def test_status_change_appends_history_and_sets_applied_at(client):
    o = make_offer(client, make_company(client))
    first = set_status(client, o["id"], "applied").json()["applied_at"]
    assert first is not None
    set_status(client, o["id"], "hr_interview")
    again = set_status(client, o["id"], "applied").json()
    assert again["applied_at"] == first
    assert history(client, o["id"]) == [
        (None, "saved"),
        ("saved", "applied"),
        ("applied", "hr_interview"),
        ("hr_interview", "applied"),
    ]


def test_same_status_is_noop(client):
    o = make_offer(client, make_company(client))
    r = set_status(client, o["id"], "saved")
    assert r.status_code == 200
    assert history(client, o["id"]) == [(None, "saved")]


def test_invalid_status_422(client):
    o = make_offer(client, make_company(client))
    assert set_status(client, o["id"], "hired").status_code == 422


def test_patch_cannot_change_status(client):
    o = make_offer(client, make_company(client))
    r = client.patch(f"/api/offers/{o['id']}", json={"status": "applied"})
    assert r.status_code == 200
    assert r.json()["status"] == "saved"


def test_patch_null_title_422(client):
    o = make_offer(client, make_company(client))
    assert client.patch(f"/api/offers/{o['id']}", json={"title": None}).status_code == 422


def test_detail_has_no_cv_by_default(client):
    o = make_offer(client, make_company(client))
    detail = client.get(f"/api/offers/{o['id']}").json()
    assert detail["cv"] is None
    assert detail["company_name"] == "ACME"


def test_delete_removes_history(client, session):
    o = make_offer(client, make_company(client))
    set_status(client, o["id"], "applied")
    assert client.delete(f"/api/offers/{o['id']}").status_code == 204
    assert client.get(f"/api/offers/{o['id']}").status_code == 404
    assert session.exec(select(StatusChange)).all() == []


def test_unknown_offer_404(client):
    assert client.get("/api/offers/999").status_code == 404
    assert client.patch("/api/offers/999", json={"notes": "x"}).status_code == 404
    assert set_status(client, 999, "applied").status_code == 404
    assert client.delete("/api/offers/999").status_code == 404
